/**
 * SpeechFlow — Main application module
 * Handles transcription requests, result rendering, and exports.
 */

const App = (() => {
    'use strict';

    let lastResult = null;

    const transcribeBtn = document.getElementById('transcribe-btn');
    const resultText = document.getElementById('result-text');
    const resultLanguage = document.getElementById('result-language');
    const resultLangFlag = document.getElementById('result-lang-flag');
    const resultLangName = document.getElementById('result-lang-name');
    const resultLangConfidence = document.getElementById('result-lang-confidence');

    /* ---- Get Settings ---- */
    function getSettings() {
        const language = document.getElementById('language-select')?.value || 'auto';
        const task = document.querySelector('.toggle-btn.active[data-task]')?.dataset.task || 'transcribe';
        const timestamps = document.querySelector('input[name="timestamps"]:checked')?.value || 'sentences';
        return { language, task, timestamps };
    }

    /* ---- Transcribe via File Upload ---- */
    async function transcribeFile(file) {
        const settings = getSettings();
        const formData = new FormData();
        formData.append('file', file);
        if (settings.language) formData.append('language', settings.language);
        formData.append('task', settings.task);
        formData.append('timestamps', settings.timestamps);

        UI.showPanel('output-loading');
        UI.setProgress(0, 'Uploading file...');
        UI.setWavesActive(true);
        transcribeBtn.disabled = true;

        // Simulate upload progress
        let fakeProgress = 0;
        const progressInterval = setInterval(() => {
            fakeProgress = Math.min(fakeProgress + Math.random() * 8, 85);
            UI.setProgress(fakeProgress, fakeProgress < 30 ? 'Uploading...' : 'Transcribing...');
        }, 500);

        try {
            const resp = await fetch(`${UI.API_BASE}/api/transcribe`, {
                method: 'POST',
                body: formData,
            });

            clearInterval(progressInterval);

            if (!resp.ok) {
                const err = await resp.json().catch(() => ({ detail: 'Unknown error' }));
                throw new Error(err.detail || `Server error: ${resp.status}`);
            }

            UI.setProgress(95, 'Formatting results...');

            const result = await resp.json();
            lastResult = result;

            UI.setProgress(100, 'Done!');
            setTimeout(() => renderResult(result), 300);

        } catch (err) {
            clearInterval(progressInterval);
            UI.showPanel('output-empty');
            UI.showToast(err.message || 'Transcription failed', 'error');
        } finally {
            transcribeBtn.disabled = false;
            UI.setWavesActive(false);
        }
    }

    /* ---- Transcribe via WebSocket (Recording) ---- */
    async function transcribeBlob(blob) {
        const settings = getSettings();

        UI.showPanel('output-loading');
        UI.setProgress(0, 'Processing recording...');
        UI.setWavesActive(true);

        try {
            const wsUrl = UI.API_BASE.replace('http', 'ws') + '/api/transcribe/live';
            const ws = new WebSocket(wsUrl);

            ws.onopen = () => {
                ws.send(JSON.stringify({
                    language: settings.language,
                    task: settings.task,
                    timestamps: settings.timestamps,
                }));

                blob.arrayBuffer().then(buffer => {
                    ws.send(buffer);
                });
            };

            ws.onmessage = (event) => {
                const data = JSON.parse(event.data);

                if (data.status === 'processing') {
                    UI.setProgress(data.progress || 50, data.message || 'Processing...');
                } else if (data.status === 'completed' && data.result) {
                    lastResult = data.result;
                    UI.setProgress(100, 'Done!');
                    setTimeout(() => renderResult(data.result), 300);
                    ws.close();
                } else if (data.status === 'error') {
                    UI.showPanel('output-empty');
                    UI.showToast(data.message || 'Transcription failed', 'error');
                    ws.close();
                }
            };

            ws.onerror = () => {
                // Fallback: upload as file via POST
                UI.setProgress(10, 'Fallback: uploading recording...');
                const file = new File([blob], 'recording.webm', { type: blob.type });
                transcribeFile(file);
            };

        } catch (err) {
            UI.showPanel('output-empty');
            UI.showToast('Transcription failed', 'error');
        } finally {
            UI.setWavesActive(false);
        }
    }

    /* ---- Render Result ---- */
    function renderResult(result) {
        UI.showPanel('output-result');

        // Language badge
        if (result.language && result.language !== 'unknown') {
            resultLanguage.hidden = false;
            resultLangFlag.textContent = '🌐';
            resultLangName.textContent = result.language;
            if (result.language_probability > 0) {
                resultLangConfidence.textContent = `${(result.language_probability * 100).toFixed(1)}% confidence`;
            } else {
                resultLangConfidence.textContent = '';
            }
        } else {
            resultLanguage.hidden = true;
        }

        // Transcription text with segments
        if (result.segments && result.segments.length > 0) {
            resultText.innerHTML = result.segments.map(seg => {
                const ts = UI.formatTimestamp(seg.start);
                return `<span class="segment" data-start="${seg.start}" data-end="${seg.end}"><span class="timestamp" data-time="${seg.start}">[${ts}]</span>${escapeHtml(seg.text)}</span>`;
            }).join('\n');

            // Add click handlers for timestamps
            resultText.querySelectorAll('.timestamp').forEach(ts => {
                ts.addEventListener('click', (e) => {
                    e.preventDefault();
                    const time = parseFloat(ts.dataset.time);
                    Uploader.seekTo(time);
                });
            });
        } else {
            resultText.textContent = result.text || 'No speech detected.';
        }

        // Stats
        setStatValue('stat-duration', UI.formatTime(result.duration));
        setStatValue('stat-words', result.word_count?.toLocaleString() || '0');
        setStatValue('stat-chars', result.char_count?.toLocaleString() || '0');
        setStatValue('stat-processing', `${result.processing_time || 0}s`);

        UI.showToast('Transcription complete!', 'success');
    }

    function setStatValue(id, value) {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    /* ---- Export Functions ---- */
    function getPlainText() {
        if (!lastResult) return '';
        if (lastResult.segments?.length > 0) {
            return lastResult.segments.map(s => {
                const ts = UI.formatTimestamp(s.start);
                return `[${ts}] ${s.text}`;
            }).join('\n');
        }
        return lastResult.text || '';
    }

    function copyToClipboard() {
        const text = getPlainText();
        navigator.clipboard.writeText(text).then(() => {
            const btn = document.getElementById('export-copy');
            btn.classList.add('copied');
            const span = btn.querySelector('span');
            const original = span.textContent;
            span.textContent = 'Copied!';
            setTimeout(() => {
                btn.classList.remove('copied');
                span.textContent = original;
            }, 1500);
        }).catch(() => {
            UI.showToast('Copy failed', 'error');
        });
    }

    function downloadFile(content, filename, type = 'text/plain') {
        const blob = new Blob([content], { type });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    }

    function exportTxt() {
        if (!lastResult) return;
        downloadFile(getPlainText(), 'transcription.txt');
    }

    function exportSrt() {
        if (!lastResult?.segments?.length) {
            UI.showToast('No segments to export', 'warning');
            return;
        }

        const srt = lastResult.segments.map((seg, i) => {
            const startTs = formatSrtTime(seg.start);
            const endTs = formatSrtTime(seg.end);
            return `${i + 1}\n${startTs} --> ${endTs}\n${seg.text.trim()}\n`;
        }).join('\n');

        downloadFile(srt, 'transcription.srt');
    }

    function exportVtt() {
        if (!lastResult?.segments?.length) {
            UI.showToast('No segments to export', 'warning');
            return;
        }

        let vtt = 'WEBVTT\n\n';
        vtt += lastResult.segments.map(seg => {
            const startTs = formatVttTime(seg.start);
            const endTs = formatVttTime(seg.end);
            return `${startTs} --> ${endTs}\n${seg.text.trim()}\n`;
        }).join('\n');

        downloadFile(vtt, 'transcription.vtt');
    }

    function exportJson() {
        if (!lastResult) return;
        downloadFile(JSON.stringify(lastResult, null, 2), 'transcription.json', 'application/json');
    }

    function formatSrtTime(seconds) {
        const h = Math.floor(seconds / 3600).toString().padStart(2, '0');
        const m = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
        const s = Math.floor(seconds % 60).toString().padStart(2, '0');
        const ms = Math.floor((seconds % 1) * 1000).toString().padStart(3, '0');
        return `${h}:${m}:${s},${ms}`;
    }

    function formatVttTime(seconds) {
        const h = Math.floor(seconds / 3600).toString().padStart(2, '0');
        const m = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
        const s = Math.floor(seconds % 60).toString().padStart(2, '0');
        const ms = Math.floor((seconds % 1) * 1000).toString().padStart(3, '0');
        return `${h}:${m}:${s}.${ms}`;
    }

    /* ---- Event Listeners ---- */
    function initEvents() {
        // Transcribe button
        transcribeBtn?.addEventListener('click', () => {
            const file = Uploader.getFile();
            if (file) transcribeFile(file);
        });

        // Recording complete
        document.addEventListener('recordingcomplete', (e) => {
            transcribeBlob(e.detail);
        });

        // Export buttons
        document.getElementById('export-copy')?.addEventListener('click', copyToClipboard);
        document.getElementById('export-txt')?.addEventListener('click', exportTxt);
        document.getElementById('export-srt')?.addEventListener('click', exportSrt);
        document.getElementById('export-vtt')?.addEventListener('click', exportVtt);
        document.getElementById('export-json')?.addEventListener('click', exportJson);
    }

    /* ---- Init ---- */
    function init() {
        initEvents();
    }

    return { init };
})();

document.addEventListener('DOMContentLoaded', () => App.init());
