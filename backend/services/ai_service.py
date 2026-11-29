"""AI integration service: Real Gemini connectivity, per-model 429 handling, and verified fallback."""

import asyncio
import json
import re
import time
from typing import Any, AsyncGenerator, Dict, List, Optional, Tuple
import httpx
from google import genai

from config.settings import (
    AVAILABLE_MODELS,
    CONVERSATION_MODES,
    DEFAULT_GEMINI_MODEL,
    DEFAULT_NVIDIA_MODEL,
    GEMINI_API_KEY,
    JARVIS_SYSTEM_PROMPT,
    NVIDIA_API_KEY,
    is_gemini_configured,
    is_nvidia_configured,
)
from database.db import get_chat_context_bundle


_session_interactions: Dict[str, str] = {}
_gemini_client: Optional[genai.Client] = None
_async_http_client: Optional[httpx.AsyncClient] = None

# Per-model rate-limit tracking (avoids blocking working models when another hits 429)
_model_cooldown_until: Dict[str, float] = {}
_model_cooldown_reason: Dict[str, str] = {}
_health_cache: Dict[str, Any] = {"ts": 0.0, "result": None}


def _get_gemini_client() -> genai.Client:
    global _gemini_client
    if _gemini_client is None:
        # timeout in google-genai http_options is in milliseconds (12000ms = 12s)
        _gemini_client = genai.Client(api_key=GEMINI_API_KEY, http_options={"timeout": 12000})
    return _gemini_client


def _get_http_client() -> httpx.AsyncClient:
    global _async_http_client
    if _async_http_client is None or _async_http_client.is_closed:
        _async_http_client = httpx.AsyncClient(
            timeout=httpx.Timeout(connect=5.0, read=15.0, write=5.0, pool=5.0),
            limits=httpx.Limits(max_keepalive_connections=10, max_connections=20),
        )
    return _async_http_client


def reset_session(session_id: str = "default") -> None:
    _session_interactions.pop(session_id, None)


def _parse_retry_seconds(err_text: str) -> float:
    """Parse Retry-After or Gemini duration strings like '2h20m38s' / '45s'."""
    total = 0.0
    m_h = re.search(r"(\d+)\s*h", err_text)
    m_m = re.search(r"(\d+)\s*m(?!s)", err_text)
    m_s = re.search(r"(\d+)\s*s", err_text)
    if m_h:
        total += int(m_h.group(1)) * 3600
    if m_m:
        total += int(m_m.group(1)) * 60
    if m_s:
        total += int(m_s.group(1))
    return min(max(total, 30.0), 3600.0) if total > 0 else 60.0


def _classify_gemini_error(exc: Exception) -> Tuple[str, str, float]:
    """Classify Gemini error into ('RATE_LIMITED'|'CONFIGURATION_ERROR'|'OFFLINE', message, cooldown_sec)."""
    msg = str(exc)
    lower = msg.lower()
    if "429" in msg or "rate limit" in lower or "quota" in lower or "too_many_requests" in lower:
        cd = _parse_retry_seconds(msg)
        return "RATE_LIMITED", f"Quota/rate limit reached. Retry in ~{int(cd)}s.", cd
    if "401" in msg or "403" in msg or "api key" in lower or "unauthorized" in lower or "permission" in lower:
        return "CONFIGURATION_ERROR", "Invalid or unauthorized GEMINI_API_KEY.", 15.0
    return "OFFLINE", f"Gemini network/service error: {msg[:120]}", 15.0


