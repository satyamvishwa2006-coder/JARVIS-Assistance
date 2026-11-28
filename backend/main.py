"""JARVIS AI — FastAPI Backend Entrypoint."""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from database.db import add_activity_log, init_db
from routes import chat, command, memory, notes, settings, system, tasks, weather


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    add_activity_log("System Boot", "JARVIS backend initialized")
    yield


app = FastAPI(
    title="JARVIS AI — Personal Voice Intelligence Assistant",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(system.router)
app.include_router(chat.router)
app.include_router(command.router)
app.include_router(tasks.router)
app.include_router(notes.router)
app.include_router(memory.router)
app.include_router(settings.router)
app.include_router(weather.router)


@app.get("/")
def root():
    return {"message": "JARVIS AI Backend is online. Visit /docs for API documentation."}

