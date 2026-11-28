"""Safe system monitoring and allowlisted desktop control service."""

import os
import platform
import socket
import subprocess
import time
from pathlib import Path
from typing import Any, Dict, Optional

import psutil

from config.settings import ALLOWLISTED_APPS


def check_internet_connectivity(timeout: float = 1.5) -> bool:
    """Check basic internet reachability without blocking."""
    try:
        with socket.create_connection(("1.1.1.1", 53), timeout=timeout):
            return True
    except OSError:
        return False


def get_system_info() -> Dict[str, Any]:
    """Return real system telemetry using psutil. Unavailable metrics are explicitly None."""
    cpu_percent = psutil.cpu_percent(interval=0.15)
    vm = psutil.virtual_memory()

    battery_info: Dict[str, Any] = {
        "available": False,
        "percent": None,
        "power_plugged": None,
        "label": "Unavailable on this device",
    }
    try:
        batt = psutil.sensors_battery()
        if batt is not None:
            battery_info = {
                "available": True,
                "percent": round(batt.percent, 1),
                "power_plugged": bool(batt.power_plugged),
                "label": f"{round(batt.percent)}% ({'Charging' if batt.power_plugged else 'On Battery'})",
            }
    except Exception:
        pass

    uptime_seconds = int(time.time() - psutil.boot_time())

    return {
        "os": platform.system(),
        "os_release": platform.release(),
        "machine": platform.machine(),
        "hostname": platform.node(),
        "cpu_percent": round(cpu_percent, 1),
        "cpu_cores": psutil.cpu_count(logical=True),
        "ram_percent": round(vm.percent, 1),
        "ram_used_gb": round(vm.used / (1024 ** 3), 2),
        "ram_total_gb": round(vm.total / (1024 ** 3), 2),
        "battery": battery_info,
        "internet_connected": check_internet_connectivity(),
        "uptime_seconds": uptime_seconds,
    }


def _os_key() -> str:
    sys_name = platform.system().lower()
    if sys_name == "windows":
        return "windows"
    if sys_name == "darwin":
        return "darwin"
    return "linux"


def execute_desktop_action(action_type: str, target: str, confirmed: bool = False) -> Dict[str, Any]:
    """
    Execute a strictly allowlisted desktop action.
    Never runs arbitrary shell commands. Requires explicit confirmation for sensitive actions.
    """
    os_key = _os_key()

    if action_type == "open_app":
        app_key = target.lower().strip()
        if app_key not in ALLOWLISTED_APPS:
            return {
                "success": False,
                "requires_confirmation": False,
                "message": f"Application '{target}' is not in the JARVIS safe allowlist.",
            }

        app_cfg = ALLOWLISTED_APPS[app_key]
        if app_cfg.get("sensitive") and not confirmed:
            return {
                "success": False,
                "requires_confirmation": True,
                "action_type": action_type,
                "target": app_key,
                "message": f"Please confirm before opening {app_cfg['label']}.",
            }

        cmd = app_cfg.get(os_key)
        if not cmd:
            return {
                "success": False,
                "requires_confirmation": False,
                "message": f"{app_cfg['label']} is not configured for {platform.system()}.",
            }

        try:
            subprocess.Popen(cmd, shell=False)
            return {
                "success": True,
                "requires_confirmation": False,
                "message": f"Launched {app_cfg['label']}.",
            }
        except FileNotFoundError:
            return {
                "success": False,
                "requires_confirmation": False,
                "message": f"{app_cfg['label']} was not found on this system.",
            }
        except Exception as exc:
            return {
                "success": False,
                "requires_confirmation": False,
                "message": f"Could not launch {app_cfg['label']}: {exc}",
            }

    if action_type == "open_folder":
        if not confirmed:
            return {
                "success": False,
                "requires_confirmation": True,
                "action_type": action_type,
                "target": target,
                "message": f"Please confirm opening folder: {target}",
            }

        folder_path = Path(target).expanduser().resolve()
        if not folder_path.exists() or not folder_path.is_dir():
            return {
                "success": False,
                "requires_confirmation": False,
                "message": f"Folder does not exist: {folder_path}",
            }

        # Block sensitive system/user credential directories
        blocked_parts = {".ssh", ".aws", ".gnupg", "system32", "windows"}
        if any(part.lower() in blocked_parts for part in folder_path.parts):
            return {
                "success": False,
                "requires_confirmation": False,
                "message": "Access to sensitive system or credential folders is blocked for safety.",
            }

        try:
            if os_key == "windows":
                os.startfile(str(folder_path))  # type: ignore[attr-defined]
            elif os_key == "darwin":
                subprocess.Popen(["open", str(folder_path)], shell=False)
            else:
                subprocess.Popen(["xdg-open", str(folder_path)], shell=False)
            return {
                "success": True,
                "requires_confirmation": False,
                "message": f"Opened folder: {folder_path}",
            }
        except Exception as exc:
            return {
                "success": False,
                "requires_confirmation": False,
                "message": f"Could not open folder: {exc}",
            }

    return {
        "success": False,
        "requires_confirmation": False,
        "message": "Unsupported desktop action.",
    }

