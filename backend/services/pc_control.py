"""Real, allowlisted Windows PC Control Engine using pyautogui, pygetwindow, pycaw, psutil, and Win32 APIs."""

import ctypes
import os
import platform
import re
import subprocess
import webbrowser
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import quote_plus

import psutil

IS_WINDOWS = platform.system().lower() == "windows"

# Safe, allowlisted application definitions (no arbitrary shell execution)
PC_APPS: Dict[str, Dict[str, Any]] = {
    "chrome": {
        "label": "Google Chrome",
        "paths": [
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
        ],
        "fallback_cmd": ["cmd.exe", "/c", "start", "chrome"],
        "process_names": ["chrome.exe"],
        "sensitive": False,
    },
    "edge": {
        "label": "Microsoft Edge",
        "paths": [
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        ],
        "fallback_cmd": ["cmd.exe", "/c", "start", "msedge"],
        "process_names": ["msedge.exe"],
        "sensitive": False,
    },
    "notepad": {
        "label": "Notepad",
        "paths": [],
        "fallback_cmd": ["notepad.exe"],
        "process_names": ["notepad.exe"],
        "sensitive": False,
    },
    "calculator": {
        "label": "Calculator",
        "paths": [],
        "fallback_cmd": ["calc.exe"],
        "process_names": ["CalculatorApp.exe", "calc.exe"],
        "sensitive": False,
    },
    "vscode": {
        "label": "Visual Studio Code",
        "paths": [
            os.path.expandvars(r"%LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe"),
            r"C:\Program Files\Microsoft VS Code\Code.exe",
        ],
        "fallback_cmd": ["code"],
        "process_names": ["Code.exe"],
        "sensitive": False,
    },
    "explorer": {
        "label": "File Explorer",
        "paths": [],
        "fallback_cmd": ["explorer.exe"],
        "process_names": [],
        "sensitive": False,
    },
    "paint": {
        "label": "Paint",
        "paths": [],
        "fallback_cmd": ["mspaint.exe"],
        "process_names": ["mspaint.exe"],
        "sensitive": False,
    },
    "spotify": {
        "label": "Spotify",
        "paths": [os.path.expandvars(r"%APPDATA%\Spotify\Spotify.exe")],
        "fallback_cmd": ["cmd.exe", "/c", "start", "spotify:"],
        "process_names": ["Spotify.exe"],
        "sensitive": False,
    },
    "settings": {
        "label": "Windows Settings",
        "paths": [],
        "fallback_cmd": ["cmd.exe", "/c", "start", "ms-settings:"],
        "process_names": ["SystemSettings.exe"],
        "sensitive": False,
    },
    "terminal": {
        "label": "Command Prompt",
        "paths": [],
        "fallback_cmd": ["cmd.exe", "/c", "start", "cmd.exe"],
        "process_names": ["cmd.exe"],
        "sensitive": True,
    },
}

KNOWN_FOLDERS: Dict[str, Path] = {
    "downloads": Path.home() / "Downloads",
    "desktop": Path.home() / "Desktop",
    "documents": Path.home() / "Documents",
    "pictures": Path.home() / "Pictures",
    "music": Path.home() / "Music",
    "videos": Path.home() / "Videos",
    "home": Path.home(),
}

SENSITIVE_ACTIONS = {"lock_pc", "close_active_window"}

ALLOWED_HOTKEYS = {
    "copy": ["ctrl", "c"],
    "paste": ["ctrl", "v"],
    "cut": ["ctrl", "x"],
    "select_all": ["ctrl", "a"],
    "undo": ["ctrl", "z"],
    "save": ["ctrl", "s"],
    "new_tab": ["ctrl", "t"],
    "close_tab": ["ctrl", "w"],
    "next_tab": ["ctrl", "tab"],
    "prev_tab": ["ctrl", "shift", "tab"],
    "switch_window": ["alt", "tab"],
    "go_back": ["alt", "left"],
    "go_forward": ["alt", "right"],
    "minimize_all": ["win", "d"],
    "enter": ["enter"],
    "escape": ["esc"],
}


