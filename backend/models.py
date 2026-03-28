"""Pydantic models for SpeechFlow API."""

from pydantic import BaseModel, Field
from typing import Optional


class TranscriptionSegment(BaseModel):
    """A single transcription segment with timestamps."""
    id: int
    start: float
    end: float
    text: str
    words: Optional[list[dict]] = None


class TranscriptionResult(BaseModel):
    """Complete transcription result."""
    text: str
    segments: list[TranscriptionSegment] = []
    language: str = "unknown"
    language_probability: float = 0.0
    duration: float = 0.0
    processing_time: float = 0.0
    word_count: int = 0
    char_count: int = 0


class TranscriptionRequest(BaseModel):
    """Request parameters for transcription."""
    language: Optional[str] = Field(None, description="Language code (e.g., 'en', 'tr'). None for auto-detect.")
    task: str = Field("transcribe", description="Task: 'transcribe' or 'translate'")
    timestamps: str = Field("sentences", description="Timestamp level: 'none', 'sentences', 'words'")


class HealthResponse(BaseModel):
    """Health check response."""
    status: str
    model_loaded: bool
    device: str
    model_name: str


class LanguageInfo(BaseModel):
    """Language information."""
    code: str
    name: str
    flag: str


class ErrorResponse(BaseModel):
    """Error response."""
    error: str
    detail: Optional[str] = None
