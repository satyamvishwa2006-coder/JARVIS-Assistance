"""AI integration service: Gemini primary + NVIDIA NIM secondary fallback + Streaming + Demo mode."""

import json
import re
from typing import Any, Dict, Generator, List, Optional, Tuple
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
from database.db import get_all_settings, list_chat_history, list_memories


_session_interactions: Dict[str, str] = {}


def reset_session(session_id: str = "default") -> None:
    """Clear stored interaction ID for a session."""
    _session_interactions.pop(session_id, None)


def _select_relevant_memories(query: str, max_items: int = 8) -> List[Dict[str, Any]]:
    """Retrieve user-approved memories relevant to the current query plus profile memories."""
    memories = list_memories()
    if not memories:
        return []

    query_tokens = set(re.findall(r"[a-z0-9]{3,}", query.lower()))
    scored: List[Tuple[int, Dict[str, Any]]] = []
    for m in memories:
        text_lower = m["content"].lower()
        cat_lower = m.get("category", "").lower()
        score = 2 if cat_lower in ("profile", "user", "name", "preference") else 0
        mem_tokens = set(re.findall(r"[a-z0-9]{3,}", text_lower))
        score += len(query_tokens & mem_tokens)
        scored.append((score, m))

    scored.sort(key=lambda x: x[0], reverse=True)
    return [item[1] for item in scored[:max_items]]


def _build_system_instruction(
    conversation_mode: str,
    query: str,
    preferred_name: str = "",
) -> str:
    """Build system instruction with mode, preferred name, and relevant memories."""
    mode_key = conversation_mode if conversation_mode in CONVERSATION_MODES else "normal"
    instruction = JARVIS_SYSTEM_PROMPT + CONVERSATION_MODES[mode_key]

    if preferred_name.strip():
        instruction += f"\n\nThe user's preferred name is {preferred_name.strip()}. Use it naturally on occasion."

    memories = _select_relevant_memories(query)
    if memories:
        mem_lines = [f"- [{m['category']}] {m['content']}" for m in memories]
        instruction += "\n\nRelevant user-approved memories:\n" + "\n".join(mem_lines)

    return instruction


def _build_context_prompt(message: str, history_limit: int = 10) -> str:
    """Include recent conversation turns so follow-up pronouns ('it', 'that', 'why?') always resolve."""
    history = list_chat_history(limit=history_limit)
    # Exclude the just-saved identical trailing user message if present
    if history and history[-1]["role"] == "user" and history[-1]["content"] == message:
        history = history[:-1]

    if not history:
        return message

    lines = ["Recent conversation context:"]
    for item in history[-8:]:
        speaker = "User" if item["role"] == "user" else "JARVIS"
        lines.append(f"{speaker}: {item['content']}")
    lines.append(f"\nCurrent user message: {message}")
    return "\n".join(lines)


def _build_nvidia_messages(message: str, system_instruction: str, history_limit: int = 10) -> List[Dict[str, str]]:
    history = list_chat_history(limit=history_limit)
    messages: List[Dict[str, str]] = [{"role": "system", "content": system_instruction}]
    for item in history:
        if item["role"] in ("user", "assistant"):
            messages.append({"role": item["role"], "content": item["content"]})
    if not messages or messages[-1]["role"] != "user" or messages[-1]["content"] != message:
        messages.append({"role": "user", "content": message})
    return messages


def _call_nvidia_secondary(message: str, system_instruction: str, conversation_mode: str = "normal") -> Tuple[str, str]:
    """Call NVIDIA NIM OpenAI-compatible chat completions API as secondary fallback."""
    messages = _build_nvidia_messages(message, system_instruction)
    max_tokens = 256 if conversation_mode == "quick" else 1024

    with httpx.Client(timeout=12.0) as client:
        resp = client.post(
            "https://integrate.api.nvidia.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {NVIDIA_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": DEFAULT_NVIDIA_MODEL,
                "messages": messages,
                "temperature": 0.65,
                "max_tokens": max_tokens,
            },
        )
        resp.raise_for_status()
        data = resp.json()
        reply = data["choices"][0]["message"]["content"].strip()
        return reply, DEFAULT_NVIDIA_MODEL


