import { apiRequest } from './api.js';
import { openQuestionReportModal } from './report-modal.js';
import { escapeHtml, renderSafeRichText } from './sanitize.js';

let activeRunnerCleanup = null;

export function cleanupActiveExamRunner() {
    if (typeof activeRunnerCleanup === 'function') {
        activeRunnerCleanup();
        activeRunnerCleanup = null;
    }
}

function formatHMS(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export async function mountExamRunner(attemptUUID, { rootEl, examHeaderEl, mainHeaderEl, bottomNavEl, shellEl, showFlash }) {
    cleanupActiveExamRunner();

    rootEl.innerHTML = `<div class="td-container"><div class="td-card">Memuat sesi ujian...</div></div>`;
    let session;
    try {
        session = await apiRequest(`/attempts/${attemptUUID}`);
    } catch (err) {
        showFlash('error', err.message);
        window.location.hash = '#/dashboard';
        return;
    }

    if (session.status === 'completed') {
        window.location.hash = `#/pembahasan/${attemptUUID}`;
        return;
    }

    mainHeaderEl.style.display = 'none';
    if (bottomNavEl) bottomNavEl.style.display = 'none';
    if (shellEl) shellEl.classList.remove('has-bottom-nav');
    examHeaderEl.style.display = 'block';

    const draftKey = `maucasn_draft_${attemptUUID}`;
    let localDraft = {};
    try {
        localDraft = JSON.parse(localStorage.getItem(draftKey) || '{}');
    } catch {
        localDraft = {};
    }

    const questions = session.questions || [];
    const state = {
        currentIndex: 0,
        drawerOpen: false,
        answers: {}, // qid -> { selected_option: string|null, is_doubtful: bool }
        dirtyIds: new Set(),
        syncing: false,
        submitting: false,
        syncStatusText: 'Tersinkronisasi',
    };

    for (const q of questions) {
        const local = localDraft[q.id];
        if (local) {
            state.answers[q.id] = {
                selected_option: local.selected_option ?? q.selected_option ?? null,
                is_doubtful: Boolean(local.is_doubtful ?? q.is_doubtful),
            };
            if (local.dirty) {
                state.dirtyIds.add(q.id);
            }
        } else {
            state.answers[q.id] = {
                selected_option: q.selected_option ?? null,
                is_doubtful: Boolean(q.is_doubtful),
            };
        }
    }

    function persistLocalDraft() {
        const dump = {};
        for (const q of questions) {
            const a = state.answers[q.id];
            dump[q.id] = {
                selected_option: a.selected_option,
                is_doubtful: a.is_doubtful,
                dirty: state.dirtyIds.has(q.id),
            };
        }
        try {
            localStorage.setItem(draftKey, JSON.stringify(dump));
        } catch {
            // Ignore storage quota errors
        }
    }

    const serverOffsetMs = new Date(session.server_now).getTime() - Date.now();
    const expiresAtMs = new Date(session.expires_at).getTime();

    function getRemainingSeconds() {
        const approxServerNow = Date.now() + serverOffsetMs;
        return Math.max(0, Math.floor((expiresAtMs - approxServerNow) / 1000));
    }

    async function flushDirtyAnswers() {
        if (state.syncing || state.submitting || state.dirtyIds.size === 0) {
            return true;
        }
        state.syncing = true;
        updateSyncBadge('Menyimpan...');

        const batchIds = Array.from(state.dirtyIds);
        const payload = batchIds.map((qid) => ({
            question_id: Number(qid),
            selected_option: state.answers[qid]?.selected_option ?? null,
            is_doubtful: Boolean(state.answers[qid]?.is_doubtful),
        }));

        try {
            await apiRequest(`/attempts/${attemptUUID}/answers`, {
                method: 'PATCH',
                body: { answers: payload },
            });
            for (const qid of batchIds) {
                state.dirtyIds.delete(qid);
            }
            persistLocalDraft();
            updateSyncBadge('Tersimpan');
            return true;
        } catch (err) {
            if (err.code === 'ATTEMPT_EXPIRED') {
                localStorage.removeItem(draftKey);
                window.location.hash = `#/pembahasan/${attemptUUID}`;
                return false;
            }
            updateSyncBadge('Offline (lokal)');
            return false;
        } finally {
            state.syncing = false;
        }
    }

    async function handleFinalSubmit(isAutoTimeout = false) {
        if (state.submitting) return;
        if (!isAutoTimeout) {
            const answeredCount = questions.filter((q) => state.answers[q.id]?.selected_option).length;
            const unanswered = questions.length - answeredCount;
            const msg = unanswered > 0
                ? `Masih ada ${unanswered} soal belum dijawab. Yakin ingin mengakhiri ujian sekarang?`
                : 'Yakin ingin mengumpulkan seluruh jawaban dan melihat hasil ujian?';
            if (!window.confirm(msg)) return;
        }

        state.submitting = true;
        state.drawerOpen = false;
        renderQuestionPanel();
        try {
            if (state.dirtyIds.size > 0) {
                state.syncing = false;
                const batchIds = Array.from(state.dirtyIds);
                const payload = batchIds.map((qid) => ({
                    question_id: Number(qid),
                    selected_option: state.answers[qid]?.selected_option ?? null,
                    is_doubtful: Boolean(state.answers[qid]?.is_doubtful),
                }));
                try {
                    await apiRequest(`/attempts/${attemptUUID}/answers`, {
                        method: 'PATCH',
                        body: { answers: payload },
                    });
                } catch {
                    // Proceed to submit even if grace window already finalized
                }
            }
            await apiRequest(`/attempts/${attemptUUID}/submit`, { method: 'POST' });
            localStorage.removeItem(draftKey);
            cleanupActiveExamRunner();
            showFlash('success', 'Ujian berhasil dikumpulkan! Berikut hasil dan pembahasannya.');
            window.location.hash = `#/pembahasan/${attemptUUID}`;
        } catch (err) {
            state.submitting = false;
            showFlash('error', err.message);
            renderQuestionPanel();
        }
    }

    function updateSyncBadge(txt) {
        state.syncStatusText = txt;
        const el = document.getElementById('td-sync-indicator');
        if (el) el.textContent = txt;
    }

    function renderTopBar() {
        const rem = getRemainingSeconds();
        const answeredCount = questions.filter((item) => state.answers[item.id]?.selected_option).length;
        examHeaderEl.innerHTML = `
            <div class="td-cat-topbar">
                <div class="td-cat-topbar-inner">
                    <div class="td-cat-title-wrap">
                        <div class="td-cat-title-text">${escapeHtml(session.assessment_title)}</div>
                        <span style="font-size: 0.7rem; opacity: 0.8; font-weight: 700; white-space: nowrap;">
                            ${session.mode === 'daily_quiz' ? 'KUIS HARIAN' : 'CAT BKN'}
                        </span>
                    </div>
                    <div class="td-cat-controls">
                        <span id="td-sync-indicator" class="td-cat-sync-text" style="font-size: 0.75rem; opacity: 0.85;">${escapeHtml(state.syncStatusText)}</span>
                        <div id="td-timer-display" class="td-timer-box ${rem <= 300 ? 'warning' : ''}">${formatHMS(rem)}</div>
                        <button type="button" id="td-drawer-toggle" class="td-drawer-toggle-btn">
                            Soal ${answeredCount}/${questions.length}
                        </button>
                        <button type="button" id="td-finish-exam-btn" class="td-btn td-btn-primary td-btn-sm">Selesai</button>
                    </div>
                </div>
            </div>
        `;
        document.getElementById('td-finish-exam-btn')?.addEventListener('click', () => handleFinalSubmit(false));
        document.getElementById('td-drawer-toggle')?.addEventListener('click', () => {
            state.drawerOpen = !state.drawerOpen;
            renderQuestionPanel();
        });
    }

    function renderQuestionPanel() {
        if (questions.length === 0) {
            rootEl.innerHTML = `<div class="td-container"><div class="td-card">Paket ini belum memiliki soal.</div></div>`;
            return;
        }
        const q = questions[state.currentIndex];
        const ans = state.answers[q.id] || { selected_option: null, is_doubtful: false };
        const answeredCount = questions.filter((item) => state.answers[item.id]?.selected_option).length;
        const doubtfulCount = questions.filter((item) => state.answers[item.id]?.is_doubtful).length;

        const drawerBtn = document.getElementById('td-drawer-toggle');
        if (drawerBtn) {
            drawerBtn.textContent = `Soal ${answeredCount}/${questions.length}`;
        }

        const qImagesHtml = (q.question_images || [])
            .map((src) => `<img src="${escapeHtml(src)}" alt="Gambar soal ${q.seq_no}" class="td-q-img" loading="lazy">`)
            .join('');

        const optionsHtml = (q.options || []).map((opt) => {
            const isSel = ans.selected_option === opt.key;
            const optImagesHtml = (opt.images || [])
                .map((src) => `<img src="${escapeHtml(src)}" alt="Opsi ${escapeHtml(opt.key)}" class="td-opt-img" loading="lazy">`)
                .join('');
            const showText = !(optImagesHtml && opt.text === opt.key);
            return `
                <div class="td-option-label ${isSel ? 'selected' : ''}" data-opt-key="${escapeHtml(opt.key)}">
                    <span class="td-option-key">${escapeHtml(opt.key)}</span>
                    <div style="flex: 1; min-width: 0;">
                        ${showText ? `<div>${renderSafeRichText(opt.text)}</div>` : ''}
                        ${optImagesHtml}
                    </div>
                </div>
            `;
        }).join('');

        const gridBtnsHtml = questions.map((item, idx) => {
            const a = state.answers[item.id];
            const cls = [
                'td-q-btn',
                idx === state.currentIndex ? 'current' : '',
                a?.is_doubtful ? 'ragu' : (a?.selected_option ? 'answered' : ''),
            ].filter(Boolean).join(' ');
            return `<button type="button" class="${cls}" data-q-idx="${idx}">${item.seq_no}</button>`;
        }).join('');

        rootEl.innerHTML = `
            <div class="td-container">
                <div class="td-cat-shell">
                    <div class="td-card">
                        <div class="td-card-header" style="margin-bottom: 12px;">
                            <div class="td-flex-center">
                                <span class="td-badge td-badge-navy">No. ${q.seq_no} / ${questions.length}</span>
                                <span class="td-badge td-badge-crimson">${escapeHtml(q.subtest)}</span>
                            </div>
                            ${ans.selected_option ? `<button type="button" id="td-clear-opt-btn" class="td-btn td-btn-outline td-btn-sm">Kosongkan</button>` : ''}
                        </div>

                        <div style="font-size: 0.95rem; margin-bottom: 14px;">${renderSafeRichText(q.question_text)}</div>
                        ${qImagesHtml}

                        <div class="td-mt-2">
                            ${optionsHtml}
                        </div>

                        <div class="td-exam-actions td-mt-2">
                            <button type="button" id="td-prev-q-btn" class="td-btn td-btn-outline" ${state.currentIndex === 0 ? 'disabled' : ''}>
                                ← Sebelumnya
                            </button>
                            <button type="button" id="td-doubt-btn" class="td-btn ${ans.is_doubtful ? 'td-btn-warning' : 'td-btn-outline'}">
                                ${ans.is_doubtful ? '★ Ragu-Ragu' : '☆ Ragu-Ragu'}
                            </button>
                            <button type="button" id="td-report-q-btn" class="td-btn td-btn-outline" style="color: var(--td-crimson); border-color: #FECACA;">
                                ⚠ Lapor Bug
                            </button>
                            ${state.currentIndex < questions.length - 1
                                ? `<button type="button" id="td-next-q-btn" class="td-btn td-btn-navy td-exam-next">Selanjutnya →</button>`
                                : `<button type="button" id="td-submit-bottom-btn" class="td-btn td-btn-primary td-exam-next" ${state.submitting ? 'disabled' : ''}>${state.submitting ? 'Mengumpulkan...' : 'Kumpulkan'}</button>`
                            }
                        </div>
                    </div>

                    <div id="td-exam-drawer-wrap" class="td-cat-sidebar-desktop ${state.drawerOpen ? 'drawer-open' : ''}">
                        <div class="td-card td-card-inner-drawer">
                            <div class="td-card-header">
                                <div>
                                    <h3 class="td-card-title">Navigasi Soal</h3>
                                    <span class="td-text-muted td-num">${answeredCount}/${questions.length} terjawab</span>
                                </div>
                                ${state.drawerOpen ? `<button type="button" id="td-drawer-close" class="td-btn td-btn-outline td-btn-sm">Tutup</button>` : ''}
                            </div>
                            <div class="td-flex-center td-mb-2" style="font-size: 0.75rem;">
                                <span class="td-badge td-badge-success">Dijawab: ${answeredCount}</span>
                                <span class="td-badge td-badge-warning">Ragu: ${doubtfulCount}</span>
                                <span class="td-badge td-badge-muted">Kosong: ${questions.length - answeredCount}</span>
                            </div>
                            <div class="td-nav-grid">
                                ${gridBtnsHtml}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;

        rootEl.querySelectorAll('[data-opt-key]').forEach((el) => {
            el.addEventListener('click', () => {
                const key = el.getAttribute('data-opt-key');
                state.answers[q.id].selected_option = key;
                state.dirtyIds.add(q.id);
                persistLocalDraft();
                updateSyncBadge('Disimpan lokal');
                renderQuestionPanel();
                if (state.dirtyIds.size >= 5) {
                    flushDirtyAnswers();
                }
            });
        });

        document.getElementById('td-clear-opt-btn')?.addEventListener('click', () => {
            state.answers[q.id].selected_option = null;
            state.dirtyIds.add(q.id);
            persistLocalDraft();
            renderQuestionPanel();
        });

        document.getElementById('td-doubt-btn')?.addEventListener('click', () => {
            state.answers[q.id].is_doubtful = !state.answers[q.id].is_doubtful;
            state.dirtyIds.add(q.id);
            persistLocalDraft();
            renderQuestionPanel();
        });

        document.getElementById('td-report-q-btn')?.addEventListener('click', () => {
            openQuestionReportModal({
                questionId: q.id,
                seqNo: q.seq_no,
                attemptUUID,
                onSuccess: () => showFlash('success', `Laporan untuk Soal No. ${q.seq_no} berhasil dikirim. Terima kasih!`),
            });
        });

        document.getElementById('td-prev-q-btn')?.addEventListener('click', () => {
            if (state.currentIndex > 0) {
                state.currentIndex--;
                renderQuestionPanel();
            }
        });

        document.getElementById('td-next-q-btn')?.addEventListener('click', () => {
            if (state.currentIndex < questions.length - 1) {
                state.currentIndex++;
                renderQuestionPanel();
            }
        });

        document.getElementById('td-submit-bottom-btn')?.addEventListener('click', () => handleFinalSubmit(false));

        document.getElementById('td-drawer-close')?.addEventListener('click', () => {
            state.drawerOpen = false;
            renderQuestionPanel();
        });

        document.getElementById('td-exam-drawer-wrap')?.addEventListener('click', (e) => {
            if (state.drawerOpen && e.target.id === 'td-exam-drawer-wrap') {
                state.drawerOpen = false;
                renderQuestionPanel();
            }
        });

        rootEl.querySelectorAll('[data-q-idx]').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.currentIndex = Number(btn.getAttribute('data-q-idx'));
                state.drawerOpen = false;
                renderQuestionPanel();
            });
        });
    }

    renderTopBar();
    renderQuestionPanel();
    if (state.dirtyIds.size > 0) {
        flushDirtyAnswers();
    }

    const countdownInterval = setInterval(() => {
        const rem = getRemainingSeconds();
        const timerEl = document.getElementById('td-timer-display');
        if (timerEl) {
            timerEl.textContent = formatHMS(rem);
            if (rem <= 300) timerEl.classList.add('warning');
        }
        if (rem <= 0 && !state.submitting) {
            handleFinalSubmit(true);
        }
    }, 1000);

    const autosaveInterval = setInterval(() => {
        flushDirtyAnswers();
    }, 15000);

    const onVisChange = () => {
        if (document.visibilityState === 'hidden') {
            flushDirtyAnswers();
        }
    };
    document.addEventListener('visibilitychange', onVisChange);

    activeRunnerCleanup = () => {
        clearInterval(countdownInterval);
        clearInterval(autosaveInterval);
        document.removeEventListener('visibilitychange', onVisChange);
        examHeaderEl.style.display = 'none';
        examHeaderEl.innerHTML = '';
        mainHeaderEl.style.display = 'block';
    };
}
