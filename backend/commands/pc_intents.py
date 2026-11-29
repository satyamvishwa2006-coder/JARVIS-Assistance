"""Hybrid Hindi/Hinglish/English PC intent parser and multi-step Windows automation executor."""

import asyncio
import json
import re
from typing import Any, Dict, List, Optional, Tuple

from config.settings import ALLOWLISTED_WEBSITES
from database.db import add_activity_log, get_all_settings, list_memories
from services.pc_control import execute_pc_action

# Track last opened app/target for contextual follow-ups ("Ab isko band karo")
_last_pc_context: Dict[str, Optional[str]] = {"last_app": None, "last_action": None}

APP_SYNONYMS: Dict[str, List[str]] = {
    "chrome": ["chrome", "google chrome", "क्रोम"],
    "edge": ["edge", "microsoft edge"],
    "notepad": ["notepad", "नोटपैड"],
    "calculator": ["calculator", "calc", "कैलकुलेटर"],
    "vscode": ["vs code", "vscode", "visual studio code"],
    "explorer": ["file explorer", "explorer", "my computer", "this pc"],
    "paint": ["paint", "mspaint"],
    "spotify": ["spotify"],
    "settings": ["windows settings", "pc settings", "settings", "सेटिंग्स"],
    "terminal": ["terminal", "command prompt", "cmd"],
}

FOLDER_SYNONYMS: Dict[str, str] = {
    "downloads": "downloads",
    "download": "downloads",
    "desktop": "desktop",
    "documents": "documents",
    "document": "documents",
    "pictures": "pictures",
    "music": "music",
    "videos": "videos",
}


def _is_hi(text: str) -> bool:
    if re.search(r"[\u0900-\u097F]", text):
        return True
    cues = {
        "kya", "hai", "hain", "karo", "khol", "kholo", "chalao", "band", "hatao",
        "kam", "tez", "badhao", "awaaz", "le", "lo", "jao", "banao", "naam",
        "likho", "isko", "usko", "dusri", "jagah", "sab", "mera", "meri", "pe", "par",
        "mein", "me", "ka", "ki", "ke", "aur", "phir", "kaunse", "chal", "rahe", "pehle", "wapas",
    }
    words = set(re.findall(r"[a-z]+", text.lower()))
    return len(words & cues) >= 1


def _detect_app(text: str) -> Optional[str]:
    lower = text.lower()
    for key, aliases in APP_SYNONYMS.items():
        if any(re.search(rf"\b{re.escape(a)}\b", lower) for a in aliases):
            return key
    return None