def _stream_nvidia_secondary(
    message: str,
    system_instruction: str,
    conversation_mode: str = "normal",
) -> Generator[str, None, None]:
    """Stream tokens from NVIDIA NIM OpenAI-compatible API."""
    messages = _build_nvidia_messages(message, system_instruction)
    max_tokens = 256 if conversation_mode == "quick" else 1024

    with httpx.Client(timeout=15.0) as client:
        with client.stream(
            "POST",
            "https://integrate.api.nvidia.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {NVIDIA_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": DEFAULT_NVIDIA_MODEL,
                "messages": messages,
                "temperature": 0.65,
                "max_tokens": max_tokens,
                "stream": True,
            },
        ) as resp:
            resp.raise_for_status()
            for line in resp.iter_lines():
                if not line or not line.startswith("data:"):
                    continue
                payload = line[5:].strip()
                if payload == "[DONE]":
                    break
                try:
                    chunk = json.loads(payload)
                    delta = chunk["choices"][0].get("delta", {}).get("content")
                    if delta:
                        yield delta
                except Exception:
                    continue


def _demo_fallback_response(message: str, conversation_mode: str, reason: str) -> str:
    """Provide an honest, helpful demo-mode response when external AI providers are unavailable."""
    lower = message.lower().strip()

    if conversation_mode == "study" or any(
        k in lower for k in ["viva", "hinglish", "mcq", "short note", "study plan", "debug", "assignment"]
    ):
        if "viva" in lower:
            return (
                f"[Demo Mode — {reason}] "
                "For viva prep, structure your answer in four crisp parts: "
                "first give a one-sentence definition, then state why it is needed, "
                "list two key properties or types, and finish with one practical example."
            )
        if "hinglish" in lower:
            return (
                f"[Demo Mode — {reason}] "
                "Hinglish mode active hai, Sir. Live AI API abhi reachable nahi hai, "
                "isliye .env mein valid GEMINI_API_KEY ya NVIDIA_API_KEY configure karte hi main real-time Hinglish explanations dunga."
            )

    if conversation_mode == "quick":
        return f"[Demo Mode — {reason}] Local commands are active, Sir, though live AI is currently offline."

    return (
        f"[Demo Mode — {reason}] "
        "I'm running in local Demo Mode because neither Gemini nor NVIDIA secondary AI could be reached right now. "
        "Voice commands, tasks, notes, timers, live weather, system telemetry, and safe desktop actions are all working normally."
    )


def generate_ai_reply(
    message: str,
    student_mode: bool = False,
    session_id: str = "default",
    requested_model: Optional[str] = None,
    conversation_mode: str = "normal",
) -> Tuple[str, str, str, Optional[str]]:
    """
    Generate an AI reply using Gemini (primary), NVIDIA NIM (secondary), or Demo Mode.
    Returns: (reply_text, ai_source, model_used, interaction_id)
    """
    settings = get_all_settings()
    mode = "study" if student_mode else (conversation_mode or settings.get("conversation_mode", "normal"))
    model = requested_model or settings.get("ai_model") or DEFAULT_GEMINI_MODEL
    if model not in AVAILABLE_MODELS:
        model = DEFAULT_GEMINI_MODEL

    system_instruction = _build_system_instruction(mode, message, settings.get("preferred_name", ""))
    contextual_input = _build_context_prompt(message)
    primary_err = ""

    # 1. Primary: Gemini API
    if is_gemini_configured():
        prev_id = _session_interactions.get(session_id)
        try:
            client = genai.Client(api_key=GEMINI_API_KEY, http_options={"timeout": 12000})
            kwargs: Dict[str, Any] = {
                "model": model,
                "input": message if prev_id else contextual_input,
                "system_instruction": system_instruction,
            }
            if prev_id:
                kwargs["previous_interaction_id"] = prev_id

            try:
                interaction = client.interactions.create(**kwargs)
            except Exception:
                if prev_id:
                    kwargs.pop("previous_interaction_id", None)
                    kwargs["input"] = contextual_input
                    interaction = client.interactions.create(**kwargs)
                else:
                    raise

            reply_text = (interaction.output_text or "").strip()
            if not reply_text:
                reply_text = "I received an empty response from the AI core, Sir. Could you rephrase that?"

            if getattr(interaction, "id", None):
                _session_interactions[session_id] = interaction.id

            return reply_text, "gemini", model, getattr(interaction, "id", None)
        except Exception as exc:
            primary_err = str(exc)[:100]
    else:
        primary_err = "GEMINI_API_KEY not configured"

    # 2. Secondary: NVIDIA NIM API
    if is_nvidia_configured():
        try:
            nvidia_reply, nvidia_model = _call_nvidia_secondary(message, system_instruction, mode)
            return nvidia_reply, "nvidia", nvidia_model, None
        except Exception as exc:
            secondary_err = str(exc)[:100]
            reason = f"Gemini: {primary_err} | NVIDIA: {secondary_err}"
    else:
        reason = primary_err

    # 3. Tertiary: Demo Mode
    return _demo_fallback_response(message, mode, reason), "demo", model, None


