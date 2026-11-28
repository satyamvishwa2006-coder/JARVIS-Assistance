"""Modular natural-language command engine for JARVIS AI."""

import random
import re
from datetime import datetime
from typing import Any, Dict, Optional
from urllib.parse import quote_plus

from config.settings import ALLOWLISTED_WEBSITES
from database.db import (
    add_activity_log,
    create_memory,
    create_note,
    create_task,
    get_all_settings,
    list_notes,
    list_tasks,
    update_task,
)
from services.system_service import execute_desktop_action, get_system_info
from services.weather_service import fetch_weather

JOKES = [
    "Why do programmers prefer dark mode? Because light attracts bugs.",
    "There are only 10 kinds of people in the world: those who understand binary, and those who don't.",
    "A SQL query walks into a bar, walks up to two tables and asks: 'Can I join you?'",
    "Why did the developer go broke? Because he used up all his cache.",
    "Debugging is like being the detective in a crime movie where you are also the murderer.",
]

QUOTES = [
    "The best way to predict the future is to invent it. — Alan Kay",
    "First, solve the problem. Then, write the code. — John Johnson",
    "Success is the sum of small efforts, repeated day in and day out. — Robert Collier",
    "Simplicity is the soul of efficiency. — Austin Freeman",
    "Believe you can and you're halfway there. — Theodore Roosevelt",
]

HELP_TEXT = (
    "Here is what I can do for you, Sir:\n"
    "• **System & Info**: 'What time is it?', 'What is today's date?', 'Show system info', 'Tell me a joke', 'Give me a motivational quote'\n"
    "• **Web & Search**: 'Open YouTube / Google / GitHub / Gmail / ChatGPT / Spotify', 'Search Google for <topic>', 'Search YouTube for <topic>'\n"
    "• **Productivity**: 'Set a timer for 5 minutes', 'Start stopwatch', 'Add task <title>', 'List tasks', 'Save note <text>', 'Read notes'\n"
    "• **Memory**: 'Remember that my name is ...' (saves user-approved memory)\n"
    "• **Desktop Control**: 'Open calculator', 'Open notepad', 'Open VS Code', 'Open file explorer'\n"
    "• **Weather**: 'What's the weather in Mumbai?'\n"
    "• **Student Mode**: 'Prepare 10 viva questions on DBMS', 'Explain OS in Hinglish', 'Short note on AI'"
)


def _strip_wake_word(text: str) -> str:
    cleaned = text.strip()
    cleaned = re.sub(r"^(hey\s+jarvis|ok\s+jarvis|jarvis)[,:\s]+", "", cleaned, flags=re.IGNORECASE)
    return cleaned.strip()


def _parse_timer_seconds(text: str) -> Optional[int]:
    match = re.search(r"(\d+)\s*(second|sec|seconds|minute|min|minutes|hour|hr|hours)", text, re.IGNORECASE)
    if not match:
        return None
    amount = int(match.group(1))
    unit = match.group(2).lower()
    if unit.startswith("sec"):
        return amount
    if unit.startswith("min"):
        return amount * 60
    if unit.startswith("h"):
        return amount * 3600
    return None


