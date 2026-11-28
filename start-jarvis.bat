@echo off
title J.A.R.V.I.S. AI Launcher
echo ============================================
echo   Starting J.A.R.V.I.S. AI Assistant...
echo ============================================

cd /d "%~dp0"

if exist "backend\.venv\Scripts\python.exe" (
    set PY_EXE=backend\.venv\Scripts\python.exe
) else (
    set PY_EXE=python
)

start "JARVIS Backend (FastAPI)" cmd /k "cd backend && ..\%PY_EXE% -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload"
timeout /t 2 /nobreak >nul
start "JARVIS Frontend (Vite)" cmd /k "cd frontend && npm run dev"

echo.
echo Backend running at: http://127.0.0.1:8000
echo Frontend running at: http://localhost:5173
echo Close the two terminal windows to stop JARVIS.
pause

