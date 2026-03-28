"""SpeechFlow — FastAPI backend for Whisper Large V3 Turbo transcription."""

import os
import uuid
import time
import json
import asyncio
import logging
from pathlib import Path
from contextlib import asynccontextmanager

from fastapi import FastAPI, UploadFile, File, Form, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import aiofiles

from transcriber import transcriber
from models import (
    TranscriptionResult,
    HealthResponse,
    LanguageInfo,
    ErrorResponse,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

UPLOAD_DIR = Path(__file__).parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

ALLOWED_EXTENSIONS = {".mp3", ".wav", ".m4a", ".ogg", ".flac", ".webm"}
MAX_FILE_SIZE = 500 * 1024 * 1024  # 500MB


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load model on startup, cleanup on shutdown."""
    logger.info("Starting SpeechFlow backend...")
    transcriber.load_model()
    # Start cleanup task
    cleanup_task = asyncio.create_task(periodic_cleanup())
    yield
    cleanup_task.cancel()
    logger.info("Shutting down SpeechFlow backend...")


app = FastAPI(
    title="SpeechFlow API",
    description="Speech-to-Text API powered by Whisper Large V3 Turbo",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


async def periodic_cleanup():
    """Delete uploaded files older than 1 hour."""
    while True:
        await asyncio.sleep(300)  # Check every 5 minutes
        try:
            now = time.time()
            for f in UPLOAD_DIR.iterdir():
                if f.is_file() and (now - f.stat().st_mtime) > 3600:
                    f.unlink()
                    logger.info(f"Cleaned up old file: {f.name}")
        except Exception as e:
            logger.error(f"Cleanup error: {e}")


def validate_file(filename: str, size: int) -> None:
    """Validate uploaded file extension and size."""
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported format '{ext}'. Allowed: {', '.join(ALLOWED_EXTENSIONS)}",
        )
    if size > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=400,
            detail=f"File too large. Maximum size is {MAX_FILE_SIZE // (1024*1024)}MB.",
        )


@app.get("/api/health", response_model=HealthResponse)
async def health_check():
    """Check API and model health."""
    return HealthResponse(
        status="ok" if transcriber.model_loaded else "loading",
        model_loaded=transcriber.model_loaded,
        device=str(transcriber.device or "unknown"),
        model_name=transcriber.MODEL_ID,
    )


@app.get("/api/languages", response_model=list[LanguageInfo])
async def get_languages():
    """Get list of supported languages."""
    return transcriber.get_languages()


@app.post("/api/transcribe")
async def transcribe_audio(
    file: UploadFile = File(...),
    language: str = Form(None),
    task: str = Form("transcribe"),
    timestamps: str = Form("sentences"),
):
    """Upload and transcribe an audio file."""
    if not transcriber.model_loaded:
        raise HTTPException(status_code=503, detail="Model is still loading. Please wait.")

    # Read file to check size
    content = await file.read()
    validate_file(file.filename, len(content))

    # Save to temp file
    file_ext = Path(file.filename).suffix.lower()
    temp_filename = f"{uuid.uuid4()}{file_ext}"
    temp_path = UPLOAD_DIR / temp_filename

    try:
        async with aiofiles.open(temp_path, "wb") as f:
            await f.write(content)

        # Resolve language
        lang = None if (not language or language == "auto") else language

        # Transcribe in thread pool to avoid blocking
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            None,
            lambda: transcriber.transcribe(
                str(temp_path),
                language=lang,
                task=task,
                timestamps=timestamps,
            ),
        )

        return JSONResponse(content=result)

    except Exception as e:
        logger.error(f"Transcription error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        # Clean up temp file
        if temp_path.exists():
            temp_path.unlink()


@app.websocket("/api/transcribe/live")
async def transcribe_live(websocket: WebSocket):
    """WebSocket endpoint for live transcription with progress updates."""
    await websocket.accept()

    try:
        # Receive configuration
        config_data = await websocket.receive_text()
        config = json.loads(config_data)

        language = config.get("language")
        task = config.get("task", "transcribe")
        timestamps = config.get("timestamps", "sentences")

        # Receive audio data
        audio_data = await websocket.receive_bytes()

        # Save temp file
        temp_filename = f"{uuid.uuid4()}.webm"
        temp_path = UPLOAD_DIR / temp_filename

        async with aiofiles.open(temp_path, "wb") as f:
            await f.write(audio_data)

        # Progress callback via WebSocket
        async def send_progress(data):
            try:
                await websocket.send_json(data)
            except Exception:
                pass

        def sync_progress(data):
            asyncio.run_coroutine_threadsafe(send_progress(data), asyncio.get_event_loop())

        # Resolve language
        lang = None if (not language or language == "auto") else language

        # Transcribe
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            None,
            lambda: transcriber.transcribe(
                str(temp_path),
                language=lang,
                task=task,
                timestamps=timestamps,
                progress_callback=sync_progress,
            ),
        )

        await websocket.send_json({"status": "completed", "result": result})

        # Cleanup
        if temp_path.exists():
            temp_path.unlink()

    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        try:
            await websocket.send_json({"status": "error", "message": str(e)})
        except Exception:
            pass


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)