def _parse_single_step(step_text: str) -> Optional[Tuple[str, Dict[str, Any]]]:
    """Parse a single Hindi/Hinglish/English PC control clause into (action, params)."""
    raw = step_text.strip()
    lower = raw.lower()

    # 1. Create folder: "Desktop par ek folder banao jiska naam College ho"
    m_create = re.search(
        r"(downloads|desktop|documents|pictures|music)\s+(?:par|pe|mein|me|on|in)\b.*?\bfolder\b.*?(?:naam|named|name)\s+([a-zA-Z0-9_\- ]+)",
        raw,
        re.IGNORECASE,
    )
    if m_create:
        loc = FOLDER_SYNONYMS.get(m_create.group(1).lower(), "desktop")
        name = re.sub(r"\b(ho|hai|karo|banao)\b$", "", m_create.group(2).strip(" .!?"), flags=re.IGNORECASE).strip()
        return ("create_folder", {"location": loc, "name": name})

    m_create2 = re.search(
        r"create\s+(?:a\s+)?folder\s+(?:named\s+|called\s+)?([a-zA-Z0-9_\- ]+?)(?:\s+(?:on|in)\s+(desktop|downloads|documents))?$",
        raw.strip(" .!?"),
        re.IGNORECASE,
    )
    if m_create2:
        return ("create_folder", {"location": (m_create2.group(2) or "desktop").lower(), "name": m_create2.group(1).strip()})

    # 2. Screenshot
    if "screenshot" in lower or "स्क्रीनशॉट" in raw:
        return ("screenshot", {})

    # 3. Lock PC
    if re.search(r"\b(lock\s+(?:my\s+)?(?:pc|computer|laptop|screen)|computer\s+lock|pc\s+lock|system\s+lock)\b", lower):
        return ("lock_pc", {})

    # 4. Volume & Mute
    m_vol_pct = re.search(r"(?:volume|awaaz|awaz|sound).*?(\d{1,3})\s*(?:%|percent)?", lower)
    if m_vol_pct and ("volume" in lower or "awaaz" in lower or "awaz" in lower or "sound" in lower):
        return ("volume", {"mode": "set", "level": int(m_vol_pct.group(1))})
    if ("volume" in lower or "awaaz" in lower or "awaz" in lower or "sound" in lower) and any(
        w in lower for w in ("kam", "down", "decrease", "low", "lower", "ghatao", "slow")
    ):
        return ("volume", {"mode": "down"})
    if ("volume" in lower or "awaaz" in lower or "awaz" in lower or "sound" in lower) and any(
        w in lower for w in ("badhao", "up", "increase", "tez", "high", "raise", "zyada", "jyada")
    ):
        return ("volume", {"mode": "up"})
    if re.search(r"\b(unmute)\b", lower):
        return ("volume", {"mode": "unmute"})
    if re.search(r"\b(mute|awaaz\s+band)\b", lower):
        return ("volume", {"mode": "mute"})

    # 5. Brightness
    m_bri_pct = re.search(r"brightness.*?(\d{1,3})\s*(?:%|percent)?", lower)
    if m_bri_pct:
        return ("brightness", {"mode": "set", "level": int(m_bri_pct.group(1))})
    if "brightness" in lower and any(w in lower for w in ("kam", "down", "decrease", "low")):
        return ("brightness", {"mode": "down"})
    if "brightness" in lower and any(w in lower for w in ("badhao", "up", "increase", "high")):
        return ("brightness", {"mode": "up"})

    # 6. Running apps
    if re.search(r"(kaunse\s+apps|running\s+apps|which\s+apps|kya\s+chal\s+raha|open\s+apps)", lower):
        return ("list_running_apps", {})

    # 7. Window management & Navigation
    if re.search(r"(sab\s+minimize|minimize\s+all|sab\s+hatao)", lower):
        return ("manage_window", {"operation": "minimize_all"})
    if re.search(r"(ye\s+window\s+hatao|minimize\s+(?:this\s+)?window|window\s+minimize)", lower):
        return ("manage_window", {"operation": "minimize"})
    if re.search(r"(maximize\s+(?:this\s+)?window|window\s+maximize|bada\s+karo)", lower):
        return ("manage_window", {"operation": "maximize"})
    if re.search(r"(restore\s+window|window\s+restore)", lower):
        return ("manage_window", {"operation": "restore"})
    if re.search(r"(wapas\s+pehle\s+page|pehle\s+page\s+par\s+jao|go\s+back|back\s+jao)", lower):
        return ("press_hotkey", {"shortcut": "go_back"})
    if re.search(r"(switch\s+window|dusra\s+app|dusri\s+jagah|next\s+window)", lower):
        return ("press_hotkey", {"shortcut": "switch_window"})
    if re.search(r"(next\s+tab|agla\s+tab)", lower):
        return ("press_hotkey", {"shortcut": "next_tab"})
    if re.search(r"(close\s+tab|tab\s+band)", lower):
        return ("press_hotkey", {"shortcut": "close_tab"})

    # 8. Copy / Paste / Type
    if "copy" in lower and "paste" not in lower:
        return ("press_hotkey", {"shortcut": "copy"})
    if "paste" in lower and "copy" not in lower:
        return ("press_hotkey", {"shortcut": "paste"})
    if re.search(r"(mera\s+naam\s+likho|type\s+my\s+name)", lower):
        settings = get_all_settings()
        name = settings.get("preferred_name", "").strip()
        if not name:
            for m in list_memories():
                if "name" in m.get("category", "").lower() or "name is" in m.get("content", "").lower():
                    name = m["content"].split("is")[-1].strip()
                    break
        return ("type_text", {"text": name or "Sir"})

    m_type = re.search(r"(?:type|likho)\s+[\"']?(.+?)[\"']?$", raw, re.IGNORECASE)
    if m_type and ("type " in lower or "likho" in lower):
        return ("type_text", {"text": m_type.group(1).strip()})

    # 9. Close app / active window
    if any(w in lower for w in ("band kar", "band karo", "close", "exit", "kill")):
        app = _detect_app(lower)
        if app:
            return ("close_app", {"app": app})
        if any(w in lower for w in ("jo app khula", "active", "current window", "ye app")):
            return ("close_active_window", {})
        if any(w in lower for w in ("isko", "usko", "ise", "use", "it", "this")) and _last_pc_context.get("last_app"):
            return ("close_app", {"app": _last_pc_context["last_app"]})

    # 10. Web search (Google / YouTube)
    m_yt = re.search(r"(?:youtube\s+(?:par|pe|for|search)\s+(.+?)\s+(?:search\s+karo|chalao|dhoondo)|search\s+youtube\s+(?:for\s+)?(.+))", raw, re.IGNORECASE)
    if m_yt:
        q = (m_yt.group(1) or m_yt.group(2) or "").strip(" .!?")
        return ("search_web", {"engine": "youtube", "query": q})

    m_gg = re.search(r"(?:internet\s+pe\s+search\s+karo|google\s+(?:par|pe)\s+search\s+karo|search\s+(?:google\s+)?(?:for\s+)?)(.+)", raw, re.IGNORECASE)
    if m_gg:
        q = re.sub(r"\b(search\s+karo|karo)\b$", "", m_gg.group(1), flags=re.IGNORECASE).strip(" .!?")
        return ("search_web", {"engine": "google", "query": q})

    # 11. Open Folders ("Downloads mein jao", "Desktop kholo")
    for f_key, f_target in FOLDER_SYNONYMS.items():
        if re.search(rf"\b{f_key}\b", lower) and any(w in lower for w in ("jao", "khol", "kholo", "open", "show")):
            return ("open_folder", {"location": f_target})

    # 12. Open Apps & Websites
    if any(w in lower for w in ("khol", "kholo", "chalao", "open", "launch", "start")):
        app = _detect_app(lower)
        if app:
            return ("open_app", {"app": app})
        for site_key, site_url in ALLOWLISTED_WEBSITES.items():
            if re.search(rf"\b{site_key}\b", lower):
                return ("open_url", {"url": site_url})

    return None