async def check_gemini_health(force: bool = False) -> Dict[str, Any]:
    """
    Perform a real, lightweight Gemini API connectivity check (cached for 25s).
    Returns state in: CONNECTED | RATE_LIMITED | CONFIGURATION_ERROR | OFFLINE.
    """
    if not is_gemini_configured():
        return {
            "connection_state": "CONFIGURATION_ERROR",
            "gemini_configured": False,
            "nvidia_configured": is_nvidia_configured(),
            "active_model": DEFAULT_GEMINI_MODEL,
            "message": "GEMINI_API_KEY is not configured in .env.",
        }

    now = time.monotonic()
    if not force and _health_cache["result"] is not None and (now - _health_cache["ts"]) < 25.0:
        return _health_cache["result"]

    http = _get_http_client()
    # Try default model first, then flash-lite fallback if default is rate-limited
    candidates = [DEFAULT_GEMINI_MODEL]
    for m in ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite"):
        if m not in candidates:
            candidates.append(m)

    last_state = "OFFLINE"
    last_msg = "Unable to reach Gemini API."

    for model in candidates:
        try:
            resp = await http.post(
                "https://generativelanguage.googleapis.com/v1/interactions",
                headers={"x-goog-api-key": GEMINI_API_KEY, "Content-Type": "application/json"},
                json={"model": model, "input": "OK"},
                timeout=6.0,
            )
            if resp.status_code == 200:
                res = {
                    "connection_state": "CONNECTED",
                    "gemini_configured": True,
                    "nvidia_configured": is_nvidia_configured(),
                    "active_model": model,
                    "message": f"Connected to Gemini ({model}).",
                }
                _health_cache["ts"] = now
                _health_cache["result"] = res
                return res
            if resp.status_code == 429:
                cd = _parse_retry_seconds(resp.text)
                _model_cooldown_until[model] = now + cd
                _model_cooldown_reason[model] = f"429 rate limit ({int(cd)}s)"
                last_state = "RATE_LIMITED"
                last_msg = f"Rate limit reached on {model}. Retry later."
                continue
            if resp.status_code in (401, 403):
                res = {
                    "connection_state": "CONFIGURATION_ERROR",
                    "gemini_configured": False,
                    "nvidia_configured": is_nvidia_configured(),
                    "active_model": model,
                    "message": "GEMINI_API_KEY was rejected (401/403). Check your key.",
                }
                _health_cache["ts"] = now
                _health_cache["result"] = res
                return res
            last_state = "OFFLINE"
            last_msg = f"Gemini returned HTTP {resp.status_code}."
        except Exception as exc:
            last_state = "OFFLINE"
            last_msg = f"Network error contacting Gemini: {str(exc)[:100]}"

    res = {
        "connection_state": last_state,
        "gemini_configured": True,
        "nvidia_configured": is_nvidia_configured(),
        "active_model": candidates[0],
        "message": last_msg,
    }
    _health_cache["ts"] = now
    _health_cache["result"] = res
    return res


def classify_query_tier(message: str, conversation_mode: str) -> Tuple[str, str]:
    lower = message.lower().strip()
    word_count = len(lower.split())
    complex_keywords = (
        "explain", "code", "debug", "program", "algorithm", "architecture",
        "compare", "difference", "viva", "study plan", "step by step",
        "derive", "analyze", "why does", "how does", "summarize",
    )
    if conversation_mode == "quick":
        return "simple", "\n[LENGTH: Answer in 1 crisp sentence.]"
    if conversation_mode in ("deep_think", "study"):
        return "complex", "\n[LENGTH: Provide a clear, structured explanation with examples.]"
    if any(k in lower for k in complex_keywords) or word_count > 18:
        return "complex", "\n[LENGTH: Give a clear, structured explanation without rambling.]"
    if word_count <= 8:
        return "simple", "\n[LENGTH: Answer in 1 direct sentence.]"
    return "normal", "\n[LENGTH: Answer in 2-4 natural, concise sentences.]"


def _candidate_gemini_models(requested_model: Optional[str], settings_model: str, tier: str) -> List[str]:
    """Return ordered list of non-rate-limited Gemini models to try."""
    base = requested_model or DEFAULT_GEMINI_MODEL or settings_model
    if base not in AVAILABLE_MODELS:
        base = DEFAULT_GEMINI_MODEL
    ordered = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"] if tier == "simple" else [DEFAULT_GEMINI_MODEL, "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", base]
    now = time.monotonic()
    unique: List[str] = []
    for m in ordered:
        if m not in unique and now >= _model_cooldown_until.get(m, 0.0):
            unique.append(m)
    return unique


