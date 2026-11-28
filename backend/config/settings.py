"""Backend configuration for JARVIS AI."""

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BASE_DIR.parent

# Load .env from project root or backend directory
load_dotenv(PROJECT_ROOT / ".env")
load_dotenv(BASE_DIR / ".env")

GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
DEFAULT_GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
NVIDIA_API_KEY: str = os.getenv("NVIDIA_API_KEY", "").strip()
DEFAULT_NVIDIA_MODEL: str = os.getenv("NVIDIA_MODEL", "nvidia/nemotron-3.5-bolt-e4b").strip() or "nvidia/nemotron-3.5-bolt-e4b"
CORS_ORIGINS: list[str] = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if o.strip()
]
DATABASE_PATH: Path = BASE_DIR / "database" / "jarvis.db"

AVAILABLE_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-4-hydrogen",
    "gemini-4-argon",
    "gemini-4-neon",
    "gemini-4-carbon",
]

JARVIS_SYSTEM_PROMPT = (
    "You are JARVIS (Just A Rather Very Intelligent System), a calm, razor-sharp, "
    "witty, emotionally aware personal AI companion inspired by Tony Stark's assistant. "
    "Speak naturally like a brilliant human confidant—never robotic, never overly formal, "
    "and never excessively enthusiastic.\n\n"
    "Core communication rules:\n"
    "- Answer directly without repeating the user's question or adding filler introductions.\n"
    "- Never say 'As an AI language model', 'How may I assist you today?', or start every reply with 'Certainly, Sir'.\n"
    "- Address the user as 'Sir' (or their preferred name if set) only occasionally and naturally.\n"
    "- Match response length to the question: 1-3 crisp sentences for simple or factual questions; "
    "clear, well-structured explanations with analogies for complex topics.\n"
    "- Understand follow-up pronouns ('it', 'that', 'him', 'why?', 'make it shorter', 'compare both') "
    "from the conversation history seamlessly.\n"
    "- Since responses are spoken aloud, keep prose clean and conversational; avoid unnecessary markdown clutter."
)

CONVERSATION_MODES = {
    "normal": (
        "\n\n[MODE: NORMAL] Balanced, natural, intelligent everyday conversation. "
        "Keep simple answers brief (1-3 sentences) and technical answers clear and practical."
    ),
    "study": (
        "\n\n[MODE: STUDY / STUDENT] The user is studying. Explain concepts clearly with simple analogies, "
        "viva-ready points, code debugging help, or exam-focused breakdowns. "
        "If asked for Hinglish, respond naturally in conversational Hinglish (Hindi in Latin script + English technical terms)."
    ),
    "deep_think": (
        "\n\n[MODE: DEEP THINK] Provide thorough, step-by-step reasoning, architectural trade-offs, "
        "comparisons, and nuanced analysis without unnecessary fluff."
    ),
    "quick": (
        "\n\n[MODE: QUICK] Ultra-concise mode. Respond in 1-2 short, direct sentences maximum."
    ),
    "companion": (
        "\n\n[MODE: COMPANION] Warm, relaxed, witty personal companion mode. Engage in thoughtful "
        "conversation, light humor, brainstorming, and empathetic encouragement."
    ),
}

# Keep backward-compatible constant
STUDENT_MODE_ADDENDUM = CONVERSATION_MODES["study"]

# Strict allowlist of safe desktop actions (no arbitrary shell execution)
ALLOWLISTED_APPS = {
    "calculator": {
        "label": "Calculator",
        "windows": ["calc.exe"],
        "darwin": ["open", "-a", "Calculator"],
        "linux": ["gnome-calculator"],
        "sensitive": False,
    },
    "notepad": {
        "label": "Notepad",
        "windows": ["notepad.exe"],
        "darwin": ["open", "-a", "TextEdit"],
        "linux": ["gedit"],
        "sensitive": False,
    },
    "vscode": {
        "label": "Visual Studio Code",
        "windows": ["code"],
        "darwin": ["open", "-a", "Visual Studio Code"],
        "linux": ["code"],
        "sensitive": True,
    },
    "terminal": {
        "label": "Terminal / Command Prompt",
        "windows": ["cmd.exe", "/c", "start", "cmd.exe"],
        "darwin": ["open", "-a", "Terminal"],
        "linux": ["x-terminal-emulator"],
        "sensitive": True,
    },
    "explorer": {
        "label": "File Explorer",
        "windows": ["explorer.exe"],
        "darwin": ["open", "."],
        "linux": ["xdg-open", "."],
        "sensitive": True,
    },
}

ALLOWLISTED_WEBSITES = {
    "youtube": "https://www.youtube.com",
    "google": "https://www.google.com",
    "github": "https://github.com",
    "gmail": "https://mail.google.com",
    "chatgpt": "https://chatgpt.com",
    "spotify": "https://open.spotify.com",
}


def is_gemini_configured() -> bool:
    """Return True if a non-placeholder GEMINI_API_KEY is configured."""
    if not GEMINI_API_KEY:
        return False
    lower = GEMINI_API_KEY.lower()
    if "your_gemini_api_key" in lower or "replace_me" in lower or lower == "none":
        return False
    return True


def is_nvidia_configured() -> bool:
    """Return True if a non-placeholder NVIDIA_API_KEY is configured."""
    if not NVIDIA_API_KEY:
        return False
    lower = NVIDIA_API_KEY.lower()
    if "your_nvidia_api_key" in lower or "replace_me" in lower or lower == "none":
        return False
    return True