def _pyautogui():
    import pyautogui

    pyautogui.FAILSAFE = True
    pyautogui.PAUSE = 0.08
    return pyautogui


def _with_pycaw_volume(fn):
    """Run a volume operation using pycaw with proper COM initialization."""
    import comtypes
    from ctypes import POINTER, cast
    from comtypes import CLSCTX_ALL
    from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume

    comtypes.CoInitialize()
    try:
        devices = AudioUtilities.GetSpeakers()
        interface = devices.Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None)
        volume = cast(interface, POINTER(IAudioEndpointVolume))
        return fn(volume)
    finally:
        comtypes.CoUninitialize()


def open_app(app: str, confirmed: bool = False) -> Dict[str, Any]:
    key = app.lower().strip()
    if key not in PC_APPS:
        return {"success": False, "requires_confirmation": False, "message": f"App '{app}' is not in the safe allowlist."}

    cfg = PC_APPS[key]
    if cfg.get("sensitive") and not confirmed:
        return {
            "success": False,
            "requires_confirmation": True,
            "action": "open_app",
            "params": {"app": key},
            "message": f"Confirm opening {cfg['label']}?",
        }

    for p in cfg["paths"]:
        if p and Path(p).exists():
            subprocess.Popen([p], shell=False)
            return {"success": True, "requires_confirmation": False, "message": f"Opened {cfg['label']}."}

    try:
        subprocess.Popen(cfg["fallback_cmd"], shell=False)
        return {"success": True, "requires_confirmation": False, "message": f"Opened {cfg['label']}."}
    except Exception as exc:
        return {"success": False, "requires_confirmation": False, "message": f"Could not open {cfg['label']}: {exc}"}


def close_app(app: str) -> Dict[str, Any]:
    key = app.lower().strip()
    if key not in PC_APPS:
        return {"success": False, "requires_confirmation": False, "message": f"App '{app}' is not in the allowlist."}

    proc_names = [p.lower() for p in PC_APPS[key]["process_names"]]
    if not proc_names:
        return {"success": False, "requires_confirmation": False, "message": f"Closing {PC_APPS[key]['label']} directly is not supported."}

    closed = 0
    for proc in psutil.process_iter(["name"]):
        try:
            if (proc.info["name"] or "").lower() in proc_names:
                proc.terminate()
                closed += 1
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue

    if closed == 0:
        return {"success": False, "requires_confirmation": False, "message": f"{PC_APPS[key]['label']} is not currently running."}
    return {"success": True, "requires_confirmation": False, "message": f"Closed {PC_APPS[key]['label']} ({closed} process(es))."}


def close_active_window(confirmed: bool = False) -> Dict[str, Any]:
    if not confirmed:
        return {
            "success": False,
            "requires_confirmation": True,
            "action": "close_active_window",
            "params": {},
            "message": "Confirm closing the currently active window (Alt+F4)?",
        }
    try:
        pag = _pyautogui()
        pag.hotkey("alt", "f4")
        return {"success": True, "requires_confirmation": False, "message": "Closed the active window."}
    except Exception as exc:
        return {"success": False, "requires_confirmation": False, "message": f"Failed to close active window: {exc}"}


def open_folder(location: str) -> Dict[str, Any]:
    key = location.lower().strip()
    if key == "settings":
        return open_app("settings", confirmed=True)

    target_path = KNOWN_FOLDERS.get(key) or Path(location).expanduser().resolve()
    if not target_path.exists() or not target_path.is_dir():
        return {"success": False, "requires_confirmation": False, "message": f"Folder not found: {target_path}"}

    blocked_parts = {".ssh", ".aws", ".gnupg", "system32", "windows"}
    if any(part.lower() in blocked_parts for part in target_path.parts):
        return {"success": False, "requires_confirmation": False, "message": "Access to sensitive system folders is blocked."}

    try:
        if IS_WINDOWS:
            os.startfile(str(target_path))  # type: ignore[attr-defined]
        else:
            subprocess.Popen(["xdg-open", str(target_path)], shell=False)
        return {"success": True, "requires_confirmation": False, "message": f"Opened {target_path.name} folder."}
    except Exception as exc:
        return {"success": False, "requires_confirmation": False, "message": f"Could not open folder: {exc}"}