def parse_local_pc_steps(text: str) -> Optional[List[Tuple[str, Dict[str, Any]]]]:
    """Parse single or multi-step Hindi/Hinglish/English PC commands locally."""
    cleaned = re.sub(r"^(hey\s+jarvis|ok\s+jarvis|jarvis|bhai)[,:\s]+", "", text.strip(), flags=re.IGNORECASE).strip()
    lower = cleaned.lower()

    # Special compound pattern: "Isko copy karke dusri jagah paste kar do"
    if "copy" in lower and "paste" in lower:
        steps: List[Tuple[str, Dict[str, Any]]] = [("press_hotkey", {"shortcut": "copy"})]
        if any(w in lower for w in ("dusri", "next", "other", "switch", "tab")):
            steps.append(("press_hotkey", {"shortcut": "switch_window"}))
        steps.append(("press_hotkey", {"shortcut": "paste"}))
        return steps

    # Split multi-step clauses on connectors ('aur', 'phir', 'and', 'then', ',')
    parts = re.split(r"\s*(?:,|\baur\b|\bphir\b|\band\b|\bthen\b|\buske\s+baad\b)\s*", cleaned, flags=re.IGNORECASE)
    parts = [p.strip() for p in parts if p.strip()]

    parsed_steps: List[Tuple[str, Dict[str, Any]]] = []
    for part in parts:
        step = _parse_single_step(part)
        if step:
            parsed_steps.append(step)

    if len(parts) > 1 and len(parsed_steps) == len(parts):
        return parsed_steps
    if len(parts) == 1 and len(parsed_steps) == 1:
        return parsed_steps
    if len(parsed_steps) >= 2:
        return parsed_steps
    return None


async def execute_pc_steps(steps: List[Tuple[str, Dict[str, Any]]], original_text: str) -> Dict[str, Any]:
    """Execute one or more validated PC actions sequentially with real error checking."""
    is_hi = _is_hi(original_text)
    results_msgs: List[str] = []

    for idx, (action, params) in enumerate(steps):
        if idx > 0:
            # Allow newly launched apps/windows time to gain focus before typing/hotkeys
            prev_action = steps[idx - 1][0]
            if prev_action in ("open_app", "press_hotkey"):
                await asyncio.sleep(0.9)

        res = execute_pc_action(action, params, confirmed=False)
        if res.get("requires_confirmation"):
            return {
                "handled": True,
                "intent": f"pc_{action}_confirm",
                "reply": res["message"],
                "action": {
                    "type": "confirm_pc_action",
                    "action": res.get("action", action),
                    "params": res.get("params", params),
                    "message": res["message"],
                },
            }

        add_activity_log(f"PC: {action}", json.dumps(params), "success" if res.get("success") else "error")

        if not res.get("success"):
            err_msg = res.get("message", "Action failed.")
            reply = f"Step {idx + 1} fail ho gaya, Sir: {err_msg}" if is_hi else f"Step {idx + 1} failed: {err_msg}"
            return {"handled": True, "intent": "pc_error", "reply": reply, "action": None}

        if action == "open_app":
            _last_pc_context["last_app"] = params.get("app")
        _last_pc_context["last_action"] = action
        results_msgs.append(res["message"])

    summary = " ".join(results_msgs)
    reply = f"Ho gaya, Sir. {summary}" if is_hi else summary
    return {"handled": True, "intent": "pc_action", "reply": reply, "action": {"type": "pc_executed", "steps": len(steps)}}