_HINGLISH_CUES = {
    "kya", "kyu", "kyun", "kaise", "kaisa", "kaisi", "bata", "batao", "batana",
    "samjha", "samjhao", "sunao", "kar", "karo", "karna", "rha", "raha", "rahi", "rahe",
    "ho", "hu", "hoon", "hai", "hain", "tha", "the", "thi", "mera", "meri", "mere",
    "mujhe", "mujhko", "aaj", "kal", "ab", "abhi", "phir", "fir", "aur", "thoda",
    "zyada", "jyada", "kam", "accha", "achha", "acha", "theek", "thik", "sahi",
    "bilkul", "yaar", "bhai", "mausam", "gaana", "yaad", "dila", "dena", "laga",
    "lagao", "band", "khol", "kholo", "chalu", "subah", "shaam", "raat", "baje",
    "uska", "usko", "iska", "isko", "ise", "ye", "yeh", "wo", "woh", "kuch",
    "koi", "sab", "haan", "han", "nahi", "nhi", "haal", "ek", "kaam", "karta",
    "karti", "karte", "aaya", "aayi", "mein", "me", "pe", "par", "se", "ko", "ka", "ki", "ke",
}


def detect_message_language(
    message: str,
    preferred_language: str = "auto_detect",
    auto_detect: bool = True,
    fallback_language: str = "english",
) -> str:
    lower = message.lower()
    if re.search(r"\b(in\s+hindi|hindi\s+mein|hindi\s+me)\b", lower):
        return "hindi"
    if re.search(r"\b(in\s+hinglish|hinglish\s+mein|hinglish\s+me)\b", lower):
        return "hinglish"
    if re.search(r"\b(in\s+english|english\s+mein|english\s+me)\b", lower):
        return "english"
    if preferred_language in ("english", "hindi", "hinglish"):
        return preferred_language
    if not auto_detect:
        return "english"
    if re.search(r"[\u0900-\u097F]", message):
        return "hindi"
    words = re.findall(r"[a-z]+", lower)
    word_set = set(words)
    hits = len(word_set & _HINGLISH_CUES)
    if hits >= 2 or (hits == 1 and len(words) <= 6):
        return "hinglish"
    # Maintain active conversation language for short ambiguous follow-ups ("why?", "ok", "continue")
    if len(words) <= 3 and fallback_language in ("hindi", "hinglish"):
        return fallback_language
    return "english"


def _infer_recent_language(history: List[Dict[str, Any]]) -> str:
    for item in reversed(history[-4:]):
        if item["role"] == "user":
            lang = detect_message_language(item["content"], "auto_detect", True, "english")
            if lang in ("hindi", "hinglish"):
                return lang
    return "english"


def _build_personality_directives(settings: Dict[str, str], target_lang: str) -> str:
    try:
        humour = max(0, min(100, int(settings.get("humour_level", "65"))))
    except ValueError:
        humour = 65
    try:
        empathy = max(0, min(100, int(settings.get("emotional_expression", "75"))))
    except ValueError:
        empathy = 75
    laughter = settings.get("laughter_enabled", "true") == "true"

    parts: List[str] = [f"\n[PERSONALITY: Humour={humour}%, Emotional Expression={empathy}%]"]
    if humour <= 20:
        parts.append("- Keep tone strictly serious and factual; avoid jokes or sarcasm.")
    elif humour < 55:
        parts.append("- Use subtle, dry wit only occasionally.")
    else:
        laugh_note = " You may express a subtle natural chuckle (e.g. 'Heh,') when something is genuinely funny." if laughter else " Do not include laughter expressions."
        parts.append(f"- Use natural, intelligent humour and playful sarcasm when appropriate.{laugh_note} Never joke during serious or sad topics.")

    if empathy <= 25:
        parts.append("- Keep emotional expression understated and matter-of-fact.")
    elif empathy < 60:
        parts.append("- Show balanced warmth and attentiveness to the user's mood.")
    else:
        parts.append("- Be emotionally perceptive: show genuine warmth, celebrate achievements, and respond gently during difficult moments.")

    if target_lang == "hindi":
        parts.append(
            "[LANGUAGE: Respond in friendly, modern, conversational Hindi (Devanagari script) — NOT stiff textbook Hindi. "
            "Use natural Indian expressions like 'जी सर', 'अच्छा, समझ गया', 'बिल्कुल', 'एक सेकंड, चेक करता हूँ' only when contextually appropriate.]"
        )
    elif target_lang == "hinglish":
        parts.append(
            "[LANGUAGE: Respond in natural, fluent Indian Hinglish (everyday Hindi written in Latin script mixed with clear English technical terms). "
            "Sound like an intelligent, friendly companion — e.g. 'Bilkul Sir', 'Achha, samajh gaya', 'Ek second, check karta hoon' when natural.]"
        )
    else:
        parts.append("[LANGUAGE: Respond in clear, natural English.]")
    return "\n".join(parts)


