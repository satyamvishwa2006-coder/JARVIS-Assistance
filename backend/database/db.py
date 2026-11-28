"""SQLite database setup and persistence helpers for JARVIS AI."""

import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from config.settings import DATABASE_PATH, DEFAULT_GEMINI_MODEL


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


DEFAULT_SETTINGS: Dict[str, str] = {
    "voice_enabled": "true",
    "voice_rate": "1.0",
    "voice_volume": "1.0",
    "voice_name": "",
    "muted": "false",
    "auto_listen": "false",
    "wake_word_enabled": "false",
    "startup_greeting": "true",
    "shutdown_greeting": "true",
    "preferred_name": "",
    "save_chat_history": "true",
    "student_mode": "false",
    "conversation_mode": "normal",
    "humour_level": "65",
    "emotional_expression": "75",
    "preferred_language": "auto_detect",
    "laughter_enabled": "true",
    "auto_language_detect": "true",
    "ai_model": DEFAULT_GEMINI_MODEL,
    "theme": "cyan-hud",
    "default_city": "",
}


def init_db() -> None:
    """Initialize SQLite tables and default settings."""
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    with get_connection() as conn:
        cursor = conn.cursor()
        cursor.executescript(
            """
            CREATE TABLE IF NOT EXISTS tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                completed INTEGER NOT NULL DEFAULT 0,
                priority TEXT NOT NULL DEFAULT 'normal',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS chat_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                mode TEXT NOT NULL DEFAULT 'normal',
                ai_source TEXT NOT NULL DEFAULT 'gemini',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS memories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                category TEXT NOT NULL DEFAULT 'general',
                content TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS activity_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                action TEXT NOT NULL,
                details TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'success',
                created_at TEXT NOT NULL
            );
            """
        )

        for key, value in DEFAULT_SETTINGS.items():
            cursor.execute(
                "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
                (key, value),
            )
        conn.commit()


@contextmanager
def get_connection():
    """Yield a SQLite connection with Row factory and WAL mode enabled."""
    conn = sqlite3.connect(str(DATABASE_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    try:
        yield conn
    finally:
        conn.close()


def get_chat_context_bundle(history_limit: int = 8) -> Dict[str, Any]:
    """Fetch settings, recent chat history, and memories in a single SQLite connection."""
    with get_connection() as conn:
        settings_rows = conn.execute("SELECT key, value FROM settings").fetchall()
        history_rows = conn.execute(
            "SELECT id, role, content, mode, ai_source, created_at FROM chat_history ORDER BY id DESC LIMIT ?",
            (history_limit,),
        ).fetchall()
        memory_rows = conn.execute(
            "SELECT id, category, content, created_at FROM memories ORDER BY id DESC"
        ).fetchall()
    return {
        "settings": {r["key"]: r["value"] for r in settings_rows},
        "history": [dict(r) for r in reversed(history_rows)],
        "memories": [dict(r) for r in memory_rows],
    }


# --- Tasks ---
def list_tasks() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT id, title, completed, priority, created_at FROM tasks ORDER BY completed ASC, id DESC"
        ).fetchall()
        return [
            {
                "id": r["id"],
                "title": r["title"],
                "completed": bool(r["completed"]),
                "priority": r["priority"],
                "created_at": r["created_at"],
            }
            for r in rows
        ]


def create_task(title: str, priority: str = "normal") -> Dict[str, Any]:
    now = utc_now_iso()
    with get_connection() as conn:
        cur = conn.execute(
            "INSERT INTO tasks (title, completed, priority, created_at) VALUES (?, 0, ?, ?)",
            (title.strip(), priority, now),
        )
        conn.commit()
        task_id = cur.lastrowid
    return {"id": task_id, "title": title.strip(), "completed": False, "priority": priority, "created_at": now}


def update_task(task_id: int, completed: Optional[bool] = None, title: Optional[str] = None) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        existing = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
        if not existing:
            return None
        new_completed = int(completed) if completed is not None else existing["completed"]
        new_title = title.strip() if title is not None else existing["title"]
        conn.execute(
            "UPDATE tasks SET completed = ?, title = ? WHERE id = ?",
            (new_completed, new_title, task_id),
        )
        conn.commit()
        updated = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
        return {
            "id": updated["id"],
            "title": updated["title"],
            "completed": bool(updated["completed"]),
            "priority": updated["priority"],
            "created_at": updated["created_at"],
        }


def delete_task(task_id: int) -> bool:
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
        conn.commit()
        return cur.rowcount > 0


# --- Notes ---
def list_notes() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT id, title, content, created_at FROM notes ORDER BY id DESC"
        ).fetchall()
        return [dict(r) for r in rows]


