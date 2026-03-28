/**
 * SpeechFlow — UI module
 * Handles animations, toasts, particles, and UI interactions.
 */

const UI = (() => {
    'use strict';

    const API_BASE = 'http://localhost:8000';

    /* ---- Toast Notification System ---- */
    const toastContainer = document.getElementById('toast-container');
    let toastCount = 0;
    const MAX_TOASTS = 3;

    function showToast(message, type = 'info') {
        if (toastCount >= MAX_TOASTS) {
            const oldest = toastContainer.querySelector('.toast');
            if (oldest) removeToast(oldest);
        }

        const iconMap = {
            success: 'check-circle',
            error: 'alert-circle',
            warning: 'alert-triangle',
            info: 'info',
        };

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <i data-lucide="${iconMap[type]}" class="toast-icon"></i>
            <span class="toast-message">${message}</span>
            <button class="toast-close" aria-label="Close notification">
                <i data-lucide="x"></i>
            </button>
        `;

        toastContainer.appendChild(toast);
        toastCount++;
        lucide.createIcons({ nodes: [toast] });

        toast.querySelector('.toast-close').addEventListener('click', () => removeToast(toast));

        setTimeout(() => removeToast(toast), 3000);
    }

    function removeToast(toast) {
        if (!toast || !toast.parentNode) return;
        toast.classList.add('removing');
        toast.addEventListener('animationend', () => {
            toast.remove();
            toastCount--;
        }, { once: true });
    }

    /* ---- Navbar Scroll Effect ---- */
    function initNavbar() {
        const navbar = document.getElementById('navbar');
        let ticking = false;

        window.addEventListener('scroll', () => {
            if (!ticking) {
                requestAnimationFrame(() => {
                    navbar.classList.toggle('scrolled', window.scrollY > 20);
                    ticking = false;
                });
                ticking = true;
            }
        }, { passive: true });
    }

    /* ---- Hero Particles ---- */
    function initParticles() {
        const container = document.getElementById('hero-particles');
        if (!container) return;

        const count = 20;
        for (let i = 0; i < count; i++) {
            const particle = document.createElement('div');
            particle.className = 'particle';
            particle.style.left = `${Math.random() * 100}%`;
            particle.style.top = `${50 + Math.random() * 50}%`;
            particle.style.animationDelay = `${Math.random() * 6}s`;
            particle.style.animationDuration = `${4 + Math.random() * 4}s`;
            particle.style.width = `${2 + Math.random() * 3}px`;
            particle.style.height = particle.style.width;
            container.appendChild(particle);
        }
    }

    /* ---- Hero Waves Animation State ---- */
    function setWavesActive(active) {
        const waves = document.querySelector('.hero-waves');
        if (waves) waves.classList.toggle('active', active);
    }

    /* ---- Settings Accordion ---- */
    function initSettings() {
        const toggle = document.getElementById('settings-toggle');
        const body = document.getElementById('settings-body');
        if (!toggle || !body) return;

        toggle.addEventListener('click', () => {
            const expanded = toggle.getAttribute('aria-expanded') === 'true';
            toggle.setAttribute('aria-expanded', !expanded);
            body.classList.toggle('collapsed', expanded);
        });
    }

    /* ---- Tab Switching ---- */
    function initTabs() {
        const tabs = document.querySelectorAll('.mode-tab');
        const panels = document.querySelectorAll('.tab-panel');

        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                const mode = tab.dataset.mode;

                tabs.forEach(t => {
                    t.classList.remove('active');
                    t.setAttribute('aria-selected', 'false');
                });
                tab.classList.add('active');
                tab.setAttribute('aria-selected', 'true');

                panels.forEach(p => {
                    const isTarget = p.id === `panel-${mode}`;
                    p.classList.toggle('active', isTarget);
                    p.hidden = !isTarget;
                });
            });
        });
    }

    /* ---- Speed Menu ---- */
    function initSpeedMenu() {
        const speedBtn = document.getElementById('speed-btn');
        const speedMenu = document.getElementById('speed-menu');
        if (!speedBtn || !speedMenu) return;

        speedBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            speedMenu.hidden = !speedMenu.hidden;
        });

        document.addEventListener('click', () => {
            speedMenu.hidden = true;
        });

        speedMenu.querySelectorAll('.speed-option').forEach(opt => {
            opt.addEventListener('click', (e) => {
                e.stopPropagation();
                const speed = parseFloat(opt.dataset.speed);
                speedBtn.textContent = `${speed}x`;

                speedMenu.querySelectorAll('.speed-option').forEach(o => o.classList.remove('active'));
                opt.classList.add('active');
                speedMenu.hidden = true;

                document.dispatchEvent(new CustomEvent('speedchange', { detail: speed }));
            });
        });
    }

    /* ---- Task Toggle ---- */
    function initTaskToggle() {
        const buttons = document.querySelectorAll('.toggle-btn[data-task]');
        buttons.forEach(btn => {
            btn.addEventListener('click', () => {
                buttons.forEach(b => {
                    b.classList.remove('active');
                    b.setAttribute('aria-checked', 'false');
                });
                btn.classList.add('active');
                btn.setAttribute('aria-checked', 'true');
            });
        });
    }

    /* ---- Load Languages ---- */
    async function loadLanguages() {
        const select = document.getElementById('language-select');
        const search = document.getElementById('language-search');
        if (!select) return;

        try {
            const resp = await fetch(`${API_BASE}/api/languages`);
            if (!resp.ok) throw new Error('Failed to load languages');
            const languages = await resp.json();

            select.innerHTML = '';
            languages.forEach(lang => {
                const option = document.createElement('option');
                option.value = lang.code;
                option.textContent = `${lang.flag} ${lang.name}`;
                select.appendChild(option);
            });

            // Search filter
            if (search) {
                search.addEventListener('input', () => {
                    const query = search.value.toLowerCase();
                    Array.from(select.options).forEach(opt => {
                        opt.hidden = !opt.textContent.toLowerCase().includes(query);
                    });
                });
            }
        } catch {
            // Fallback: keep auto-detect only
            select.innerHTML = '<option value="auto">🌐 Auto-detect</option>';
        }
    }

    /* ---- Progress Updates ---- */
    function setProgress(percent, message) {
        const fill = document.getElementById('progress-fill');
        const percentEl = document.getElementById('progress-percent');
        const textEl = document.getElementById('loading-text');

        if (fill) fill.style.width = `${percent}%`;
        if (percentEl) percentEl.textContent = `${Math.round(percent)}%`;
        if (textEl && message) textEl.textContent = message;
    }

    function showPanel(panel) {
        const panels = ['output-empty', 'output-loading', 'output-result'];
        panels.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.hidden = id !== panel;
        });
    }

    /* ---- Format Time ---- */
    function formatTime(seconds) {
        if (!seconds || isNaN(seconds)) return '0:00';
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return `${m}:${s.toString().padStart(2, '0')}`;
    }

    function formatTimestamp(seconds) {
        if (!seconds || isNaN(seconds)) return '00:00.000';
        const m = Math.floor(seconds / 60).toString().padStart(2, '0');
        const s = Math.floor(seconds % 60).toString().padStart(2, '0');
        const ms = Math.floor((seconds % 1) * 1000).toString().padStart(3, '0');
        return `${m}:${s}.${ms}`;
    }

    /* ---- Format File Size ---- */
    function formatSize(bytes) {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }

    /* ---- Initialize ---- */
    function init() {
        initNavbar();
        initParticles();
        initSettings();
        initTabs();
        initSpeedMenu();
        initTaskToggle();
        loadLanguages();
        lucide.createIcons();
    }

    return {
        init,
        showToast,
        setWavesActive,
        setProgress,
        showPanel,
        formatTime,
        formatTimestamp,
        formatSize,
        API_BASE,
    };
})();

document.addEventListener('DOMContentLoaded', () => UI.init());
