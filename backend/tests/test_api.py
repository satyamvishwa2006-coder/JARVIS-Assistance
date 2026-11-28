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
        assert data["ai_mode"] in ("gemini", "demo")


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

