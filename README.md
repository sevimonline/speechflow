# SpeechFlow

Speech-to-Text web application powered by **Whisper Large V3 Turbo** (`openai/whisper-large-v3-turbo`).

99 languages | Real-time transcription | Timestamp support | Multiple export formats

---

## Features

- **File Upload** — Drag & drop or browse. Supports MP3, WAV, M4A, OGG, FLAC, WEBM (up to 500MB)
- **Live Recording** — Record from your microphone with real-time VU meter visualization
- **Auto Language Detection** — Or manually select from 99 supported languages
- **Timestamps** — Sentence-level and word-level timestamps
- **Translate** — Translate any language to English
- **Audio Player** — Built-in waveform player with speed control
- **Export** — Copy to clipboard, download as TXT, SRT, VTT, or JSON

## Requirements

- Python 3.10+
- ~6GB RAM (CPU mode) or NVIDIA GPU with 4GB+ VRAM
- ~1.5GB disk space for the model (auto-downloaded on first run)

## Setup

### 1. Backend

```bash
cd backend
pip install -r requirements.txt
```

**For GPU acceleration (recommended):**

Install PyTorch with CUDA support from [pytorch.org](https://pytorch.org/get-started/locally/):

```bash
pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu121
```

### 2. Start the server

```bash
cd backend
uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```

On first startup, the Whisper model (~1.5GB) will be automatically downloaded from Hugging Face.

The server will detect GPU/CPU automatically and log which device is being used.

### 3. Frontend

Open `frontend/index.html` directly in your browser, or serve it with any HTTP server:

```bash
cd frontend
python -m http.server 3000
```

Then visit `http://localhost:3000`.

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/transcribe` | Upload audio file for transcription |
| `WS` | `/api/transcribe/live` | WebSocket for live transcription |
| `GET` | `/api/languages` | List supported languages |
| `GET` | `/api/health` | Health check |

## Project Structure

```
speechflow/
├── backend/
│   ├── app.py              # FastAPI server
│   ├── transcriber.py      # Whisper model engine
│   ├── models.py           # Pydantic schemas
│   ├── requirements.txt    # Python dependencies
│   └── uploads/            # Temp audio files (auto-cleaned)
├── frontend/
│   ├── index.html          # Main HTML
│   ├── css/style.css       # Cinematic Audio Studio theme
│   └── js/
│       ├── app.js          # Main app logic
│       ├── recorder.js     # Mic recording module
│       ├── uploader.js     # File upload & audio player
│       └── ui.js           # UI, toasts, animations
└── README.md
```

## Tech Stack

- **Backend:** FastAPI, Transformers, PyTorch, Whisper Large V3 Turbo
- **Frontend:** Vanilla JS (ES6+), CSS custom properties, HTML5 Canvas, Web Audio API
- **Fonts:** Outfit, DM Sans, JetBrains Mono
- **Icons:** Lucide