def create_folder(location: str, name: str) -> Dict[str, Any]:
    clean_name = re.sub(r'[<>:"/\\|?*]', "", name).strip()
    if not clean_name or clean_name in (".", ".."):
        return {"success": False, "requires_confirmation": False, "message": "Invalid folder name."}

    base_dir = KNOWN_FOLDERS.get(location.lower().strip(), KNOWN_FOLDERS["desktop"])
    new_dir = (base_dir / clean_name).resolve()
    if new_dir.parent != base_dir.resolve():
        return {"success": False, "requires_confirmation": False, "message": "Invalid folder path."}

    try:
        new_dir.mkdir(parents=True, exist_ok=True)
        return {"success": True, "requires_confirmation": False, "message": f"Created folder '{clean_name}' in {base_dir.name}.", "path": str(new_dir)}
    except Exception as exc:
        return {"success": False, "requires_confirmation": False, "message": f"Could not create folder: {exc}"}


def search_web(engine: str, query: str) -> Dict[str, Any]:
    q = query.strip()
    if not q:
        return {"success": False, "requires_confirmation": False, "message": "Please provide a search query."}
    eng = engine.lower().strip()
    url = (
        f"https://www.youtube.com/results?search_query={quote_plus(q)}"
        if eng == "youtube"
        else f"https://www.google.com/search?q={quote_plus(q)}"
    )
    webbrowser.open(url)
    return {"success": True, "requires_confirmation": False, "message": f"Opened {eng.capitalize()} search for '{q}'.", "url": url}


def open_url(url: str) -> Dict[str, Any]:
    if not url.startswith(("https://", "http://")):
        return {"success": False, "requires_confirmation": False, "message": "Only http/https URLs are allowed."}
    webbrowser.open(url)
    return {"success": True, "requires_confirmation": False, "message": f"Opened {url}."}


def type_text(text: str) -> Dict[str, Any]:
    if not text:
        return {"success": False, "requires_confirmation": False, "message": "No text provided to type."}
    try:
        pag = _pyautogui()
        pag.write(text, interval=0.02)
        return {"success": True, "requires_confirmation": False, "message": f"Typed text ({len(text)} chars)."}
    except Exception as exc:
        return {"success": False, "requires_confirmation": False, "message": f"Typing failed: {exc}"}


def press_hotkey(shortcut_name: str) -> Dict[str, Any]:
    key = shortcut_name.lower().strip()
    if key not in ALLOWED_HOTKEYS:
        return {"success": False, "requires_confirmation": False, "message": f"Shortcut '{shortcut_name}' is not allowed."}
    try:
        pag = _pyautogui()
        pag.hotkey(*ALLOWED_HOTKEYS[key])
        return {"success": True, "requires_confirmation": False, "message": f"Executed shortcut: {key}."}
    except Exception as exc:
        return {"success": False, "requires_confirmation": False, "message": f"Shortcut failed: {exc}"}


def scroll_screen(direction: str = "down", clicks: int = 5) -> Dict[str, Any]:
    try:
        pag = _pyautogui()
        amount = abs(clicks) * 100
        pag.scroll(-amount if direction.lower() == "down" else amount)
        return {"success": True, "requires_confirmation": False, "message": f"Scrolled {direction}."}
    except Exception as exc:
        return {"success": False, "requires_confirmation": False, "message": f"Scroll failed: {exc}"}


