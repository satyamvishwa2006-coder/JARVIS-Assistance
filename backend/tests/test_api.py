"""Automated backend API & command engine tests for JARVIS AI."""

from fastapi.testclient import TestClient

from main import app


def test_health_endpoint():
    with TestClient(app) as client:
        resp = client.get("/api/health")
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "online"
        assert "gemini_configured" in data
        assert data["ai_mode"] in ("gemini", "nvidia", "demo")


def test_system_info_endpoint():
    with TestClient(app) as client:
        resp = client.get("/api/system-info")
        assert resp.status_code == 200
        data = resp.json()
        assert isinstance(data["cpu_percent"], (int, float))
        assert isinstance(data["ram_percent"], (int, float))
        assert "battery" in data


def test_command_engine_time_and_search():
    with TestClient(app) as client:
        r1 = client.post("/api/command", json={"text": "Hey Jarvis, what time is it?"})
        assert r1.status_code == 200
        assert r1.json()["handled"] is True
        assert r1.json()["intent"] == "time"

        r2 = client.post("/api/command", json={"text": "Search Google for Python tutorials"})
        assert r2.status_code == 200
        d2 = r2.json()
        assert d2["handled"] is True
        assert d2["action"]["type"] == "open_url"
        assert "google.com/search" in d2["action"]["url"]