async def process_command(raw_text: str) -> Dict[str, Any]:
    """
    Evaluate whether raw_text matches a structured JARVIS command.
    Returns dict with keys: handled (bool), intent (str), reply (str), action (dict|None).
    """
    cleaned = _strip_wake_word(raw_text)
    lower = cleaned.lower().strip()

    # 1. Greetings & Goodbye
    if re.fullmatch(r"(hi|hello|hey|good morning|good afternoon|good evening|namaste)", lower):
        return {
            "handled": True,
            "intent": "greeting",
            "reply": "At your service, Sir. All systems are online. How may I assist you today?",
            "action": None,
        }

    if re.fullmatch(r"(bye|goodbye|see you|exit|good night)", lower):
        return {
            "handled": True,
            "intent": "goodbye",
            "reply": "Standing by, Sir. Have a productive day ahead.",
            "action": None,
        }

    # 2. Time & Date
    if re.search(r"\b(what('s| is) the time|what time is it|current time|tell.*time|time now)\b", lower):
        now_str = datetime.now().strftime("%I:%M %p")
        return {
            "handled": True,
            "intent": "time",
            "reply": f"The current time is {now_str}, Sir.",
            "action": None,
        }

    if re.search(r"\b(what('s| is) today'?s? date|current date|today'?s? date|what day is it)\b", lower):
        date_str = datetime.now().strftime("%A, %B %d, %Y")
        return {
            "handled": True,
            "intent": "date",
            "reply": f"Today is {date_str}.",
            "action": None,
        }

    # 3. Joke & Quote & Help
    if "joke" in lower:
        return {"handled": True, "intent": "joke", "reply": random.choice(JOKES), "action": None}

    if "quote" in lower or "motivat" in lower:
        return {"handled": True, "intent": "quote", "reply": random.choice(QUOTES), "action": None}

    if lower in {"help", "help menu", "commands", "what can you do"}:
        return {"handled": True, "intent": "help", "reply": HELP_TEXT, "action": None}

    # 4. Web Search Commands
    google_match = re.match(r"^(?:search\s+google\s+(?:for\s+)?|google\s+)(.+)$", lower)
    if google_match:
        query = cleaned[len(cleaned) - len(google_match.group(1)):].strip()
        url = f"https://www.google.com/search?q={quote_plus(query)}"
        add_activity_log("Web Search", f"Google: {query}")
        return {
            "handled": True,
            "intent": "search_google",
            "reply": f"Searching Google for '{query}', Sir.",
            "action": {"type": "open_url", "url": url, "label": f"Google: {query}"},
        }

    yt_match = re.match(r"^(?:search\s+youtube\s+(?:for\s+)?|youtube\s+search\s+)(.+)$", lower)
    if yt_match:
        query = cleaned[len(cleaned) - len(yt_match.group(1)):].strip()
        url = f"https://www.youtube.com/results?search_query={quote_plus(query)}"
        add_activity_log("Web Search", f"YouTube: {query}")
        return {
            "handled": True,
            "intent": "search_youtube",
            "reply": f"Searching YouTube for '{query}'.",
            "action": {"type": "open_url", "url": url, "label": f"YouTube: {query}"},
        }

    # 5. Open Allowlisted Websites
    for site_key, site_url in ALLOWLISTED_WEBSITES.items():
        if re.search(rf"\bopen\s+{site_key}\b", lower):
            add_activity_log("Open Website", site_url)
            return {
                "handled": True,
                "intent": f"open_{site_key}",
                "reply": f"Opening {site_key.capitalize()} for you now.",
                "action": {"type": "open_url", "url": site_url, "label": site_key.capitalize()},
            }

    # 6. Timer & Stopwatch & Reminder
    if "timer" in lower:
        seconds = _parse_timer_seconds(lower)
        if seconds:
            add_activity_log("Timer Started", f"{seconds}s")
            return {
                "handled": True,
                "intent": "set_timer",
                "reply": f"Timer set for {seconds} seconds, Sir. I will alert you when it completes.",
                "action": {"type": "start_timer", "seconds": seconds, "label": f"{seconds}s Timer"},
            }
        return {
            "handled": True,
            "intent": "set_timer_prompt",
            "reply": "Please specify a duration, for example: 'Set a timer for 5 minutes'.",
            "action": None,
        }

    if "stopwatch" in lower:
        add_activity_log("Stopwatch Started", "Session stopwatch")
        return {
            "handled": True,
            "intent": "start_stopwatch",
            "reply": "Starting the stopwatch now, Sir.",
            "action": {"type": "start_stopwatch"},
        }

    rem_match = re.match(r"^(?:remind\s+me\s+(?:to\s+)?|set\s+(?:a\s+)?reminder\s+(?:to\s+)?)(.+)$", lower)
    if rem_match:
        reminder_text = cleaned[len(cleaned) - len(rem_match.group(1)):].strip()
        task = create_task(f"Reminder: {reminder_text}", priority="high")
        add_activity_log("Reminder Created", reminder_text)
        return {
            "handled": True,
            "intent": "create_reminder",
            "reply": f"Reminder saved to your task list: '{reminder_text}'.",
            "action": {"type": "refresh_tasks", "task": task},
        }

    # 7. Task Commands
    add_task_match = re.match(r"^(?:add\s+task|create\s+task|new\s+task)\s*:?\s*(.+)$", lower)
    if add_task_match:
        title = cleaned[len(cleaned) - len(add_task_match.group(1)):].strip()
        task = create_task(title)
        add_activity_log("Task Added", title)
        return {
            "handled": True,
            "intent": "add_task",
            "reply": f"Task added: '{task['title']}'.",
            "action": {"type": "refresh_tasks", "task": task},
        }

    if re.search(r"\b(list\s+tasks|show\s+tasks|my\s+tasks)\b", lower):
        tasks = list_tasks()
        if not tasks:
            return {"handled": True, "intent": "list_tasks", "reply": "You have no tasks right now, Sir.", "action": None}
        lines = [f"{'✓' if t['completed'] else '○'} [{t['id']}] {t['title']}" for t in tasks[:10]]
        return {
            "handled": True,
            "intent": "list_tasks",
            "reply": "Here are your current tasks:\n" + "\n".join(lines),
            "action": None,
        }

    complete_match = re.match(r"^(?:complete|finish|mark\s+done)\s+task\s+(\d+)$", lower)
    if complete_match:
        task_id = int(complete_match.group(1))
        updated = update_task(task_id, completed=True)
        if updated:
            add_activity_log("Task Completed", updated["title"])
            return {
                "handled": True,
                "intent": "complete_task",
                "reply": f"Marked task '{updated['title']}' as complete.",
                "action": {"type": "refresh_tasks"},
            }
        return {"handled": True, "intent": "complete_task", "reply": f"Task #{task_id} was not found.", "action": None}

    # 8. Notes Commands
    save_note_match = re.match(r"^(?:save\s+note|take\s+note|add\s+note)\s*:?\s*(.+)$", lower)
    if save_note_match:
        content = cleaned[len(cleaned) - len(save_note_match.group(1)):].strip()
        note = create_note("Voice Note", content)
        add_activity_log("Note Saved", content[:60])
        return {
            "handled": True,
            "intent": "save_note",
            "reply": f"Note saved: '{note['content']}'.",
            "action": {"type": "refresh_notes", "note": note},
        }

    if re.search(r"\b(read\s+(?:saved\s+)?notes|list\s+notes|show\s+notes)\b", lower):
        notes = list_notes()
        if not notes:
            return {"handled": True, "intent": "read_notes", "reply": "You have no saved notes yet.", "action": None}
        lines = [f"• {n['title']}: {n['content']}" for n in notes[:6]]
        return {
            "handled": True,
            "intent": "read_notes",
            "reply": "Here are your latest notes:\n" + "\n".join(lines),
            "action": None,
        }

    # 9. Memory Commands (explicit user approval only; never store secrets)
    mem_match = re.match(r"^(?:remember\s+(?:that\s+)?|save\s+memory\s*:?\s*)(.+)$", lower)
    if mem_match:
        mem_content = cleaned[len(cleaned) - len(mem_match.group(1)):].strip()
        if any(s in mem_content.lower() for s in ["api key", "password", "secret", "token", "pin"]):
            return {
                "handled": True,
                "intent": "memory_blocked",
                "reply": "For your security, I cannot store passwords, API keys, or sensitive credentials in memory.",
                "action": None,
            }
        mem = create_memory(mem_content, category="user")
        add_activity_log("Memory Saved", mem_content[:60])
        return {
            "handled": True,
            "intent": "save_memory",
            "reply": f"Understood, Sir. I will remember: '{mem['content']}'.",
            "action": {"type": "refresh_memories"},
        }

    # 10. Weather Commands
    weather_match = re.search(r"\bweather(?:\s+(?:in|for|at)\s+([a-zA-Z\s,]+))?", lower)
    if weather_match and ("weather" in lower or "temperature" in lower):
        city = (weather_match.group(1) or "").strip()
        if not city:
            settings = get_all_settings()
            city = settings.get("default_city", "").strip()
        if not city:
            return {
                "handled": True,
                "intent": "weather_ask_city",
                "reply": "Which city would you like me to check the weather for, Sir?",
                "action": {"type": "open_weather"},
            }
        w = await fetch_weather(city)
        if not w.get("ok"):
            return {"handled": True, "intent": "weather_error", "reply": w["error"], "action": None}
        add_activity_log("Weather Lookup", f"{w['city']}, {w['country']}")
        return {
            "handled": True,
            "intent": "weather",
            "reply": (
                f"Current weather in {w['city']}, {w['country']}: {w['condition']}, "
                f"{w['temperature_c']}°C (feels like {w['feels_like_c']}°C), "
                f"humidity {w['humidity_percent']}%, wind {w['wind_speed_kmh']} km/h."
            ),
            "action": {"type": "weather_data", "weather": w},
        }

    # 11. Desktop Control & System Info
    if re.search(r"\b(system\s+info|cpu\s+usage|ram\s+usage|battery\s+status)\b", lower):
        info = get_system_info()
        return {
            "handled": True,
            "intent": "system_info",
            "reply": (
                f"System telemetry: CPU at {info['cpu_percent']}%, RAM at {info['ram_percent']}% "
                f"({info['ram_used_gb']} / {info['ram_total_gb']} GB). "
                f"Battery: {info['battery']['label']}."
            ),
            "action": None,
        }

    app_aliases = {
        "calculator": ["calculator", "calc"],
        "notepad": ["notepad", "notes app"],
        "vscode": ["vs code", "vscode", "visual studio code"],
        "terminal": ["terminal", "command prompt", "cmd"],
        "explorer": ["file explorer", "explorer"],
    }
    for app_key, aliases in app_aliases.items():
        if any(re.search(rf"\bopen\s+{re.escape(alias)}\b", lower) for alias in aliases):
            res = execute_desktop_action("open_app", app_key, confirmed=False)
            if res.get("requires_confirmation"):
                return {
                    "handled": True,
                    "intent": "desktop_confirm",
                    "reply": res["message"],
                    "action": {
                        "type": "confirm_desktop_action",
                        "action_type": "open_app",
                        "target": app_key,
                        "message": res["message"],
                    },
                }
            add_activity_log("Desktop Action", f"open_app: {app_key}", "success" if res["success"] else "error")
            return {"handled": True, "intent": "desktop_action", "reply": res["message"], "action": None}

    # Not a direct deterministic command -> hand off to Gemini AI Brain
    return {"handled": False, "intent": "ai_chat", "reply": "", "action": None}