def manage_window(operation: str) -> Dict[str, Any]:
    op = operation.lower().strip()
    if op == "minimize_all":
        return press_hotkey("minimize_all")
    try:
        import pygetwindow as gw

        win = gw.getActiveWindow()
        if not win:
            return {"success": False, "requires_confirmation": False, "message": "No active window found."}
        if op == "minimize":
            win.minimize()
            return {"success": True, "requires_confirmation": False, "message": f"Minimized '{win.title}'."}
        if op == "maximize":
            win.maximize()
            return {"success": True, "requires_confirmation": False, "message": f"Maximized '{win.title}'."}
        if op == "restore":
            win.restore()
            return {"success": True, "requires_confirmation": False, "message": f"Restored '{win.title}'."}
        return {"success": False, "requires_confirmation": False, "message": f"Unsupported window operation: {op}"}
    except Exception as exc:
        return {"success": False, "requires_confirmation": False, "message": f"Window operation failed: {exc}"}


def control_volume(mode: str, level: Optional[int] = None) -> Dict[str, Any]:
    if not IS_WINDOWS:
        return {"success": False, "requires_confirmation": False, "message": "Volume control is only supported on Windows."}
    try:
        def _op(vol):
            if mode == "set" and level is not None:
                clamped = max(0, min(100, int(level)))
                vol.SetMasterVolumeLevelScalar(clamped / 100.0, None)
                return f"Volume set to {clamped}%."
            if mode == "up":
                cur = vol.GetMasterVolumeLevelScalar()
                nxt = min(1.0, cur + 0.12)
                vol.SetMasterVolumeLevelScalar(nxt, None)
                return f"Volume increased to {round(nxt * 100)}%."
            if mode == "down":
                cur = vol.GetMasterVolumeLevelScalar()
                nxt = max(0.0, cur - 0.12)
                vol.SetMasterVolumeLevelScalar(nxt, None)
                return f"Volume decreased to {round(nxt * 100)}%."
            if mode == "mute":
                vol.SetMute(1, None)
                return "System audio muted."
            if mode == "unmute":
                vol.SetMute(0, None)
                return "System audio unmuted."
            return "Unknown volume mode."

        msg = _with_pycaw_volume(_op)
        return {"success": True, "requires_confirmation": False, "message": msg}
    except Exception as exc:
        return {"success": False, "requires_confirmation": False, "message": f"Volume control failed: {exc}"}


def control_brightness(mode: str, level: Optional[int] = None) -> Dict[str, Any]:
    try:
        import screen_brightness_control as sbc

        current = sbc.get_brightness()
        cur_val = current[0] if isinstance(current, list) and current else int(current)
        if mode == "set" and level is not None:
            target = max(0, min(100, int(level)))
        elif mode == "up":
            target = min(100, cur_val + 15)
        elif mode == "down":
            target = max(0, cur_val - 15)
        else:
            return {"success": False, "requires_confirmation": False, "message": "Invalid brightness mode."}
        sbc.set_brightness(target)
        return {"success": True, "requires_confirmation": False, "message": f"Brightness set to {target}%."}
    except Exception as exc:
        return {"success": False, "requires_confirmation": False, "message": f"Brightness control is not supported on this display: {exc}"}