def _select_relevant_memories(memories: List[Dict[str, Any]], query: str, max_items: int = 6) -> List[Dict[str, Any]]:
    if not memories:
        return []
    query_tokens = set(re.findall(r"[a-z0-9]{3,}", query.lower()))
    scored: List[Tuple[int, Dict[str, Any]]] = []
    for m in memories:
        cat_lower = m.get("category", "").lower()
        score = 2 if cat_lower in ("profile", "user", "name", "preference") else 0
        mem_tokens = set(re.findall(r"[a-z0-9]{3,}", m["content"].lower()))
        score += len(query_tokens & mem_tokens)
        scored.append((score, m))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [item[1] for item in scored[:max_items]]


def _build_system_instruction(
    conversation_mode: str,
    query: str,
    preferred_name: str,
    memories: List[Dict[str, Any]],
    length_hint: str,
    settings: Dict[str, str],
    target_lang: str,
) -> str:
    mode_key = conversation_mode if conversation_mode in CONVERSATION_MODES else "normal"
    personality = _build_personality_directives(settings, target_lang)
    instruction = JARVIS_SYSTEM_PROMPT + CONVERSATION_MODES[mode_key] + personality + length_hint
    if preferred_name.strip():
        instruction += f"\nThe user's preferred name is {preferred_name.strip()}."
    rel_mem = _select_relevant_memories(memories, query)
    if rel_mem:
        instruction += "\nRelevant memories:\n" + "\n".join(f"- {m['content']}" for m in rel_mem)
    return instruction


def _build_context_prompt(message: str, history: List[Dict[str, Any]]) -> str:
    if history and history[-1]["role"] == "user" and history[-1]["content"] == message:
        history = history[:-1]
    if not history:
        return message
    lines = ["Recent context:"]
    for item in history[-6:]:
        speaker = "User" if item["role"] == "user" else "JARVIS"
        lines.append(f"{speaker}: {item['content']}")
    lines.append(f"User: {message}")
    return "\n".join(lines)


def _build_nvidia_messages(message: str, system_instruction: str, history: List[Dict[str, Any]]) -> List[Dict[str, str]]:
    messages: List[Dict[str, str]] = [{"role": "system", "content": system_instruction}]
    for item in history[-6:]:
        if item["role"] in ("user", "assistant"):
            messages.append({"role": item["role"], "content": item["content"]})
    if not messages or messages[-1]["role"] != "user" or messages[-1]["content"] != message:
        messages.append({"role": "user", "content": message})
    return messages


def _demo_fallback_response(message: str, conversation_mode: str, reason: str) -> str:
    if conversation_mode == "quick":
        return f"[Demo Mode — {reason}] Local commands are active, Sir, though live AI is currently unavailable."
    return (
        f"[Demo Mode — {reason}] "
        "I'm running in local Demo Mode because live AI providers could not be reached. "
        "Voice commands, tasks, notes, timers, live weather, system telemetry, and safe desktop actions remain active."
    )