def stream_ai_reply(
    message: str,
    student_mode: bool = False,
    session_id: str = "default",
    requested_model: Optional[str] = None,
    conversation_mode: str = "normal",
) -> Generator[Tuple[str, Any], None, None]:
    """
    Stream AI reply chunks: yields ('chunk', text) then ('done', metadata_dict).
    Supports Gemini streaming, NVIDIA NIM SSE streaming, and fast chunked Demo Mode.
    """
    settings = get_all_settings()
    mode = "study" if student_mode else (conversation_mode or settings.get("conversation_mode", "normal"))
    model = requested_model or settings.get("ai_model") or DEFAULT_GEMINI_MODEL
    if model not in AVAILABLE_MODELS:
        model = DEFAULT_GEMINI_MODEL

    system_instruction = _build_system_instruction(mode, message, settings.get("preferred_name", ""))
    contextual_input = _build_context_prompt(message)
    primary_err = ""

    # 1. Primary: Gemini streaming
    if is_gemini_configured():
        prev_id = _session_interactions.get(session_id)
        try:
            client = genai.Client(api_key=GEMINI_API_KEY, http_options={"timeout": 12000})
            kwargs: Dict[str, Any] = {
                "model": model,
                "input": message if prev_id else contextual_input,
                "system_instruction": system_instruction,
                "stream": True,
            }
            if prev_id:
                kwargs["previous_interaction_id"] = prev_id

            stream = client.interactions.create(**kwargs)
            full_parts: List[str] = []
            last_id: Optional[str] = None
            for event in stream:
                delta = getattr(event, "output_text", None) or getattr(event, "text", None)
                if not delta and hasattr(event, "delta"):
                    delta = getattr(event.delta, "text", None)
                if delta:
                    full_parts.append(delta)
                    yield ("chunk", delta)
                if getattr(event, "id", None):
                    last_id = event.id

            if full_parts:
                if last_id:
                    _session_interactions[session_id] = last_id
                yield ("done", {"ai_source": "gemini", "model": model, "interaction_id": last_id, "full_text": "".join(full_parts)})
                return
            primary_err = "Empty stream from Gemini"
        except Exception as exc:
            primary_err = str(exc)[:100]
    else:
        primary_err = "GEMINI_API_KEY not configured"

    # 2. Secondary: NVIDIA NIM streaming
    if is_nvidia_configured():
        try:
            nv_parts: List[str] = []
            for delta in _stream_nvidia_secondary(message, system_instruction, mode):
                nv_parts.append(delta)
                yield ("chunk", delta)
            if nv_parts:
                yield ("done", {"ai_source": "nvidia", "model": DEFAULT_NVIDIA_MODEL, "interaction_id": None, "full_text": "".join(nv_parts)})
                return
            reason = f"Gemini: {primary_err} | NVIDIA: Empty stream"
        except Exception as exc:
            reason = f"Gemini: {primary_err} | NVIDIA: {str(exc)[:100]}"
    else:
        reason = primary_err

    # 3. Tertiary: Chunked Demo Mode
    demo_text = _demo_fallback_response(message, mode, reason)
    words = demo_text.split(" ")
    for i in range(0, len(words), 6):
        piece = " ".join(words[i : i + 6]) + (" " if i + 6 < len(words) else "")
        yield ("chunk", piece)
    yield ("done", {"ai_source": "demo", "model": model, "interaction_id": None, "full_text": demo_text})