def take_screenshot() -> Dict[str, Any]:
    out_dir = Path.home() / "Pictures" / "JARVIS_Screenshots"
    out_dir.mkdir(parents=True, exist_ok=True)
    filename = f"jarvis_{datetime.now().strftime('%Y%m%d_%H%M%S')}.png"
    out_path = out_dir / filename

    try:
        pag = _pyautogui()
        img = pag.screenshot()
        img.save(str(out_path))
        return {"success": True, "requires_confirmation": False, "message": f"Screenshot saved to {out_path}.", "path": str(out_path)}
    except Exception:
        if IS_WINDOWS:
            try:
                ps_script = (
                    "Add-Type -AssemblyName System.Windows.Forms,System.Drawing;"
                    "$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds;"
                    "$bmp=New-Object System.Drawing.Bitmap($b.Width,$b.Height);"
                    "$g=[System.Drawing.Graphics]::FromImage($bmp);"
                    "$g.CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size);"
                    f"$bmp.Save('{str(out_path)}',[System.Drawing.Imaging.ImageFormat]::Png);"
                    "$g.Dispose();$bmp.Dispose()"
                )
                subprocess.run(["powershell", "-NoProfile", "-Command", ps_script], check=True, shell=False, timeout=8)
                if out_path.exists():
                    return {"success": True, "requires_confirmation": False, "message": f"Screenshot saved to {out_path}.", "path": str(out_path)}
            except Exception as ps_exc:
                return {"success": False, "requires_confirmation": False, "message": f"Screenshot failed: {ps_exc}"}
        return {"success": False, "requires_confirmation": False, "message": "Screenshot failed: Pillow is not installed."}


def lock_pc(confirmed: bool = False) -> Dict[str, Any]:
    if not confirmed:
        return {
            "success": False,
            "requires_confirmation": True,
            "action": "lock_pc",
            "params": {},
            "message": "Confirm locking your Windows PC?",
        }
    if not IS_WINDOWS:
        return {"success": False, "requires_confirmation": False, "message": "Lock PC is only supported on Windows."}
    try:
        ok = ctypes.windll.user32.LockWorkStation()
        if ok:
            return {"success": True, "requires_confirmation": False, "message": "PC locked."}
        return {"success": False, "requires_confirmation": False, "message": "LockWorkStation returned false."}
    except Exception as exc:
        return {"success": False, "requires_confirmation": False, "message": f"Could not lock PC: {exc}"}


def list_running_apps() -> Dict[str, Any]:
    known_map = {
        proc_name.lower(): cfg["label"]
        for cfg in PC_APPS.values()
        for proc_name in cfg["process_names"]
    }
    found: List[str] = []
    seen = set()
    for proc in psutil.process_iter(["name"]):
        try:
            pname = (proc.info["name"] or "").lower()
            label = known_map.get(pname)
            if label and label not in seen:
                seen.add(label)
                found.append(label)
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    return {"success": True, "requires_confirmation": False, "apps": found, "message": ", ".join(found) if found else "No major tracked apps running."}


def execute_pc_action(action: str, params: Optional[Dict[str, Any]] = None, confirmed: bool = False) -> Dict[str, Any]:
    """Unified, strictly allowlisted Windows PC action dispatcher."""
    p = params or {}
    if action == "open_app":
        return open_app(str(p.get("app", "")), confirmed=confirmed)
    if action == "close_app":
        return close_app(str(p.get("app", "")))
    if action == "close_active_window":
        return close_active_window(confirmed=confirmed)
    if action == "open_folder":
        return open_folder(str(p.get("location", "")))
    if action == "create_folder":
        return create_folder(str(p.get("location", "desktop")), str(p.get("name", "")))
    if action == "search_web":
        return search_web(str(p.get("engine", "google")), str(p.get("query", "")))
    if action == "open_url":
        return open_url(str(p.get("url", "")))
    if action == "type_text":
        return type_text(str(p.get("text", "")))
    if action == "press_hotkey":
        return press_hotkey(str(p.get("shortcut", "")))
    if action == "scroll":
        return scroll_screen(str(p.get("direction", "down")), int(p.get("clicks", 5)))
    if action == "manage_window":
        return manage_window(str(p.get("operation", "minimize")))
    if action == "volume":
        return control_volume(str(p.get("mode", "up")), p.get("level"))
    if action == "brightness":
        return control_brightness(str(p.get("mode", "up")), p.get("level"))
    if action == "screenshot":
        return take_screenshot()
    if action == "lock_pc":
        return lock_pc(confirmed=confirmed)
    if action == "list_running_apps":
        return list_running_apps()
    return {"success": False, "requires_confirmation": False, "message": f"Action '{action}' is not in the safe PC allowlist."}