def create_note(title: str, content: str) -> Dict[str, Any]:
    now = utc_now_iso()
    clean_title = title.strip() or "Quick Note"
    clean_content = content.strip()
    with get_connection() as conn:
        cur = conn.execute(
            "INSERT INTO notes (title, content, created_at) VALUES (?, ?, ?)",
            (clean_title, clean_content, now),
        )
        conn.commit()
        note_id = cur.lastrowid
    return {"id": note_id, "title": clean_title, "content": clean_content, "created_at": now}


def delete_note(note_id: int) -> bool:
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM notes WHERE id = ?", (note_id,))
        conn.commit()
        return cur.rowcount > 0


# --- Memories ---
def list_memories() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT id, category, content, created_at FROM memories ORDER BY id DESC"
        ).fetchall()
        return [dict(r) for r in rows]


def create_memory(content: str, category: str = "general") -> Dict[str, Any]:
    now = utc_now_iso()
    with get_connection() as conn:
        cur = conn.execute(
            "INSERT INTO memories (category, content, created_at) VALUES (?, ?, ?)",
            (category.strip() or "general", content.strip(), now),
        )
        conn.commit()
        mem_id = cur.lastrowid
    return {"id": mem_id, "category": category.strip() or "general", "content": content.strip(), "created_at": now}


def delete_memory(memory_id: int) -> bool:
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM memories WHERE id = ?", (memory_id,))
        conn.commit()
        return cur.rowcount > 0


def clear_memories() -> int:
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM memories")
        conn.commit()
        return cur.rowcount


# --- Chat History ---
def list_chat_history(limit: int = 50) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT id, role, content, mode, ai_source, created_at FROM chat_history ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [dict(r) for r in reversed(rows)]


def add_chat_message(role: str, content: str, mode: str = "normal", ai_source: str = "gemini") -> Dict[str, Any]:
    now = utc_now_iso()
    with get_connection() as conn:
        cur = conn.execute(
            "INSERT INTO chat_history (role, content, mode, ai_source, created_at) VALUES (?, ?, ?, ?, ?)",
            (role, content, mode, ai_source, now),
        )
        conn.commit()
        msg_id = cur.lastrowid
    return {"id": msg_id, "role": role, "content": content, "mode": mode, "ai_source": ai_source, "created_at": now}


def clear_chat_history() -> int:
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM chat_history")
        conn.commit()
        return cur.rowcount


# --- Settings ---
def get_all_settings() -> Dict[str, str]:
    with get_connection() as conn:
        rows = conn.execute("SELECT key, value FROM settings").fetchall()
        return {r["key"]: r["value"] for r in rows}


def update_settings(updates: Dict[str, Any]) -> Dict[str, str]:
    with get_connection() as conn:
        for key, value in updates.items():
            if value is None:
                continue
            str_val = str(value).lower() if isinstance(value, bool) else str(value)
            conn.execute(
                "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (key, str_val),
            )
        conn.commit()
    return get_all_settings()


def reset_settings_to_defaults() -> Dict[str, str]:
    """Reset all settings back to their default values."""
    return update_settings(DEFAULT_SETTINGS)


# --- Activity Logs ---
def add_activity_log(action: str, details: str = "", status: str = "success") -> Dict[str, Any]:
    now = utc_now_iso()
    with get_connection() as conn:
        cur = conn.execute(
            "INSERT INTO activity_logs (action, details, status, created_at) VALUES (?, ?, ?, ?)",
            (action, details, status, now),
        )
        conn.commit()
        log_id = cur.lastrowid
    return {"id": log_id, "action": action, "details": details, "status": status, "created_at": now}


def list_activity_logs(limit: int = 40) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT id, action, details, status, created_at FROM activity_logs ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]

