"""System health, telemetry, activity logs, and safe desktop control endpoints."""

from fastapi import APIRouter

from config.settings import ALLOWLISTED_APPS, DEFAULT_GEMINI_MODEL, is_gemini_configured, is_nvidia_configured
from database.db import add_activity_log, list_activity_logs
from models.schemas import DesktopActionRequest
from services.system_service import execute_desktop_action, get_system_info

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/health")
def health_check():
    """Return backend health, Gemini/NVIDIA key configuration status, and active model."""
    gem_ok = is_gemini_configured()
    nv_ok = is_nvidia_configured()
    return {
        "status": "online",
        "service": "JARVIS AI Backend",
        "gemini_configured": gem_ok,
        "nvidia_configured": nv_ok,
        "default_model": DEFAULT_GEMINI_MODEL,
        "ai_mode": "gemini" if gem_ok else ("nvidia" if nv_ok else "demo"),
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