async def generate_ai_reply_async(
    message: str,
    student_mode: bool = False,
    session_id: str = "default",
    requested_model: Optional[str] = None,
    conversation_mode: str = "normal",
) -> Tuple[str, str, str, Optional[str], str]:
    bundle = get_chat_context_bundle(history_limit=8)
    settings = bundle["settings"]
    mode = "study" if student_mode else (conversation_mode or settings.get("conversation_mode", "normal"))
    tier, length_hint = classify_query_tier(message, mode)
    recent_lang = _infer_recent_language(bundle["history"])
    target_lang = detect_message_language(
        message,
        settings.get("preferred_language", "auto_detect"),
        settings.get("auto_language_detect", "true") == "true",
        fallback_language=recent_lang,
    )
    system_instruction = _build_system_instruction(
        mode, message, settings.get("preferred_name", ""), bundle["memories"], length_hint, settings, target_lang
    )
    contextual_input = _build_context_prompt(message, bundle["history"])
    max_tokens = 180 if tier == "simple" else (450 if tier == "normal" else 1024)
    primary_err = ""

    # 1. Primary: Gemini API (trying available non-rate-limited models)
    if is_gemini_configured():
        candidates = _candidate_gemini_models(requested_model, settings.get("ai_model", DEFAULT_GEMINI_MODEL), tier)
        if not candidates:
            primary_err = "All Gemini models are currently rate-limited."
        else:
            client = _get_gemini_client()
            prev_id = _session_interactions.get(session_id)
            for model in candidates:
                try:
                    def _sync_call(m: str = model):
                        kwargs: Dict[str, Any] = {
                            "model": m,
                            "input": message if prev_id else contextual_input,
                            "system_instruction": system_instruction,
                        }
                        if prev_id:
                            kwargs["previous_interaction_id"] = prev_id
                        try:
                            return client.interactions.create(**kwargs)
                        except Exception:
                            if prev_id:
                                kwargs.pop("previous_interaction_id", None)
                                kwargs["input"] = contextual_input
                                return client.interactions.create(**kwargs)
                            raise

                    interaction = await asyncio.wait_for(asyncio.to_thread(_sync_call), timeout=12.5)
                    reply_text = (interaction.output_text or "").strip() or "Could you rephrase that, Sir?"
                    if getattr(interaction, "id", None):
                        _session_interactions[session_id] = interaction.id
                    return reply_text, "gemini", model, getattr(interaction, "id", None), target_lang
                except Exception as exc:
                    kind, msg, cd = _classify_gemini_error(exc)
                    _model_cooldown_until[model] = time.monotonic() + cd
                    _model_cooldown_reason[model] = msg
                    primary_err = msg
                    if kind == "CONFIGURATION_ERROR":
                        break
    else:
        primary_err = "GEMINI_API_KEY is not configured."

    # 2. Secondary: NVIDIA NIM API
    if is_nvidia_configured():
        try:
            http = _get_http_client()
            resp = await http.post(
                "https://integrate.api.nvidia.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {NVIDIA_API_KEY}", "Content-Type": "application/json"},
                json={
                    "model": DEFAULT_NVIDIA_MODEL,
                    "messages": _build_nvidia_messages(message, system_instruction, bundle["history"]),
                    "temperature": 0.65,
                    "max_tokens": max_tokens,
                },
            )
            resp.raise_for_status()
            reply = resp.json()["choices"][0]["message"]["content"].strip()
            return reply, "nvidia", DEFAULT_NVIDIA_MODEL, None, target_lang
        except Exception as exc:
            reason = f"{primary_err} | NVIDIA: {str(exc)[:100]}"
    else:
        reason = primary_err

    return _demo_fallback_response(message, mode, reason), "demo", DEFAULT_GEMINI_MODEL, None, target_lang