def test_chat_endpoint():
    with TestClient(app) as client:
        resp = client.post(
            "/api/chat",
            json={"message": "Explain artificial intelligence", "student_mode": True, "conversation_mode": "study"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert len(data["reply"]) > 10
        assert data["ai_source"] in ("gemini", "nvidia", "demo")


def test_chat_stream_endpoint():
    with TestClient(app) as client:
        with client.stream(
            "POST",
            "/api/chat/stream",
            json={"message": "What time is it?", "conversation_mode": "quick"},
        ) as resp:
            assert resp.status_code == 200
            body = "".join(resp.iter_text())
            assert '"type": "chunk"' in body
            assert '"type": "done"' in body


def test_tasks_crud():
    with TestClient(app) as client:
        create = client.post("/api/tasks", json={"title": "Prepare DBMS viva", "priority": "high"})
        assert create.status_code == 201
        task_id = create.json()["task"]["id"]

        listed = client.get("/api/tasks")
        assert listed.status_code == 200
        assert any(t["id"] == task_id for t in listed.json()["tasks"])

        patched = client.patch(f"/api/tasks/{task_id}", json={"completed": True})
        assert patched.status_code == 200
        assert patched.json()["task"]["completed"] is True

        deleted = client.delete(f"/api/tasks/{task_id}")
        assert deleted.status_code == 200


def test_notes_and_memory_crud():
    with TestClient(app) as client:
        note = client.post("/api/notes", json={"title": "OS Note", "content": "Process vs Thread"})
        assert note.status_code == 201
        note_id = note.json()["note"]["id"]
        assert client.delete(f"/api/notes/{note_id}").status_code == 200

        mem = client.post("/api/memory", json={"content": "My name is Alex", "category": "profile"})
        assert mem.status_code == 201
        mem_id = mem.json()["memory"]["id"]
        assert client.delete(f"/api/memory/{mem_id}").status_code == 200


def test_personality_defaults_persistence_and_reset():
    with TestClient(app) as client:
        reset_resp = client.post("/api/settings/reset")
        assert reset_resp.status_code == 200
        defaults = reset_resp.json()["settings"]
        assert defaults["humour_level"] == "65"
        assert defaults["emotional_expression"] == "75"
        assert defaults["preferred_language"] == "auto_detect"
        assert defaults["laughter_enabled"] == "true"
        assert defaults["auto_language_detect"] == "true"

        upd = client.post(
            "/api/settings",
            json={"humour_level": 85, "emotional_expression": 90, "preferred_language": "hinglish"},
        )
        assert upd.status_code == 200
        saved = client.get("/api/settings").json()["settings"]
        assert saved["humour_level"] == "85"
        assert saved["emotional_expression"] == "90"
        assert saved["preferred_language"] == "hinglish"

        # Restore defaults
        client.post("/api/settings/reset")


def test_auto_language_detection_and_chat():
    from services.ai_service import detect_message_language

    assert detect_message_language("What is RAM?", "auto_detect", True) == "english"
    assert detect_message_language("कृपया बताइए कि RAM क्या है?", "auto_detect", True) == "hindi"
    assert detect_message_language("Bhai CPU kya hota hai samjhao", "auto_detect", True) == "hinglish"
    assert detect_message_language("Explain AI in Hindi", "auto_detect", True) == "hindi"

    with TestClient(app) as client:
        r_en = client.post("/api/chat", json={"message": "What is 2 + 2?", "conversation_mode": "quick"})
        assert r_en.status_code == 200
        assert r_en.json()["detected_language"] == "english"

        r_hi = client.post("/api/chat", json={"message": "कृपया एक छोटा उदाहरण दें", "conversation_mode": "quick"})
        assert r_hi.status_code == 200
        assert r_hi.json()["detected_language"] == "hindi"

        r_hg = client.post("/api/chat", json={"message": "Bhai RAM kya hai samjhao", "conversation_mode": "quick"})
        assert r_hg.status_code == 200
        assert r_hg.json()["detected_language"] == "hinglish"


def test_hindi_hinglish_pc_intent_parser_and_safe_actions():
    from pathlib import Path
    from commands.pc_intents import parse_local_pc_steps
    from services.pc_control import execute_pc_action

    cases = [
        ("Jarvis Chrome chalao.", [("open_app", {"app": "chrome"})]),
        ("Google khol do.", [("open_url", {"url": "https://www.google.com"})]),
        ("Internet pe search karo AI projects.", [("search_web", {"engine": "google", "query": "AI projects"})]),
        ("Bhai mera calculator kholo.", [("open_app", {"app": "calculator"})]),
        ("Ye window hatao.", [("manage_window", {"operation": "minimize"})]),
        ("Sab minimize kar do.", [("manage_window", {"operation": "minimize_all"})]),
        ("Volume thoda kam karo.", [("volume", {"mode": "down"})]),
        ("Awaaz 80 percent kar do.", [("volume", {"mode": "set", "level": 80})]),
        ("Ek screenshot le.", [("screenshot", {})]),
        ("Downloads mein jao.", [("open_folder", {"location": "downloads"})]),
        ("Desktop par ek folder banao jiska naam College ho.", [("create_folder", {"location": "desktop", "name": "College"})]),
        ("Computer lock kar do.", [("lock_pc", {})]),
        ("Abhi jo app khula hai usko band kar do.", [("close_active_window", {})]),
    ]
    for text, expected in cases:
        parsed = parse_local_pc_steps(text)
        assert parsed == expected, f"Failed on: {text} -> {parsed}"

    multi_notepad = parse_local_pc_steps("Notepad kholo aur mera naam likho.")
    assert multi_notepad is not None and len(multi_notepad) == 2
    assert multi_notepad[0] == ("open_app", {"app": "notepad"})
    assert multi_notepad[1][0] == "type_text"

    multi_copy = parse_local_pc_steps("Isko copy karke dusri jagah paste kar do.")
    assert multi_copy == [
        ("press_hotkey", {"shortcut": "copy"}),
        ("press_hotkey", {"shortcut": "switch_window"}),
        ("press_hotkey", {"shortcut": "paste"}),
    ]

    # Real Windows execution checks (safe, non-destructive)
    running = execute_pc_action("list_running_apps")
    assert running["success"] is True

    lock_guard = execute_pc_action("lock_pc", confirmed=False)
    assert lock_guard["requires_confirmation"] is True

    shot = execute_pc_action("screenshot")
    assert shot["success"] is True
    Path(shot["path"]).unlink(missing_ok=True)

    with TestClient(app) as client:
        bad = client.post("/api/pc-action", json={"action": "rm_rf", "params": {}, "confirmed": True})
        assert bad.status_code == 200
        assert bad.json()["success"] is False

