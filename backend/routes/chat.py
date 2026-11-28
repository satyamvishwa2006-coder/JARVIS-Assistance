"""Chat & conversational AI endpoints (async standard + ultra-low-latency SSE streaming)."""

import json
from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from commands.engine import process_command
from database.db import (
    add_activity_log,
    add_chat_message,
    clear_chat_history,
    get_all_settings,
    list_chat_history,
)
from models.schemas import ChatRequest, ChatResponse
from services.ai_service import generate_ai_reply_async, reset_session, stream_ai_reply_async

router = APIRouter(prefix="/api", tags=["chat"])


@router.post("/chat", response_model=ChatResponse)
async def chat(req: ChatRequest):
    """Standard non-streaming JARVIS conversational endpoint."""
    settings = get_all_settings()
    save_history = settings.get("save_chat_history", "true") == "true"
    student_mode = req.student_mode or (settings.get("student_mode", "false") == "true")
    conv_mode = "study" if student_mode else (req.conversation_mode or settings.get("conversation_mode", "normal"))

    if save_history:
        add_chat_message("user", req.message, mode=conv_mode, ai_source="user")

    cmd_result = await process_command(req.message)
    if cmd_result["handled"]:
        reply = cmd_result["reply"]
        ai_source = "command"
        model_used = settings.get("ai_model", "gemini-4-hydrogen")
        interaction_id = None
        detected_language = "english"
        action = cmd_result.get("action")
    else:
        reply, ai_source, model_used, interaction_id, detected_language = await generate_ai_reply_async(
            message=req.message,
            student_mode=student_mode,
            session_id=req.session_id or "default",
            requested_model=req.model,
            conversation_mode=conv_mode,
        )
        action = None
        add_activity_log("AI Query", f"{ai_source} ({model_used})")

    if save_history:
        add_chat_message("assistant", reply, mode=conv_mode, ai_source=ai_source)

    return ChatResponse(
        reply=reply,
        ai_source=ai_source,
        model=model_used,
        student_mode=student_mode,
        conversation_mode=conv_mode,
        detected_language=detected_language,
        interaction_id=interaction_id,
        action=action,
    )


@router.post("/chat/stream")
async def chat_stream(req: ChatRequest):
    """Async ultra-low-latency Server-Sent Events (SSE) streaming chat endpoint."""
    settings = get_all_settings()
    save_history = settings.get("save_chat_history", "true") == "true"
    student_mode = req.student_mode or (settings.get("student_mode", "false") == "true")
    conv_mode = "study" if student_mode else (req.conversation_mode or settings.get("conversation_mode", "normal"))

    if save_history:
        add_chat_message("user", req.message, mode=conv_mode, ai_source="user")

    cmd_result = await process_command(req.message)

    async def event_generator():
        if cmd_result["handled"]:
            reply = cmd_result["reply"]
            yield f"data: {json.dumps({'type': 'chunk', 'text': reply})}\n\n"
            if save_history:
                add_chat_message("assistant", reply, mode=conv_mode, ai_source="command")
            done_payload = {
                "type": "done",
                "ai_source": "command",
                "model": settings.get("ai_model", "gemini-4-hydrogen"),
                "conversation_mode": conv_mode,
                "action": cmd_result.get("action"),
            }
            yield f"data: {json.dumps(done_payload)}\n\n"
            return

        meta = None
        async for kind, payload in stream_ai_reply_async(
            message=req.message,
            student_mode=student_mode,
            session_id=req.session_id or "default",
            requested_model=req.model,
            conversation_mode=conv_mode,
        ):
            if kind == "chunk":
                yield f"data: {json.dumps({'type': 'chunk', 'text': payload})}\n\n"
            elif kind == "done":
                meta = payload

        if meta:
            full_text = meta.get("full_text", "")
            ai_source = meta.get("ai_source", "demo")
            model_used = meta.get("model", "gemini-4-hydrogen")
            add_activity_log("AI Stream", f"{ai_source} ({model_used})")
            if save_history and full_text:
                add_chat_message("assistant", full_text, mode=conv_mode, ai_source=ai_source)
            done_payload = {
                "type": "done",
                "ai_source": ai_source,
                "model": model_used,
                "conversation_mode": conv_mode,
                "detected_language": meta.get("detected_language", "english"),
                "action": None,
                "error": meta.get("error"),
            }
            yield f"data: {json.dumps(done_payload)}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.get("/chat/history")
def get_history():
    return {"messages": list_chat_history(limit=60)}


@router.delete("/chat/history")
def delete_history(session_id: str = "default"):
    deleted = clear_chat_history()
    reset_session(session_id)
    add_activity_log("Chat Cleared", f"Removed {deleted} messages")
    return {"cleared": deleted}
