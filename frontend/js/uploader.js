/**
 * SpeechFlow — Uploader module
 * Handles drag & drop, file selection, waveform drawing, and audio playback.
 */

const Uploader = (() => {
    'use strict';

    let currentFile = null;
    let audioBuffer = null;
    let audioElement = document.getElementById('audio-element');
    let waveformData = [];
    let isPlaying = false;
    let animationId = null;

    // DOM refs
    const uploadZone = document.getElementById('upload-zone');
    const fileInput = document.getElementById('file-input');
    const uploadIdle = document.getElementById('upload-idle');
    const uploadPreview = document.getElementById('upload-preview');
    const fileName = document.getElementById('file-name');
    const fileMeta = document.getElementById('file-meta');
    const fileRemove = document.getElementById('file-remove');
    const waveformCanvas = document.getElementById('waveform-canvas');
    const playBtn = document.getElementById('play-btn');
    const playerCurrent = document.getElementById('player-current');
    const playerDuration = document.getElementById('player-duration');
    const playerProgress = document.getElementById('player-progress');
    const playerProgressBar = document.getElementById('player-progress-bar');
    const volumeBtn = document.getElementById('volume-btn');
    const volumeSlider = document.getElementById('volume-slider');

    const ALLOWED_TYPES = ['audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/x-m4a', 'audio/ogg', 'audio/flac', 'audio/webm'];
    const ALLOWED_EXTS = ['.mp3', '.wav', '.m4a', '.ogg', '.flac', '.webm'];
    const MAX_SIZE = 500 * 1024 * 1024;

    /* ---- Drag & Drop ---- */
    function initDragDrop() {
        if (!uploadZone) return;

        ['dragenter', 'dragover'].forEach(evt => {
            uploadZone.addEventListener(evt, (e) => {
                e.preventDefault();
                e.stopPropagation();
                uploadZone.classList.add('drag-over');
            });
        });

        ['dragleave', 'drop'].forEach(evt => {
            uploadZone.addEventListener(evt, (e) => {
                e.preventDefault();
                e.stopPropagation();
                uploadZone.classList.remove('drag-over');
            });
        });

        uploadZone.addEventListener('drop', (e) => {
            const file = e.dataTransfer.files[0];
            if (file) handleFile(file);
        });

        uploadZone.addEventListener('click', () => {
            if (!currentFile) fileInput.click();
        });

        uploadZone.addEventListener('keydown', (e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !currentFile) {
                e.preventDefault();
                fileInput.click();
            }
        });

        fileInput.addEventListener('change', () => {
            if (fileInput.files[0]) handleFile(fileInput.files[0]);
        });
    }

    /* ---- Handle File ---- */
    function handleFile(file) {
        // Validate extension
        const ext = '.' + file.name.split('.').pop().toLowerCase();
        if (!ALLOWED_EXTS.includes(ext)) {
            UI.showToast(`Unsupported format. Use: ${ALLOWED_EXTS.join(', ')}`, 'error');
            return;
        }

        if (file.size > MAX_SIZE) {
            UI.showToast('File too large. Maximum 500MB.', 'error');
            return;
        }

        currentFile = file;

        // Show preview
        uploadIdle.hidden = true;
        uploadPreview.hidden = false;
        uploadZone.style.cursor = 'default';
        fileName.textContent = file.name;
        fileMeta.textContent = UI.formatSize(file.size);

        // Load audio
        loadAudio(file);

        // Enable transcribe button
        document.getElementById('transcribe-btn').disabled = false;

        UI.showToast('File loaded', 'success');
    }

    /* ---- Load Audio ---- */
    function loadAudio(file) {
        const url = URL.createObjectURL(file);
        audioElement.src = url;

        audioElement.addEventListener('loadedmetadata', () => {
            playerDuration.textContent = UI.formatTime(audioElement.duration);
            fileMeta.textContent = `${UI.formatSize(file.size)} · ${UI.formatTime(audioElement.duration)}`;
        }, { once: true });

        // Decode for waveform
        const reader = new FileReader();
        reader.onload = async () => {
            try {
                const ctx = new (window.AudioContext || window.webkitAudioContext)();
                audioBuffer = await ctx.decodeAudioData(reader.result);
                drawWaveform();
                ctx.close();
            } catch {
                // Waveform drawing failed silently
            }
        };
        reader.readAsArrayBuffer(file);
    }

    /* ---- Waveform Drawing ---- */
    function drawWaveform() {
        if (!audioBuffer || !waveformCanvas) return;

        const canvas = waveformCanvas;
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();

        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);

        const width = rect.width;
        const height = rect.height;
        const data = audioBuffer.getChannelData(0);
        const step = Math.ceil(data.length / width);

        waveformData = [];

        for (let i = 0; i < width; i++) {
            const start = step * i;
            let min = 1.0, max = -1.0;
            for (let j = 0; j < step && start + j < data.length; j++) {
                const val = data[start + j];
                if (val < min) min = val;
                if (val > max) max = val;
            }
            waveformData.push({ min, max });
        }

        renderWaveform(0);
    }

    function renderWaveform(progress = 0) {
        if (!waveformCanvas) return;

        const canvas = waveformCanvas;
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        const width = canvas.width / dpr;
        const height = canvas.height / dpr;
        const mid = height / 2;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const progressX = width * progress;

        waveformData.forEach((d, i) => {
            const barHeight = Math.max(1, (d.max - d.min) * mid * 0.9);
            const y = mid - barHeight / 2;

            if (i <= progressX) {
                ctx.fillStyle = 'rgba(245, 158, 11, 0.9)';
            } else {
                ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
            }

            ctx.fillRect(i, y, 1, barHeight);
        });
    }

    /* ---- Playback ---- */
    function initPlayback() {
        if (!playBtn || !audioElement) return;

        playBtn.addEventListener('click', togglePlay);

        audioElement.addEventListener('timeupdate', () => {
            if (!audioElement.duration) return;
            const progress = audioElement.currentTime / audioElement.duration;
            playerProgressBar.style.width = `${progress * 100}%`;
            playerCurrent.textContent = UI.formatTime(audioElement.currentTime);
            renderWaveform(progress);

            // Highlight active segment
            highlightActiveSegment(audioElement.currentTime);
        });

        audioElement.addEventListener('ended', () => {
            isPlaying = false;
            updatePlayButton();
            renderWaveform(0);
        });

        // Progress bar click
        if (playerProgress) {
            playerProgress.addEventListener('click', (e) => {
                const rect = playerProgress.getBoundingClientRect();
                const ratio = (e.clientX - rect.left) / rect.width;
                audioElement.currentTime = ratio * audioElement.duration;
            });
        }

        // Waveform click
        if (waveformCanvas) {
            waveformCanvas.addEventListener('click', (e) => {
                if (!audioElement.duration) return;
                const rect = waveformCanvas.getBoundingClientRect();
                const ratio = (e.clientX - rect.left) / rect.width;
                audioElement.currentTime = ratio * audioElement.duration;
                if (!isPlaying) togglePlay();
            });
        }

        // Volume
        if (volumeSlider) {
            volumeSlider.addEventListener('input', () => {
                audioElement.volume = parseFloat(volumeSlider.value);
                updateVolumeIcon();
            });
        }

        if (volumeBtn) {
            volumeBtn.addEventListener('click', () => {
                audioElement.muted = !audioElement.muted;
                updateVolumeIcon();
            });
        }

        // Speed change
        document.addEventListener('speedchange', (e) => {
            audioElement.playbackRate = e.detail;
        });
    }

    function togglePlay() {
        if (isPlaying) {
            audioElement.pause();
        } else {
            audioElement.play();
        }
        isPlaying = !isPlaying;
        updatePlayButton();
    }

    function updatePlayButton() {
        const playIcon = playBtn.querySelector('.play-icon');
        const pauseIcon = playBtn.querySelector('.pause-icon');
        if (playIcon) playIcon.hidden = isPlaying;
        if (pauseIcon) pauseIcon.hidden = !isPlaying;
    }

    function updateVolumeIcon() {
        const volOn = volumeBtn.querySelector('.vol-on');
        const volOff = volumeBtn.querySelector('.vol-off');
        const muted = audioElement.muted || audioElement.volume === 0;
        if (volOn) volOn.hidden = muted;
        if (volOff) volOff.hidden = !muted;
    }

    function highlightActiveSegment(currentTime) {
        const segments = document.querySelectorAll('#result-text .segment');
        segments.forEach(seg => {
            const start = parseFloat(seg.dataset.start || 0);
            const end = parseFloat(seg.dataset.end || 0);
            seg.classList.toggle('active', currentTime >= start && currentTime < end);
        });
    }

    /* ---- Seek to Time ---- */
    function seekTo(time) {
        if (!audioElement) return;
        audioElement.currentTime = time;
        if (!isPlaying) {
            audioElement.play();
            isPlaying = true;
            updatePlayButton();
        }
    }

    /* ---- Remove File ---- */
    function initRemove() {
        if (!fileRemove) return;
        fileRemove.addEventListener('click', (e) => {
            e.stopPropagation();
            removeFile();
        });
    }

    function removeFile() {
        currentFile = null;
        audioBuffer = null;
        waveformData = [];

        if (audioElement) {
            audioElement.pause();
            audioElement.src = '';
        }

        isPlaying = false;
        updatePlayButton();

        uploadIdle.hidden = false;
        uploadPreview.hidden = true;
        uploadZone.style.cursor = 'pointer';
        fileInput.value = '';

        document.getElementById('transcribe-btn').disabled = true;
        playerProgressBar.style.width = '0%';
        playerCurrent.textContent = '0:00';
        playerDuration.textContent = '0:00';
    }

    /* ---- Get Current File ---- */
    function getFile() {
        return currentFile;
    }

    /* ---- Init ---- */
    function init() {
        initDragDrop();
        initPlayback();
        initRemove();

        // Handle window resize for waveform
        let resizeTimer;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(drawWaveform, 200);
        });
    }

    return { init, getFile, removeFile, seekTo };
})();

document.addEventListener('DOMContentLoaded', () => Uploader.init());
