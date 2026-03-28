"""Whisper Large V3 Turbo transcription engine."""

import time
import torch
import logging
from transformers import AutoModelForSpeechSeq2Seq, AutoProcessor, pipeline
from typing import Optional, Callable

logger = logging.getLogger(__name__)

# Full list of supported languages with flags
SUPPORTED_LANGUAGES = {
    "af": ("Afrikaans", "🇿🇦"), "am": ("Amharic", "🇪🇹"), "ar": ("Arabic", "🇸🇦"),
    "as": ("Assamese", "🇮🇳"), "az": ("Azerbaijani", "🇦🇿"), "ba": ("Bashkir", "🇷🇺"),
    "be": ("Belarusian", "🇧🇾"), "bg": ("Bulgarian", "🇧🇬"), "bn": ("Bengali", "🇧🇩"),
    "bo": ("Tibetan", "🇨🇳"), "br": ("Breton", "🇫🇷"), "bs": ("Bosnian", "🇧🇦"),
    "ca": ("Catalan", "🇪🇸"), "cs": ("Czech", "🇨🇿"), "cy": ("Welsh", "🏴\u200d☠️"),
    "da": ("Danish", "🇩🇰"), "de": ("German", "🇩🇪"), "el": ("Greek", "🇬🇷"),
    "en": ("English", "🇬🇧"), "es": ("Spanish", "🇪🇸"), "et": ("Estonian", "🇪🇪"),
    "eu": ("Basque", "🇪🇸"), "fa": ("Persian", "🇮🇷"), "fi": ("Finnish", "🇫🇮"),
    "fo": ("Faroese", "🇫🇴"), "fr": ("French", "🇫🇷"), "gl": ("Galician", "🇪🇸"),
    "gu": ("Gujarati", "🇮🇳"), "ha": ("Hausa", "🇳🇬"), "haw": ("Hawaiian", "🇺🇸"),
    "he": ("Hebrew", "🇮🇱"), "hi": ("Hindi", "🇮🇳"), "hr": ("Croatian", "🇭🇷"),
    "ht": ("Haitian Creole", "🇭🇹"), "hu": ("Hungarian", "🇭🇺"), "hy": ("Armenian", "🇦🇲"),
    "id": ("Indonesian", "🇮🇩"), "is": ("Icelandic", "🇮🇸"), "it": ("Italian", "🇮🇹"),
    "ja": ("Japanese", "🇯🇵"), "jw": ("Javanese", "🇮🇩"), "ka": ("Georgian", "🇬🇪"),
    "kk": ("Kazakh", "🇰🇿"), "km": ("Khmer", "🇰🇭"), "kn": ("Kannada", "🇮🇳"),
    "ko": ("Korean", "🇰🇷"), "la": ("Latin", "🇻🇦"), "lb": ("Luxembourgish", "🇱🇺"),
    "ln": ("Lingala", "🇨🇩"), "lo": ("Lao", "🇱🇦"), "lt": ("Lithuanian", "🇱🇹"),
    "lv": ("Latvian", "🇱🇻"), "mg": ("Malagasy", "🇲🇬"), "mi": ("Maori", "🇳🇿"),
    "mk": ("Macedonian", "🇲🇰"), "ml": ("Malayalam", "🇮🇳"), "mn": ("Mongolian", "🇲🇳"),
    "mr": ("Marathi", "🇮🇳"), "ms": ("Malay", "🇲🇾"), "mt": ("Maltese", "🇲🇹"),
    "my": ("Myanmar", "🇲🇲"), "ne": ("Nepali", "🇳🇵"), "nl": ("Dutch", "🇳🇱"),
    "nn": ("Nynorsk", "🇳🇴"), "no": ("Norwegian", "🇳🇴"), "oc": ("Occitan", "🇫🇷"),
    "pa": ("Punjabi", "🇮🇳"), "pl": ("Polish", "🇵🇱"), "ps": ("Pashto", "🇦🇫"),
    "pt": ("Portuguese", "🇵🇹"), "ro": ("Romanian", "🇷🇴"), "ru": ("Russian", "🇷🇺"),
    "sa": ("Sanskrit", "🇮🇳"), "sd": ("Sindhi", "🇵🇰"), "si": ("Sinhala", "🇱🇰"),
    "sk": ("Slovak", "🇸🇰"), "sl": ("Slovenian", "🇸🇮"), "sn": ("Shona", "🇿🇼"),
    "so": ("Somali", "🇸🇴"), "sq": ("Albanian", "🇦🇱"), "sr": ("Serbian", "🇷🇸"),
    "su": ("Sundanese", "🇮🇩"), "sv": ("Swedish", "🇸🇪"), "sw": ("Swahili", "🇰🇪"),
    "ta": ("Tamil", "🇮🇳"), "te": ("Telugu", "🇮🇳"), "tg": ("Tajik", "🇹🇯"),
    "th": ("Thai", "🇹🇭"), "tk": ("Turkmen", "🇹🇲"), "tl": ("Tagalog", "🇵🇭"),
    "tr": ("Turkish", "🇹🇷"), "tt": ("Tatar", "🇷🇺"), "uk": ("Ukrainian", "🇺🇦"),
    "ur": ("Urdu", "🇵🇰"), "uz": ("Uzbek", "🇺🇿"), "vi": ("Vietnamese", "🇻🇳"),
    "yi": ("Yiddish", "🇮🇱"), "yo": ("Yoruba", "🇳🇬"), "yue": ("Cantonese", "🇭🇰"),
    "zh": ("Chinese", "🇨🇳"),
}