async def stream_ai_reply_async(
    message: str,
    student_mode: bool = False,
    session_id: str = "default",
    requested_model: Optional[str] = None,
    conversation_mode: str = "normal",
) -> AsyncGenerator[Tuple[str, Any], None]:
    bundle = get_chat_context_bundle(history_limit=8)
    settings = bundle["settings"]
    mode = "study" if student_mode else (conversation_mode or settings.get("conversation_mode", "normal"))
    tier, length_hint = classify_query_tier(message, mode)
    recent_lang = _infer_recent_language(bundle["history"])
    target_lang = detect_message_language(
        message,
        settings.get("preferred_language", "auto_detect"),
        settings.get("auto_language_detect", "true") == "true",
        fallback_language=recent_lang,
    )
    system_instruction = _build_system_instruction(
        mode, message, settings.get("preferred_name", ""), bundle["memories"], length_hint, settings, target_lang
    )
    contextual_input = _build_context_prompt(message, bundle["history"])
    max_tokens = 180 if tier == "simple" else (450 if tier == "normal" else 1024)
    primary_err = ""

    # 1. Primary: Gemini streaming
    if is_gemini_configured():
        candidates = _candidate_gemini_models(requested_model, settings.get("ai_model", DEFAULT_GEMINI_MODEL), tier)
        if not candidates:
            primary_err = "All Gemini models are currently rate-limited."
        else:
            client = _get_gemini_client()
            prev_id = _session_interactions.get(session_id)
            loop = asyncio.get_running_loop()

            for model in candidates:
                queue: asyncio.Queue[Optional[Tuple[str, Any]]] = asyncio.Queue()

                def _produce(m: str = model):
                    try:
                        kwargs: Dict[str, Any] = {
                            "model": m,
                            "input": message if prev_id else contextual_input,
                            "system_instruction": system_instruction,
                            "stream": True,
                        }
                        if prev_id:
                            kwargs["previous_interaction_id"] = prev_id
                        stream = client.interactions.create(**kwargs)
                        for event in stream:
                            delta = getattr(event, "output_text", None) or getattr(event, "text", None)
                            if not delta and hasattr(event, "delta"):
                                delta = getattr(event.delta, "text", None)
                            if delta:
                                loop.call_soon_threadsafe(queue.put_nowait, ("chunk", delta))
                            if getattr(event, "id", None):
                                loop.call_soon_threadsafe(queue.put_nowait, ("id", event.id))
                    except Exception as exc:
                        loop.call_soon_threadsafe(queue.put_nowait, ("err", exc))
                    finally:
                        loop.call_soon_threadsafe(queue.put_nowait, None)

                asyncio.create_task(asyncio.to_thread(_produce))
                full_parts: List[str] = []
                last_id: Optional[str] = None
                stream_exc: Optional[Exception] = None

                try:
                    while True:
                        item = await asyncio.wait_for(queue.get(), timeout=12.5)
                        if item is None:
                            break
                        kind, val = item
                        if kind == "chunk":
                            full_parts.append(val)
                            yield ("chunk", val)
                        elif kind == "id":
                            last_id = val
                        elif kind == "err":
                            stream_exc = val
                except asyncio.TimeoutError as exc:
                    stream_exc = exc

                if full_parts and stream_exc is None:
                    if last_id:
                        _session_interactions[session_id] = last_id
                    yield ("done", {"ai_source": "gemini", "model": model, "detected_language": target_lang, "full_text": "".join(full_parts)})
                    return

                err_obj = stream_exc or RuntimeError("Empty stream from Gemini")
                err_kind, msg, cd = _classify_gemini_error(err_obj)
                _model_cooldown_until[model] = time.monotonic() + cd
                _model_cooldown_reason[model] = msg
                primary_err = msg
                if err_kind == "CONFIGURATION_ERROR":
                    break
    else:
        primary_err = "GEMINI_API_KEY is not configured."

    # 2. Secondary: NVIDIA NIM async streaming
    if is_nvidia_configured():
        try:
            http = _get_http_client()
            nv_parts: List[str] = []
            async with http.stream(
                "POST",
                "https://integrate.api.nvidia.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {NVIDIA_API_KEY}", "Content-Type": "application/json"},
                json={
                    "model": DEFAULT_NVIDIA_MODEL,
                    "messages": _build_nvidia_messages(message, system_instruction, bundle["history"]),
                    "temperature": 0.65,
                    "max_tokens": max_tokens,
                    "stream": True,
                },
            ) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line or not line.startswith("data:"):
                        continue
                    payload = line[5:].strip()
                    if payload == "[DONE]":
                        break
                    try:
                        chunk = json.loads(payload)
                        delta = chunk["choices"][0].get("delta", {}).get("content")
                        if delta:
                            nv_parts.append(delta)
                            yield ("chunk", delta)
                    except Exception:
                        continue
            if nv_parts:
                yield ("done", {"ai_source": "nvidia", "model": DEFAULT_NVIDIA_MODEL, "detected_language": target_lang, "full_text": "".join(nv_parts)})
                return
            reason = f"{primary_err} | NVIDIA: Empty stream"
        except Exception as exc:
            reason = f"{primary_err} | NVIDIA: {str(exc)[:100]}"
    else:
        reason = primary_err

    demo_text = _demo_fallback_response(message, mode, reason)
    words = demo_text.split(" ")
    for i in range(0, len(words), 8):
        piece = " ".join(words[i : i + 8]) + (" " if i + 8 < len(words) else "")
        yield ("chunk", piece)
    yield ("done", {"ai_source": "demo", "model": DEFAULT_GEMINI_MODEL, "detected_language": target_lang, "full_text": demo_text, "error": reason})
