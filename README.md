# J.A.R.V.I.S. AI — Personal Voice Intelligence Assistant

A complete, functional, college-level AI mini-project inspired by Iron Man's JARVIS, built with **React + TypeScript + Tailwind CSS + Framer Motion** on the frontend and **Python + FastAPI + SQLite + Google GenAI SDK** on the backend.

---

## Features

- **Futuristic HUD Dashboard**: Animated central AI core (`IDLE`, `LISTENING`, `THINKING`, `SPEAKING`, `OFFLINE`), particle field, audio visualizer bars, glassmorphism panels, and live status indicators.
- **Real Voice Interaction**: Push-to-talk Speech-to-Text (`Web Speech API`), Text-to-Speech (`speechSynthesis`) with voice selection, adjustable speed, stop-speaking control, and graceful text fallback on unsupported browsers.
- **Gemini AI Brain (`google-genai`)**: Context-aware conversations using `gemini-4-hydrogen` (configurable) with a **Demo Mode** fallback when no API key is configured.
- **Modular Command Engine**:
  - Time, date, greetings, jokes, motivational quotes, help menu
  - Web commands (open YouTube, Google, GitHub, Gmail, ChatGPT, Spotify; search Google/YouTube)
  - Productivity (countdown timers, stopwatch, reminders, SQLite-backed tasks & notes)
  - **Student Mode** (viva questions, Hinglish explanations, short notes, study plans, code help)
  - User-approved **Memory** system (view, add, delete, clear)
- **Safe Desktop Control**: Strictly allowlisted desktop actions (Calculator, Notepad, VS Code, Terminal, File Explorer, user-specified folders) with explicit confirmation dialogs for sensitive actions—never executes arbitrary shell commands.
- **Live Weather & System Monitor**: Real-time weather via Open-Meteo API and real CPU/RAM/Battery/Network telemetry via `psutil`.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide Icons, Web Speech API |
| Backend | Python 3.10+, FastAPI, Uvicorn, Pydantic, `psutil`, `httpx`, `python-dotenv` |
| AI | Google GenAI SDK (`google-genai >= 3.5.0`), `gemini-4-hydrogen` |
| Database | SQLite (`backend/database/jarvis.db`) |
| Weather | Open-Meteo Geocoding & Forecast API |

---

## Setup Instructions

### 1. Configure Gemini API Key (Optional for Demo Mode)
1. Get a free API key from [Google AI Studio](https://aistudio.google.com/).
2. Copy `.env.example` to `.env` in the project root:
   ```bash
   copy .env.example .env
   ```
3. Set your key in `.env`:
   ```env
   GEMINI_API_KEY=your_actual_api_key
   GEMINI_MODEL=gemini-4-hydrogen
   ```
> If `GEMINI_API_KEY` is omitted, JARVIS automatically runs in **Demo Mode** so you can still test all local commands, voice, tasks, notes, weather, and system monitoring.

### 2. Backend Setup
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Open **http://localhost:5173** in Google Chrome or Microsoft Edge for full Web Speech API support.

### One-Click Windows Launch
Double-click `start-jarvis.bat` after installing dependencies.

---

## Production Deployment

### Backend (Render / Railway / Fly.io / VPS)
1. Set environment variables on your host:
   - `GEMINI_API_KEY` (required for live Gemini AI)
   - `GEMINI_MODEL=gemini-3.5-flash-lite`
   - `NVIDIA_API_KEY` (optional secondary fallback)
   - `NVIDIA_MODEL=nvidia/nemotron-3.5-bolt-e4b`
   - `CORS_ORIGINS=https://your-frontend-domain.com`
2. Start the production server from `backend/`:
   ```bash
   uvicorn main:app --host 0.0.0.0 --port $PORT
   ```

### Frontend (Vercel / Netlify / Cloudflare Pages)
1. Set `VITE_API_BASE_URL=https://your-backend-domain.com/api` in your frontend build environment.
2. Build command: `npm run build` (outputs static files to `frontend/dist/`).

---

## Troubleshooting & Known Limitations
- **Microphone not working**: Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) works best in Chrome and Edge on `localhost` or HTTPS. Firefox and some mobile browsers do not support it—use the text input fallback.
- **Battery shows "Unavailable on this device"**: Desktop PCs without a battery report `None` from `psutil`, so JARVIS displays it honestly instead of faking a percentage.
- **Wake word ("Hey Jarvis")**: Push-to-talk is the default for reliability and privacy without external native wake-word binaries.

