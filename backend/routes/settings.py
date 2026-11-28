"""Settings endpoints."""

from fastapi import APIRouter

from config.settings import AVAILABLE_MODELS, is_gemini_configured, is_nvidia_configured
from database.db import add_activity_log, get_all_settings, reset_settings_to_defaults, update_settings
from models.schemas import SettingsUpdate

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("")
def get_settings():
    return {
        "settings": get_all_settings(),
        "available_models": AVAILABLE_MODELS,
        "gemini_configured": is_gemini_configured(),
        "nvidia_configured": is_nvidia_configured(),
    }


@router.post("")
def save_settings(req: SettingsUpdate):
    updates = req.model_dump(exclude_none=True)
    updated = update_settings(updates)
    add_activity_log("Settings Updated", ", ".join(updates.keys()) or "no-op")
    return {
        "settings": updated,
        "available_models": AVAILABLE_MODELS,
        "gemini_configured": is_gemini_configured(),
        "nvidia_configured": is_nvidia_configured(),
    }


@router.post("/reset")
def reset_settings():
    defaults = reset_settings_to_defaults()
    add_activity_log("Settings Reset", "Restored default personality and voice settings")
    return {
        "settings": defaults,
        "available_models": AVAILABLE_MODELS,
        "gemini_configured": is_gemini_configured(),
        "nvidia_configured": is_nvidia_configured(),
    }
