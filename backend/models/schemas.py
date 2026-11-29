"""Pydantic schemas for JARVIS AI API."""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=6000)
    student_mode: bool = False
    conversation_mode: str = Field(default="normal", pattern="^(normal|study|deep_think|quick|companion)$")
    session_id: Optional[str] = "default"
    model: Optional[str] = None


class ChatResponse(BaseModel):
    reply: str
    ai_source: str  # "gemini" | "nvidia" | "demo" | "command"
    model: str
    student_mode: bool
    conversation_mode: str = "normal"
    detected_language: str = "english"
    interaction_id: Optional[str] = None
    action: Optional[Dict[str, Any]] = None


class CommandRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    student_mode: bool = False
    session_id: Optional[str] = "default"


class CommandResponse(BaseModel):
    handled: bool
    intent: str
    reply: str
    action: Optional[Dict[str, Any]] = None
    ai_source: str = "command"


class TaskCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=300)
    priority: str = Field(default="normal", pattern="^(low|normal|high)$")


class TaskUpdate(BaseModel):
    completed: Optional[bool] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=300)


class NoteCreate(BaseModel):
    title: str = Field(default="Quick Note", max_length=200)
    content: str = Field(..., min_length=1, max_length=10000)


class MemoryCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=1000)
    category: str = Field(default="general", max_length=60)


class SettingsUpdate(BaseModel):
    voice_enabled: Optional[bool] = None
    voice_rate: Optional[float] = Field(default=None, ge=0.5, le=2.0)
    voice_volume: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    voice_name: Optional[str] = None
    muted: Optional[bool] = None
    auto_listen: Optional[bool] = None
    wake_word_enabled: Optional[bool] = None
    startup_greeting: Optional[bool] = None
    shutdown_greeting: Optional[bool] = None
    preferred_name: Optional[str] = Field(default=None, max_length=80)
    save_chat_history: Optional[bool] = None
    student_mode: Optional[bool] = None
    conversation_mode: Optional[str] = Field(default=None, pattern="^(normal|study|deep_think|quick|companion)$")
    humour_level: Optional[int] = Field(default=None, ge=0, le=100)
    emotional_expression: Optional[int] = Field(default=None, ge=0, le=100)
    preferred_language: Optional[str] = Field(default=None, pattern="^(auto_detect|english|hindi|hinglish)$")
    laughter_enabled: Optional[bool] = None
    auto_language_detect: Optional[bool] = None
    ai_model: Optional[str] = None
    theme: Optional[str] = None
    default_city: Optional[str] = None


class DesktopActionRequest(BaseModel):
    action_type: str = Field(..., pattern="^(open_app|open_folder)$")
    target: str = Field(..., min_length=1, max_length=500)
    confirmed: bool = False


class PCActionRequest(BaseModel):
    action: str = Field(..., min_length=1, max_length=60)
    params: Dict[str, Any] = Field(default_factory=dict)
    confirmed: bool = False