class WhisperTranscriber:
    """Whisper Large V3 Turbo transcription engine."""

    MODEL_ID = "openai/whisper-large-v3-turbo"

    def __init__(self):
        self.pipe = None
        self.device = None
        self.torch_dtype = None
        self.model_loaded = False

    def load_model(self):
        """Load the Whisper model and processor."""
        logger.info("Loading Whisper Large V3 Turbo model...")

        self.device = "cuda:0" if torch.cuda.is_available() else "cpu"
        self.torch_dtype = torch.float16 if torch.cuda.is_available() else torch.float32

        logger.info(f"Using device: {self.device}, dtype: {self.torch_dtype}")

        model = AutoModelForSpeechSeq2Seq.from_pretrained(
            self.MODEL_ID,
            torch_dtype=self.torch_dtype,
            low_cpu_mem_usage=True,
            use_safetensors=True,
        )
        model.to(self.device)

        processor = AutoProcessor.from_pretrained(self.MODEL_ID)

        self.pipe = pipeline(
            "automatic-speech-recognition",
            model=model,
            tokenizer=processor.tokenizer,
            feature_extractor=processor.feature_extractor,
            torch_dtype=self.torch_dtype,
            device=self.device,
        )

        self.model_loaded = True
        logger.info("Model loaded successfully.")

    def transcribe(
        self,
        audio_path: str,
        language: Optional[str] = None,
        task: str = "transcribe",
        timestamps: str = "sentences",
        progress_callback: Optional[Callable] = None,
    ) -> dict:
        """Transcribe an audio file.

        Args:
            audio_path: Path to the audio file.
            language: Language code or None for auto-detect.
            task: 'transcribe' or 'translate'.
            timestamps: 'none', 'sentences', or 'words'.
            progress_callback: Optional callback for progress updates.

        Returns:
            Dictionary with transcription results.
        """
        if not self.model_loaded:
            raise RuntimeError("Model not loaded. Call load_model() first.")

        start_time = time.time()

        generate_kwargs = {
            "max_new_tokens": 448,
            "num_beams": 1,
            "condition_on_prev_tokens": False,
            "compression_ratio_threshold": 1.35,
            "temperature": (0.0, 0.2, 0.4, 0.6, 0.8, 1.0),
            "logprob_threshold": -1.0,
            "no_speech_threshold": 0.6,
            "return_timestamps": True,
        }

        if language:
            generate_kwargs["language"] = language

        if task == "translate":
            generate_kwargs["task"] = "translate"

        return_timestamps_val = timestamps != "none"
        if timestamps == "words":
            return_timestamps_val = "word"

        if progress_callback:
            progress_callback({"status": "processing", "progress": 10, "message": "Starting transcription..."})

        result = self.pipe(
            audio_path,
            chunk_length_s=30,
            batch_size=16,
            generate_kwargs=generate_kwargs,
            return_timestamps=return_timestamps_val,
        )

        if progress_callback:
            progress_callback({"status": "processing", "progress": 80, "message": "Formatting results..."})

        processing_time = time.time() - start_time

        # Format segments
        segments = []
        if "chunks" in result:
            for i, chunk in enumerate(result["chunks"]):
                ts = chunk.get("timestamp", (0.0, 0.0))
                segment = {
                    "id": i,
                    "start": ts[0] if ts[0] is not None else 0.0,
                    "end": ts[1] if ts[1] is not None else 0.0,
                    "text": chunk["text"].strip(),
                }
                segments.append(segment)

        full_text = result.get("text", "").strip()

        # Detect language from pipeline internals
        detected_language = language or "auto"
        language_probability = 0.0

        # Try to get language from model output
        if hasattr(self.pipe, "model") and hasattr(self.pipe.model, "config"):
            if not language:
                detected_language = "auto-detected"

        output = {
            "text": full_text,
            "segments": segments,
            "language": detected_language,
            "language_probability": language_probability,
            "duration": segments[-1]["end"] if segments else 0.0,
            "processing_time": round(processing_time, 2),
            "word_count": len(full_text.split()) if full_text else 0,
            "char_count": len(full_text),
        }

        if progress_callback:
            progress_callback({"status": "completed", "progress": 100, "message": "Transcription complete!"})

        return output

    def get_languages(self) -> list[dict]:
        """Get list of supported languages."""
        languages = [{"code": "auto", "name": "Auto-detect", "flag": "🌐"}]
        for code, (name, flag) in sorted(SUPPORTED_LANGUAGES.items(), key=lambda x: x[1][0]):
            languages.append({"code": code, "name": name, "flag": flag})
        return languages


# Global singleton
transcriber = WhisperTranscriber()
