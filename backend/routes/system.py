"""System health, telemetry, activity logs, and safe desktop control endpoints."""

from fastapi import APIRouter

from config.settings import ALLOWLISTED_APPS, DEFAULT_GEMINI_MODEL, is_gemini_configured, is_nvidia_configured
from database.db import add_activity_log, list_activity_logs
from models.schemas import DesktopActionRequest, PCActionRequest
from services.ai_service import check_gemini_health
from services.pc_control import execute_pc_action
from services.system_service import execute_desktop_action, get_system_info

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/health")
async def health_check(live: bool = False):
    """Return real backend & Gemini API health: CONNECTED | RATE_LIMITED | CONFIGURATION_ERROR | OFFLINE."""
    health = await check_gemini_health(force=live)
    conn_state = health["connection_state"]
    ai_mode = (
        "gemini"
        if conn_state == "CONNECTED"
        else ("nvidia" if health.get("nvidia_configured") else "demo")
    )
    return {
        "status": "online",
        "service": "JARVIS AI Backend",
        "connection_state": conn_state,
        "gemini_configured": health["gemini_configured"],
        "nvidia_configured": health["nvidia_configured"],
        "default_model": health["active_model"],
        "ai_mode": ai_mode,
        "message": health["message"],
    }


@router.get("/system-info")
def system_info():
    """Return real OS/CPU/RAM/Battery/Network telemetry."""
    return get_system_info()


@router.post("/desktop-action")
def desktop_action(req: DesktopActionRequest):
    """Execute a safe, allowlisted desktop action with confirmation enforcement."""
    result = execute_desktop_action(req.action_type, req.target, req.confirmed)
    if not result.get("requires_confirmation"):
        add_activity_log(
            "Desktop Action",
            f"{req.action_type}:{req.target}",
            "success" if result.get("success") else "error",
        )
    return result


@router.post("/pc-action")
def pc_action_endpoint(req: PCActionRequest):
    """Execute a validated Windows PC control action (with confirmation for sensitive actions)."""
    result = execute_pc_action(req.action, req.params, confirmed=req.confirmed)
    if not result.get("requires_confirmation"):
        add_activity_log(
            f"PC: {req.action}",
            str(req.params),
            "success" if result.get("success") else "error",
        )
    return result


@router.get("/desktop-apps")
def list_allowlisted_apps():
    return {
        "apps": [
            {"key": k, "label": v["label"], "sensitive": v["sensitive"]}
            for k, v in ALLOWLISTED_APPS.items()
        ]
    }


@router.get("/activity-logs")
def get_activity_logs():
    return {"logs": list_activity_logs(limit=40)}

