"""Command engine endpoint."""

from fastapi import APIRouter

from commands.engine import process_command
from models.schemas import CommandRequest, CommandResponse

router = APIRouter(prefix="/api", tags=["command"])


@router.post("/command", response_model=CommandResponse)
async def run_command_endpoint(req: CommandRequest):
    """Evaluate a direct command against the JARVIS modular command engine."""
    result = await process_command(req.text)
    return CommandResponse(
        handled=result["handled"],
        intent=result["intent"],
        reply=result["reply"],
        action=result.get("action"),
        ai_source="command" if result["handled"] else "none",
    )

