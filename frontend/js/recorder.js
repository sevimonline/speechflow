/**
 * SpeechFlow — Recorder module
 * Handles microphone recording with Web Audio API visualization.
 */

const Recorder = (() => {
    'use strict';

    let mediaRecorder = null;
    let audioChunks = [];
    let stream = null;
    let analyser = null;
    let audioContext = null;
    let animationId = null;
    let timerInterval = null;
    let startTime = 0;

    const micBtn = document.getElementById('mic-btn');
    const recordStatus = document.getElementById('record-status');
    const recordTimer = document.getElementById('record-timer');
    const vuMeter = document.getElementById('vu-meter');

    const BAR_COUNT = 24;
    let isRecording = false;

    /* ---- Initialize VU Meter Bars ---- */
    function initVuMeter() {
        if (!vuMeter) return;
        vuMeter.innerHTML = '';
        for (let i = 0; i < BAR_COUNT; i++) {
            const bar = document.createElement('div');
            bar.className = 'vu-bar';
            vuMeter.appendChild(bar);
        }
    }

    /* ---- Start Recording ---- */
    async function start() {
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });

            // Set up audio analysis
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const source = audioContext.createMediaStreamSource(stream);
            analyser = audioContext.createAnalyser();
            analyser.fftSize = 64;
            source.connect(analyser);

            // Set up MediaRecorder
            const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                ? 'audio/webm;codecs=opus'
                : 'audio/webm';

            mediaRecorder = new MediaRecorder(stream, { mimeType });
            audioChunks = [];

            mediaRecorder.ondataavailable = (e) => {
                if (e.data.size > 0) audioChunks.push(e.data);
            };

            mediaRecorder.onstop = () => {
                const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType });
                document.dispatchEvent(new CustomEvent('recordingcomplete', { detail: blob }));
            };

            mediaRecorder.start(250);
            isRecording = true;

            // UI updates
            micBtn.classList.add('recording');
            recordStatus.textContent = 'Recording...';
            recordTimer.hidden = false;
            vuMeter.hidden = false;
            startTime = Date.now();

            startTimer();
            startVisualization();

            UI.setWavesActive(true);
            UI.showToast('Recording started', 'info');
        } catch (err) {
            UI.showToast('Microphone access denied', 'error');
            console.error('Recording error:', err);
        }
    }

    /* ---- Stop Recording ---- */
    function stop() {
        if (!isRecording) return;
        isRecording = false;

        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
        }

        if (stream) {
            stream.getTracks().forEach(t => t.stop());
            stream = null;
        }

        if (audioContext) {
            audioContext.close();
            audioContext = null;
        }

        cancelAnimationFrame(animationId);
        clearInterval(timerInterval);

        // UI reset
        micBtn.classList.remove('recording');
        recordStatus.textContent = 'Click to start recording';
        recordTimer.hidden = true;
        vuMeter.hidden = true;

        UI.setWavesActive(false);
        UI.showToast('Recording stopped', 'success');
    }

    /* ---- Timer ---- */
    function startTimer() {
        timerInterval = setInterval(() => {
            const elapsed = Math.floor((Date.now() - startTime) / 1000);
            const m = Math.floor(elapsed / 60).toString().padStart(2, '0');
            const s = (elapsed % 60).toString().padStart(2, '0');
            recordTimer.textContent = `${m}:${s}`;
        }, 200);
    }

    /* ---- VU Meter Visualization ---- */
    function startVisualization() {
        if (!analyser || !vuMeter) return;

        const bars = vuMeter.querySelectorAll('.vu-bar');
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        function draw() {
            if (!isRecording) return;
            analyser.getByteFrequencyData(dataArray);

            bars.forEach((bar, i) => {
                const dataIdx = Math.floor((i / BAR_COUNT) * dataArray.length);
                const value = dataArray[dataIdx] / 255;
                const height = Math.max(4, value * 60);

                bar.style.height = `${height}px`;

                bar.classList.remove('low', 'mid', 'high');
                if (value < 0.33) bar.classList.add('low');
                else if (value < 0.66) bar.classList.add('mid');
                else bar.classList.add('high');
            });

            animationId = requestAnimationFrame(draw);
        }

        draw();
    }

    /* ---- Toggle ---- */
    function toggle() {
        if (isRecording) {
            stop();
        } else {
            start();
        }
    }

    /* ---- Init ---- */
    function init() {
        initVuMeter();
        if (micBtn) {
            micBtn.addEventListener('click', toggle);
        }
    }

    return { init, isRecording: () => isRecording };
})();

document.addEventListener('DOMContentLoaded', () => Recorder.init());
