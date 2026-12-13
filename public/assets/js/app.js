import { apiRequest, getToken, getStoredUser, setAuthSession, clearAuthSession } from './api.js';
import { mountExamRunner, cleanupActiveExamRunner } from './exam-runner.js';
import { openQuestionReportModal } from './report-modal.js';
import { escapeHtml, renderSafeRichText } from './sanitize.js';

const shellEl = document.getElementById('td-shell');
const rootEl = document.getElementById('app-root');
const navEl = document.getElementById('td-main-nav');
const headerRightEl = document.getElementById('td-header-right');
const bottomNavEl = document.getElementById('td-mobile-bottom-nav');
const mainHeaderEl = document.getElementById('td-main-header');
const examHeaderEl = document.getElementById('td-exam-header');
const flashWrapEl = document.getElementById('td-flash-wrap');

let flashTimer = null;
let dropdownDocBound = false;

function showFlash(type, message) {
    if (!flashWrapEl) return;
    if (flashTimer) clearTimeout(flashTimer);
    const cls = type === 'error' ? 'td-alert-error' : 'td-alert-success';
    flashWrapEl.innerHTML = `<div class="td-alert ${cls}">${escapeHtml(message)}</div>`;
    flashWrapEl.style.display = 'block';
    flashTimer = setTimeout(() => {
        flashWrapEl.style.display = 'none';
        flashWrapEl.innerHTML = '';
    }, 5000);
}

function formatDateID(iso) {
    if (!iso) return '-';
    try {
        return new Date(iso).toLocaleString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return iso;
    }
}

function formatDuration(sec) {
    const s = Number(sec || 0);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}m ${r}d`;
}

function getInitials(name) {
    const parts = String(name || 'MC').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'MC';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function renderSimpleMarkdown(md) {
    const lines = String(md || '').split('\n');
    let html = '';
    let inList = false;
    const closeList = () => {
        if (inList) {
            html += '</ul>';
            inList = false;
        }
    };
    const inlineFmt = (s) => escapeHtml(s)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) {
            closeList();
            continue;
        }
        if (line.startsWith('### ')) {
            closeList();
            html += `<h3>${inlineFmt(line.slice(4))}</h3>`;
        } else if (line.startsWith('## ')) {
            closeList();
            html += `<h2>${inlineFmt(line.slice(3))}</h2>`;
        } else if (line.startsWith('# ')) {
            closeList();
            html += `<h1>${inlineFmt(line.slice(2))}</h1>`;
        } else if (line.startsWith('- ') || line.startsWith('* ')) {
            if (!inList) {
                html += '<ul>';
                inList = true;
            }
            html += `<li>${inlineFmt(line.slice(2))}</li>`;
        } else if (/^\d+\.\s+/.test(line)) {
            if (!inList) {
                html += '<ul>';
                inList = true;
            }
            html += `<li>${inlineFmt(line.replace(/^\d+\.\s+/, ''))}</li>`;
        } else {
            closeList();
            html += `<p>${inlineFmt(line)}</p>`;
        }
    }
    closeList();
    return html;
}

const DESKTOP_NAV_ITEMS = [
    { hash: '#/dashboard', label: 'Dashboard', match: '#/dashboard' },
    { hash: '#/materi', label: 'Materi SKD', match: '#/materi' },
    { hash: '#/harian', label: 'Tes Harian', match: '#/harian' },
    { hash: '#/cat', label: 'Tryout CAT', match: '#/cat' },
    { hash: '#/riwayat', label: 'Riwayat', match: '#/riwayat' },
    { hash: '#/peringkat', label: 'Peringkat', match: '#/peringkat' },
];

const MOBILE_BOTTOM_ITEMS = [
    {
        hash: '#/dashboard',
        label: 'Beranda',
        match: '#/dashboard',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    },
    {
        hash: '#/materi',
        label: 'Materi',
        match: '#/materi',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    },
    {
        hash: '#/harian',
        label: 'Harian',
        match: '#/harian',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>',
    },
    {
        hash: '#/cat',
        label: 'Tryout',
        match: '#/cat',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h5"/></svg>',
    },
    {
        hash: '#/riwayat',
        label: 'Riwayat',
        match: '#/riwayat',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>',
    },
];

function closeProfileDropdown() {
    const menu = document.getElementById('td-profile-dropdown');
    const trig = document.getElementById('td-profile-trigger');
    if (menu) menu.classList.remove('open');
    if (trig) trig.setAttribute('aria-expanded', 'false');
}

function bindGlobalDropdownEvents() {
    if (dropdownDocBound) return;
    dropdownDocBound = true;
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#td-header-right')) {
            closeProfileDropdown();
        }
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeProfileDropdown();
    });
}

function renderNav(currentHash) {
    bindGlobalDropdownEvents();
    const token = getToken();
    const isExam = currentHash.startsWith('#/ujian/');

    if (!token) {
        navEl.innerHTML = '';
        if (bottomNavEl) bottomNavEl.style.display = 'none';
        if (shellEl) shellEl.classList.remove('has-bottom-nav');
        headerRightEl.innerHTML = `
            <a href="#/login" class="td-nav-link ${currentHash === '#/login' ? 'active' : ''}">Masuk</a>
            <a href="#/register" class="td-btn td-btn-primary td-btn-sm">Daftar Gratis</a>
        `;
        return;
    }

    // Desktop center nav (6 core study destinations)
    navEl.innerHTML = DESKTOP_NAV_ITEMS.map((item) => {
        const isActive = currentHash === item.match || currentHash.startsWith(item.match + '/');
        return `<a href="${item.hash}" class="td-nav-link ${isActive ? 'active' : ''}">${escapeHtml(item.label)}</a>`;
    }).join('');

    // Right-side Profile Dropdown (Profil, Akses VIP Gratis, Komunitas, Keluar + Peringkat on mobile)
    const user = getStoredUser() || {};
    const firstName = String(user.name || 'Akun').trim().split(/\s+/)[0] || 'Akun';
    const initials = getInitials(user.name || 'MC');

    headerRightEl.innerHTML = `
        <button type="button" id="td-profile-trigger" class="td-profile-trigger" aria-haspopup="true" aria-expanded="false">
            <span class="td-avatar-circle">${escapeHtml(initials)}</span>
            <span class="td-profile-name">${escapeHtml(firstName)}</span>
            <span aria-hidden="true" style="font-size: 0.7rem;">▾</span>
        </button>
        <div id="td-profile-dropdown" class="td-dropdown-menu" role="menu">
            <div class="td-dropdown-head">
                <div style="font-weight: 700; color: var(--td-navy); font-size: 0.875rem;">${escapeHtml(user.name || 'Pejuang CASN')}</div>
                <div class="td-text-muted" style="font-size: 0.75rem; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(user.email || '')}</div>
                <span class="td-badge td-badge-success td-mt-1">VIP Nonprofit Aktif</span>
            </div>
            <a href="#/peringkat" class="td-dropdown-item td-dropdown-only-mobile" role="menuitem">
                <span>Peringkat Nasional</span>
                <span class="td-badge td-badge-navy">BKN</span>
            </a>
            <a href="#/profil" class="td-dropdown-item" role="menuitem">
                <span>Profil & Privasi</span>
            </a>
            <a href="#/akses-penuh" class="td-dropdown-item" role="menuitem">
                <span>Akses VIP Gratis</span>
                <span class="td-badge td-badge-success">Gratis</span>
            </a>
            <a href="#/komunitas" class="td-dropdown-item" role="menuitem">
                <span>Komunitas</span>
                <span class="td-badge td-badge-warning">Segera</span>
            </a>
            <div class="td-dropdown-divider"></div>
            <button type="button" id="td-logout-btn" class="td-dropdown-item danger" role="menuitem">
                <span>Keluar</span>
            </button>
        </div>
    `;

    const triggerBtn = document.getElementById('td-profile-trigger');
    const dropdownEl = document.getElementById('td-profile-dropdown');
    triggerBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = dropdownEl.classList.toggle('open');
        triggerBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });

    dropdownEl?.querySelectorAll('a.td-dropdown-item').forEach((link) => {
        link.addEventListener('click', () => closeProfileDropdown());
    });

    document.getElementById('td-logout-btn')?.addEventListener('click', async () => {
        closeProfileDropdown();
        try {
            await apiRequest('/auth/logout', { method: 'POST' }, false);
        } catch {
            // Ignore logout errors
        }
        clearAuthSession();
        showFlash('success', 'Anda telah keluar dari sesi.');
        window.location.hash = '#/login';
    });

    // Mobile Bottom Navigation Bar (5 core study destinations)
    if (bottomNavEl && !isExam) {
        bottomNavEl.innerHTML = MOBILE_BOTTOM_ITEMS.map((item) => {
            const isActive = currentHash === item.match || currentHash.startsWith(item.match + '/');
            return `
                <a href="${item.hash}" class="td-bottom-tab ${isActive ? 'active' : ''}">
                    ${item.icon}
                    <span>${escapeHtml(item.label)}</span>
                </a>
            `;
        }).join('');
        bottomNavEl.style.display = '';
        if (shellEl) shellEl.classList.add('has-bottom-nav');
    } else if (bottomNavEl) {
        bottomNavEl.style.display = 'none';
        if (shellEl) shellEl.classList.remove('has-bottom-nav');
    }
}

async function startExamBySlug(slug) {
    try {
        const session = await apiRequest(`/assessments/${encodeURIComponent(slug)}/attempts`, {
            method: 'POST',
        });
        window.location.hash = `#/ujian/${session.uuid}`;
    } catch (err) {
        showFlash('error', err.message);
    }
}

/* ---------------- VIEWS ---------------- */

function renderLoginView() {
    rootEl.innerHTML = `
        <div class="td-container">
            <div class="td-card td-auth-box">
                <span class="td-badge td-badge-navy td-mb-2">100% Nonprofit • Akses Tanpa Batas</span>
                <h1 class="td-card-title" style="font-size: 1.375rem; margin-bottom: 6px;">Masuk ke mauCASN.com</h1>
                <p class="td-text-muted td-mb-3">Latihan Kuis Harian SKD & Simulasi CAT 110 Soal Standar BKN.</p>
                <form id="login-form">
                    <div class="td-mb-2">
                        <label class="td-label" for="login-email">Email</label>
                        <input id="login-email" type="email" class="td-input" required placeholder="nama@email.com">
                    </div>
                    <div class="td-mb-3">
                        <label class="td-label" for="login-password">Password</label>
                        <input id="login-password" type="password" class="td-input" required placeholder="Minimal 6 karakter">
                    </div>
                    <button type="submit" class="td-btn td-btn-navy" style="width: 100%;">Masuk Sekarang</button>
                </form>
                <p class="td-text-muted td-mt-2" style="text-align: center;">
                    Belum punya akun? <a href="#/register" style="color: var(--td-crimson); font-weight: 700;">Daftar Gratis</a>
                </p>
            </div>
        </div>
    `;
    document.getElementById('login-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        try {
            const data = await apiRequest('/auth/login', {
                method: 'POST',
                body: { email, password },
            });
            setAuthSession(data.token, data.user);
            showFlash('success', `Selamat datang kembali, ${data.user.name}!`);
            window.location.hash = '#/dashboard';
        } catch (err) {
            showFlash('error', err.message);
        }
    });
}

function renderRegisterView() {
    rootEl.innerHTML = `
        <div class="td-container">
            <div class="td-card td-auth-box">
                <span class="td-badge td-badge-success td-mb-2">Akses Penuh Gratis Selamanya (V1)</span>
                <h1 class="td-card-title" style="font-size: 1.375rem; margin-bottom: 6px;">Buat Akun Pejuang CASN</h1>
                <p class="td-text-muted td-mb-3">Semua fitur latihan, pembahasan 110 soal, dan peringkat terbuka gratis.</p>
                <form id="register-form">
                    <div class="td-mb-2">
                        <label class="td-label" for="reg-name">Nama Lengkap</label>
                        <input id="reg-name" type="text" class="td-input" required minlength="2" placeholder="Nama lengkap Anda">
                    </div>
                    <div class="td-mb-2">
                        <label class="td-label" for="reg-email">Email</label>
                        <input id="reg-email" type="email" class="td-input" required placeholder="nama@email.com">
                    </div>
                    <div class="td-mb-3">
                        <label class="td-label" for="reg-password">Password</label>
                        <input id="reg-password" type="password" class="td-input" required minlength="6" placeholder="Minimal 6 karakter">
                    </div>
                    <button type="submit" class="td-btn td-btn-primary" style="width: 100%;">Daftar & Mulai Latihan</button>
                </form>
                <p class="td-text-muted td-mt-2" style="text-align: center;">
                    Sudah punya akun? <a href="#/login" style="color: var(--td-navy); font-weight: 700;">Masuk di sini</a>
                </p>
            </div>
        </div>
    `;
    document.getElementById('register-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('reg-name').value.trim();
        const email = document.getElementById('reg-email').value.trim();
        const password = document.getElementById('reg-password').value;
        try {
            const data = await apiRequest('/auth/register', {
                method: 'POST',
                body: { name, email, password },
            });
            setAuthSession(data.token, data.user);
            showFlash('success', 'Akun berhasil dibuat! Selamat belajar.');
            window.location.hash = '#/dashboard';
        } catch (err) {
            showFlash('error', err.message);
        }
    });
}

async function renderDashboardView() {
    rootEl.innerHTML = `<div class="td-container"><div class="td-card">Memuat ringkasan belajar...</div></div>`;
    try {
        const data = await apiRequest('/dashboard');
        const user = getStoredUser();
        const dq = data.today_daily_quiz;
        let dqActionHtml = `<a href="#/harian" class="td-btn td-btn-primary">Buka Tes Harian</a>`;
        if (dq) {
            if (dq.active_attempt_uuid) {
                dqActionHtml = `<a href="#/ujian/${dq.active_attempt_uuid}" class="td-btn td-btn-primary">Lanjutkan Kuis Hari Ini</a>`;
            } else if (dq.last_completed_uuid) {
                dqActionHtml = `<a href="#/pembahasan/${dq.last_completed_uuid}" class="td-btn td-btn-outline" style="background: rgba(255,255,255,0.12); color: #fff; border-color: rgba(255,255,255,0.3);">Lihat Pembahasan Hari Ini (${dq.official_score ?? 0})</a>`;
            } else {
                dqActionHtml = `<button type="button" data-start-slug="${escapeHtml(dq.slug)}" class="td-btn td-btn-primary">Kerjakan Kuis Harian Sekarang</button>`;
            }
        }

        const skdRow = (label, r, maxVal) => `
            <div class="td-skd-row">
                <div class="td-flex-between" style="font-size: 0.875rem;">
                    <strong>${label}</strong>
                    <span class="td-num">Rata-rata <strong>${r.avg_score}</strong> / PG ${r.passing_grade} (Maks ${maxVal})</span>
                </div>
                <div class="td-progress-track">
                    <div class="td-progress-fill ${r.avg_score >= r.passing_grade ? 'success' : ''}" style="width: ${r.ready_percent}%;"></div>
                </div>
            </div>
        `;

        const recentRows = (data.recent_attempts || []).map((a) => `
            <tr>
                <td data-label="Paket">
                    <div style="text-align: inherit;">
                        <strong>${escapeHtml(a.assessment_title)}</strong>
                        <div class="td-text-muted" style="font-size: 0.75rem;">
                            ${a.mode === 'daily_quiz' ? 'Kuis Harian' : 'Tryout CAT'} • ${a.is_official_ranking ? 'Resmi #1' : 'Re-test'}
                        </div>
                    </div>
                </td>
                <td data-label="Skor" class="td-num"><strong>${a.score_total}</strong> / ${a.max_score}</td>
                <td data-label="Status">
                    <span class="td-badge ${a.passed_pg ? 'td-badge-success' : 'td-badge-crimson'}">
                        ${a.passed_pg ? 'Lulus PG' : 'Belum Lulus'}
                    </span>
                </td>
                <td data-label="Selesai" class="td-text-muted">${formatDateID(a.completed_at)}</td>
                <td data-label="" class="td-mobile-actions">
                    <a href="#/pembahasan/${a.uuid}" class="td-btn td-btn-outline td-btn-sm">Pembahasan</a>
                </td>
            </tr>
        `).join('');

        rootEl.innerHTML = `
            <div class="td-container">
                <div class="td-hero td-mb-3">
                    <div>
                        <div class="td-hero-eyebrow">★ AKSES VIP NONPROFIT • TANPA BATAS KUOTA</div>
                        <h1 class="td-hero-title">Halo, ${escapeHtml(user?.name || 'Pejuang CASN')}!</h1>
                        <p class="td-hero-desc">
                            Latihan konsisten setiap hari dengan Kuis Harian 10 soal dan Simulasi CAT 110 soal berstandar Passing Grade BKN.
                        </p>
                    </div>
                    <div class="td-hero-actions">
                        ${dqActionHtml}
                        <a href="#/cat" class="td-btn td-btn-outline" style="background: #fff; color: var(--td-navy);">Simulasi Tryout CAT 110 Soal</a>
                    </div>
                </div>

                <div class="td-grid-4 td-mb-3">
                    <div class="td-kpi-card">
                        <div class="td-kpi-label">Total Sesi Selesai</div>
                        <div class="td-kpi-value">${data.total_completed}</div>
                        <div class="td-kpi-sub">${data.total_tryouts} Tryout CAT • ${data.total_daily_quizzes} Kuis Harian</div>
                    </div>
                    <div class="td-kpi-card">
                        <div class="td-kpi-label">Rata-Rata Skor CAT</div>
                        <div class="td-kpi-value">${data.avg_tryout_score}</div>
                        <div class="td-kpi-sub">Dari skor maksimum 550</div>
                    </div>
                    <div class="td-kpi-card">
                        <div class="td-kpi-label">Skor CAT Tertinggi</div>
                        <div class="td-kpi-value">${data.highest_tryout_score}</div>
                        <div class="td-kpi-sub">${data.passed_count} sesi lulus ambang batas</div>
                    </div>
                    <div class="td-kpi-card">
                        <div class="td-kpi-label">Progres Materi HOTS</div>
                        <div class="td-kpi-value">${data.material_percent}%</div>
                        <div class="td-kpi-sub">${data.material_completed} / ${data.material_total} topik selesai</div>
                    </div>
                </div>

                <div class="td-grid-main td-mb-3">
                    <div class="td-card">
                        <div class="td-card-header">
                            <div>
                                <h2 class="td-card-title">Analisis Kesiapan Subtes SKD (Tryout CAT)</h2>
                                <p class="td-card-subtitle">Perbandingan rata-rata skor subtes Anda terhadap Passing Grade resmi BKN</p>
                            </div>
                        </div>
                        ${skdRow('TWK (Tes Wawasan Kebangsaan)', data.readiness_twk, 150)}
                        ${skdRow('TIU (Tes Intelegensi Umum)', data.readiness_tiu, 175)}
                        ${skdRow('TKP (Tes Karakteristik Pribadi)', data.readiness_tkp, 225)}
                    </div>

                    <div class="td-card">
                        <div class="td-card-header">
                            <h2 class="td-card-title">Status Akun & Akses</h2>
                            <span class="td-badge td-badge-success">AKTIF</span>
                        </div>
                        <p style="margin-top: 0; font-size: 0.875rem;">
                            Mode <strong>Nonprofit V1 (Setara Pejuang VIP)</strong> aktif untuk akun Anda:
                        </p>
                        <ul class="td-text-muted" style="padding-left: 18px; margin-bottom: 16px;">
                            <li>Kuota Kuis Harian & Re-test tanpa batas</li>
                            <li>Pembahasan lengkap seluruh soal (1–110)</li>
                            <li>Peringkat Nasional berstandar tie-breaker BKN</li>
                        </ul>
                        <a href="#/materi" class="td-btn td-btn-navy td-btn-sm" style="width: 100%;">Lanjutkan Baca Materi HOTS</a>
                    </div>
                </div>

                <div class="td-card">
                    <div class="td-card-header">
                        <h2 class="td-card-title">5 Riwayat Latihan Terbaru</h2>
                        <a href="#/riwayat" class="td-btn td-btn-outline td-btn-sm">Lihat Semua Riwayat</a>
                    </div>
                    ${recentRows
                        ? `<div class="td-table-wrap">
                            <table class="td-table td-table-cards">
                                <thead>
                                    <tr>
                                        <th>Paket Latihan</th>
                                        <th>Skor</th>
                                        <th>Status</th>
                                        <th>Selesai</th>
                                        <th>Aksi</th>
                                    </tr>
                                </thead>
                                <tbody>${recentRows}</tbody>
                            </table>
                           </div>`
                        : `<p class="td-text-muted">Belum ada riwayat ujian yang selesai. Yuk mulai Kuis Harian atau Tryout CAT pertama Anda!</p>`
                    }
                </div>
            </div>
        `;

        rootEl.querySelectorAll('[data-start-slug]').forEach((btn) => {
            btn.addEventListener('click', () => startExamBySlug(btn.getAttribute('data-start-slug')));
        });
    } catch (err) {
        rootEl.innerHTML = `<div class="td-container"><div class="td-alert td-alert-error">${escapeHtml(err.message)}</div></div>`;
    }
}

async function renderDailyQuizView() {
    rootEl.innerHTML = `<div class="td-container"><div class="td-card">Memuat Kuis Harian SKD...</div></div>`;
    try {
        const dq = await apiRequest('/daily-quiz/today');
        rootEl.innerHTML = `
            <div class="td-container">
                <div class="td-card" style="max-width: 720px; margin: 0 auto;">
                    <div class="td-flex-between td-mb-2">
                        <span class="td-badge td-badge-crimson">RESET HARIAN 00:00 WIB</span>
                        <span class="td-badge td-badge-navy">${dq.question_count} Soal • ${Math.round(dq.duration_seconds / 60)} Menit</span>
                    </div>
                    <h1 class="td-card-title" style="font-size: 1.375rem;">${escapeHtml(dq.title)}</h1>
                    <p class="td-text-muted td-mt-1 td-mb-3">
                        Latihan harian ringkas mencakup kombinasi soal TWK, TIU, dan TKP. Percobaan pertama Anda hari ini akan dicatat pada Peringkat Harian, dan Anda tetap bebas mengulang (re-test) sebagai latihan mandiri.
                    </p>

                    ${dq.official_score !== undefined && dq.official_score !== null ? `
                        <div class="td-alert td-alert-success">
                            Anda sudah menyelesaikan kuis hari ini dengan skor resmi <strong>${dq.official_score}</strong> (${dq.attempt_count}x pengerjaan).
                        </div>
                    ` : ''}

                    <div class="td-flex-center">
                        ${dq.active_attempt_uuid
                            ? `<a href="#/ujian/${dq.active_attempt_uuid}" class="td-btn td-btn-primary">Lanjutkan Sesi Aktif</a>`
                            : `<button type="button" id="btn-start-daily" class="td-btn td-btn-primary">${dq.attempt_count > 0 ? 'Ulangi sebagai Latihan (Re-Test)' : 'Mulai Kuis Harian Sekarang'}</button>`
                        }
                        ${dq.last_completed_uuid ? `<a href="#/pembahasan/${dq.last_completed_uuid}" class="td-btn td-btn-navy">Lihat Pembahasan Terakhir</a>` : ''}
                        <a href="#/peringkat/${encodeURIComponent(dq.slug)}" class="td-btn td-btn-outline">Peringkat Hari Ini</a>
                    </div>
                </div>
            </div>
        `;
        document.getElementById('btn-start-daily')?.addEventListener('click', () => startExamBySlug(dq.slug));
    } catch (err) {
        rootEl.innerHTML = `<div class="td-container"><div class="td-alert td-alert-error">${escapeHtml(err.message)}</div></div>`;
    }
}

async function renderCatCatalogView() {
    rootEl.innerHTML = `<div class="td-container"><div class="td-card">Memuat katalog Tryout CAT...</div></div>`;
    try {
        const list = await apiRequest('/tryouts');
        const cardsHtml = (list || []).map((t) => `
            <div class="td-card">
                <div class="td-flex-between td-mb-2">
                    <span class="td-badge td-badge-navy">${t.question_count} Soal • ${Math.round(t.duration_seconds / 60)} Menit</span>
                    <span class="td-badge td-badge-success">Pembahasan Gratis</span>
                </div>
                <h2 class="td-card-title" style="font-size: 1.0625rem;">${escapeHtml(t.title)}</h2>
                <p class="td-text-muted td-mt-1 td-mb-2">
                    Passing Grade BKN: TWK <strong>${t.pg_twk}</strong> • TIU <strong>${t.pg_tiu}</strong> • TKP <strong>${t.pg_tkp}</strong>
                </p>
                ${t.official_score !== undefined && t.official_score !== null ? `
                    <div class="td-mb-2" style="font-size: 0.8125rem;">
                        Skor Resmi #1: <strong class="td-num">${t.official_score} / ${t.question_count * 5}</strong>
                        <span class="td-badge ${t.official_passed_pg ? 'td-badge-success' : 'td-badge-crimson'}" style="margin-left: 6px;">
                            ${t.official_passed_pg ? 'Lulus PG' : 'Belum Lulus'}
                        </span>
                    </div>
                ` : `<div class="td-mb-2 td-text-muted" style="font-size: 0.8125rem;">Belum pernah dikerjakan</div>`}

                <div class="td-flex-center td-mt-2">
                    ${t.active_attempt_uuid
                        ? `<a href="#/ujian/${t.active_attempt_uuid}" class="td-btn td-btn-primary td-btn-sm">Lanjutkan Ujian</a>`
                        : `<button type="button" data-start-tryout="${escapeHtml(t.slug)}" class="td-btn td-btn-primary td-btn-sm">${t.attempt_count > 0 ? 'Ulangi (Re-Test)' : 'Mulai Tryout CAT'}</button>`
                    }
                    ${t.last_completed_uuid ? `<a href="#/pembahasan/${t.last_completed_uuid}" class="td-btn td-btn-navy td-btn-sm">Pembahasan</a>` : ''}
                    <a href="#/peringkat/${encodeURIComponent(t.slug)}" class="td-btn td-btn-outline td-btn-sm">Peringkat</a>
                </div>
            </div>
        `).join('');

        rootEl.innerHTML = `
            <div class="td-container">
                <div class="td-flex-between td-mb-3">
                    <div>
                        <h1 class="td-card-title" style="font-size: 1.375rem;">Katalog Simulasi Tryout CAT SKD (${(list || []).length} Paket)</h1>
                        <p class="td-card-subtitle">Timer otoritatif server, autosave tahan gangguan koneksi, & penilaian resmi BKN</p>
                    </div>
                </div>
                ${cardsHtml
                    ? `<div class="td-grid-2">${cardsHtml}</div>`
                    : `<div class="td-card"><p class="td-text-muted">Belum ada paket Tryout CAT tersedia. Admin dapat mengimpor soal melalui CLI <code>go run . artisan import:questions &lt;file.json&gt;</code>.</p></div>`
                }
            </div>
        `;

        rootEl.querySelectorAll('[data-start-tryout]').forEach((btn) => {
            btn.addEventListener('click', () => startExamBySlug(btn.getAttribute('data-start-tryout')));
        });
    } catch (err) {
        rootEl.innerHTML = `<div class="td-container"><div class="td-alert td-alert-error">${escapeHtml(err.message)}</div></div>`;
    }
}

async function renderReviewView(attemptUUID) {
    rootEl.innerHTML = `<div class="td-container"><div class="td-card">Memuat hasil & pembahasan lengkap...</div></div>`;
    try {
        const data = await apiRequest(`/attempts/${encodeURIComponent(attemptUUID)}/review`);
        const s = data.summary;
        const allQuestions = data.questions || [];
        let currentIdx = 0;
        let onlyWrongOrEmpty = false;
        let drawerOpen = false;

        function getFilteredIndices() {
            if (!onlyWrongOrEmpty) return allQuestions.map((_, i) => i);
            return allQuestions
                .map((q, i) => ({ q, i }))
                .filter(({ q }) => !q.selected_option || q.score_awarded < q.max_score)
                .map(({ i }) => i);
        }

        function render() {
            const filtered = getFilteredIndices();
            if (filtered.length > 0 && !filtered.includes(currentIdx)) {
                currentIdx = filtered[0];
            }
            const q = allQuestions[currentIdx];

            const gridHtml = filtered.map((idx) => {
                const item = allQuestions[idx];
                const isPerfect = item.selected_option && item.score_awarded === item.max_score;
                const cls = [
                    'td-q-btn',
                    idx === currentIdx ? 'current' : '',
                    !item.selected_option ? '' : (isPerfect ? 'answered' : 'wrong'),
                ].filter(Boolean).join(' ');
                return `<button type="button" class="${cls}" data-rev-idx="${idx}">${item.seq_no}</button>`;
            }).join('');

            let detailHtml = `<p class="td-text-muted">Tidak ada soal yang salah atau kosong.</p>`;
            if (q) {
                const qImgs = (q.question_images || [])
                    .map((src) => `<img src="${escapeHtml(src)}" alt="Gambar soal" class="td-q-img" loading="lazy">`)
                    .join('');
                const eImgs = (q.explanation_images || [])
                    .map((src) => `<img src="${escapeHtml(src)}" alt="Gambar pembahasan" class="td-q-img" loading="lazy">`)
                    .join('');

                const optsHtml = (q.options || []).map((opt) => {
                    const isUserPick = q.selected_option === opt.key;
                    const isBest = q.best_option === opt.key;
                    let cls = 'td-option-label';
                    if (isBest) cls += ' review-correct';
                    else if (isUserPick && !isBest) cls += ' review-wrong';

                    const oImgs = (opt.images || [])
                        .map((src) => `<img src="${escapeHtml(src)}" alt="Opsi ${escapeHtml(opt.key)}" class="td-opt-img" loading="lazy">`)
                        .join('');
                    const showText = !(oImgs && opt.text === opt.key);

                    return `
                        <div class="${cls}" style="cursor: default;">
                            <span class="td-option-key">${escapeHtml(opt.key)}</span>
                            <div style="flex: 1; min-width: 0;">
                                <div class="td-flex-between">
                                    <span>${showText ? renderSafeRichText(opt.text) : ''}</span>
                                    <span class="td-badge ${opt.score_weight === 5 ? 'td-badge-success' : 'td-badge-muted'}">
                                        +${opt.score_weight} poin ${isUserPick ? '• Pilihan Anda' : ''}
                                    </span>
                                </div>
                                ${oImgs}
                            </div>
                        </div>
                    `;
                }).join('');

                const posInFiltered = filtered.indexOf(currentIdx);
                const prevFilteredIdx = posInFiltered > 0 ? filtered[posInFiltered - 1] : -1;
                const nextFilteredIdx = posInFiltered >= 0 && posInFiltered < filtered.length - 1 ? filtered[posInFiltered + 1] : -1;

                detailHtml = `
                    <div class="td-card-header">
                        <div class="td-flex-center">
                            <span class="td-badge td-badge-navy">No. ${q.seq_no}</span>
                            <span class="td-badge td-badge-crimson">${escapeHtml(q.subtest)}</span>
                            <span class="td-badge ${q.score_awarded === q.max_score ? 'td-badge-success' : 'td-badge-warning'}">
                                +${q.score_awarded} / ${q.max_score}
                            </span>
                        </div>
                        <div class="td-flex-center">
                            <button type="button" id="rev-drawer-btn" class="td-btn td-btn-outline td-btn-sm td-drawer-toggle-btn" style="color: var(--td-navy); border-color: var(--td-border);">
                                Daftar Soal (${filtered.length})
                            </button>
                            <button type="button" id="rev-report-q-btn" class="td-btn td-btn-outline td-btn-sm" style="color: var(--td-crimson); border-color: #FECACA;">
                                ⚠ Lapor Bug
                            </button>
                        </div>
                    </div>
                    <div style="margin-bottom: 14px;">${renderSafeRichText(q.question_text)}</div>
                    ${qImgs}
                    <div class="td-mt-2">${optsHtml}</div>
                    <div class="td-card td-mt-3" style="background: var(--td-surface-alt);">
                        <h4 class="td-card-title" style="margin-bottom: 8px;">Pembahasan Lengkap (Kunci Terbaik: Opsi ${escapeHtml(q.best_option)})</h4>
                        <div style="font-size: 0.9rem;">${renderSafeRichText(q.explanation_text || 'Pembahasan belum tersedia.')}</div>
                        ${eImgs}
                    </div>
                    <div class="td-flex-between td-mt-2" style="padding-top: 14px; border-top: 1px solid var(--td-border);">
                        <button type="button" id="rev-prev-btn" class="td-btn td-btn-outline td-btn-sm" ${prevFilteredIdx < 0 ? 'disabled' : ''}>← Sebelumnya</button>
                        <button type="button" id="rev-next-btn" class="td-btn td-btn-navy td-btn-sm" ${nextFilteredIdx < 0 ? 'disabled' : ''}>Selanjutnya →</button>
                    </div>
                `;
            }

            rootEl.innerHTML = `
                <div class="td-container">
                    <div class="td-card td-mb-3">
                        <div class="td-flex-between">
                            <div>
                                <div class="td-flex-center td-mb-1">
                                    <span class="td-badge ${s.passed_pg ? 'td-badge-success' : 'td-badge-crimson'}">
                                        ${s.passed_pg ? 'LULUS PASSING GRADE' : 'BELUM LULUS PASSING GRADE'}
                                    </span>
                                    <span class="td-badge td-badge-navy">
                                        ${s.is_official_ranking ? 'Percobaan Resmi #1' : 'Latihan Re-Test'}
                                    </span>
                                </div>
                                <h1 class="td-card-title" style="font-size: 1.25rem;">${escapeHtml(s.assessment_title)}</h1>
                                <p class="td-card-subtitle">Durasi: ${formatDuration(s.duration_used_seconds)} • Selesai: ${formatDateID(s.completed_at)}</p>
                            </div>
                            <div class="td-flex-center">
                                <div style="text-align: right; margin-right: 8px;">
                                    <div class="td-text-muted" style="font-size: 0.75rem;">SKOR TOTAL</div>
                                    <div class="td-num" style="font-size: 1.75rem; font-weight: 800; color: var(--td-navy); line-height: 1;">
                                        ${s.score_total} <span style="font-size: 0.95rem; color: var(--td-muted);">/ ${s.max_score}</span>
                                    </div>
                                </div>
                                <a href="#/peringkat/${encodeURIComponent(s.assessment_slug)}" class="td-btn td-btn-navy td-btn-sm">Peringkat</a>
                                <button type="button" id="rev-retest-btn" class="td-btn td-btn-primary td-btn-sm">Ulangi</button>
                            </div>
                        </div>
                        ${s.mode === 'cat_tryout' ? `
                            <div class="td-grid-3 td-mt-2" style="padding-top: 12px; border-top: 1px solid var(--td-border);">
                                <div>TWK: <strong class="td-num">${s.score_twk}</strong> / PG ${s.pg_twk} <span class="td-badge ${s.score_twk >= s.pg_twk ? 'td-badge-success' : 'td-badge-crimson'}">${s.score_twk >= s.pg_twk ? 'Lulus' : 'Kurang'}</span></div>
                                <div>TIU: <strong class="td-num">${s.score_tiu}</strong> / PG ${s.pg_tiu} <span class="td-badge ${s.score_tiu >= s.pg_tiu ? 'td-badge-success' : 'td-badge-crimson'}">${s.score_tiu >= s.pg_tiu ? 'Lulus' : 'Kurang'}</span></div>
                                <div>TKP: <strong class="td-num">${s.score_tkp}</strong> / PG ${s.pg_tkp} <span class="td-badge ${s.score_tkp >= s.pg_tkp ? 'td-badge-success' : 'td-badge-crimson'}">${s.score_tkp >= s.pg_tkp ? 'Lulus' : 'Kurang'}</span></div>
                            </div>
                        ` : ''}
                    </div>

                    <div class="td-cat-shell">
                        <div class="td-card">${detailHtml}</div>
                        <div id="rev-drawer-wrap" class="td-cat-sidebar-desktop ${drawerOpen ? 'drawer-open' : ''}">
                            <div class="td-card td-card-inner-drawer">
                                <div class="td-card-header">
                                    <h3 class="td-card-title">Daftar Soal</h3>
                                    <div class="td-flex-center">
                                        <label style="font-size: 0.8125rem; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;">
                                            <input type="checkbox" id="rev-filter-wrong" ${onlyWrongOrEmpty ? 'checked' : ''}>
                                            Salah/Kosong
                                        </label>
                                        ${drawerOpen ? `<button type="button" id="rev-drawer-close" class="td-btn td-btn-outline td-btn-sm">Tutup</button>` : ''}
                                    </div>
                                </div>
                                <div class="td-nav-grid">${gridHtml}</div>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            document.getElementById('rev-filter-wrong')?.addEventListener('change', (e) => {
                onlyWrongOrEmpty = e.target.checked;
                render();
            });
            document.getElementById('rev-retest-btn')?.addEventListener('click', () => startExamBySlug(s.assessment_slug));
            document.getElementById('rev-drawer-btn')?.addEventListener('click', () => {
                drawerOpen = true;
                render();
            });
            document.getElementById('rev-drawer-close')?.addEventListener('click', () => {
                drawerOpen = false;
                render();
            });
            document.getElementById('rev-drawer-wrap')?.addEventListener('click', (e) => {
                if (drawerOpen && e.target.id === 'rev-drawer-wrap') {
                    drawerOpen = false;
                    render();
                }
            });
            document.getElementById('rev-prev-btn')?.addEventListener('click', () => {
                const pos = filtered.indexOf(currentIdx);
                if (pos > 0) {
                    currentIdx = filtered[pos - 1];
                    render();
                }
            });
            document.getElementById('rev-next-btn')?.addEventListener('click', () => {
                const pos = filtered.indexOf(currentIdx);
                if (pos >= 0 && pos < filtered.length - 1) {
                    currentIdx = filtered[pos + 1];
                    render();
                }
            });
            document.getElementById('rev-report-q-btn')?.addEventListener('click', () => {
                if (!q) return;
                openQuestionReportModal({
                    questionId: q.id,
                    seqNo: q.seq_no,
                    attemptUUID,
                    onSuccess: () => showFlash('success', `Laporan untuk Soal No. ${q.seq_no} berhasil dikirim. Terima kasih!`),
                });
            });
            rootEl.querySelectorAll('[data-rev-idx]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    currentIdx = Number(btn.getAttribute('data-rev-idx'));
                    drawerOpen = false;
                    render();
                });
            });
        }

        render();
    } catch (err) {
        rootEl.innerHTML = `<div class="td-container"><div class="td-alert td-alert-error">${escapeHtml(err.message)}</div></div>`;
    }
}

async function renderHistoryView() {
    rootEl.innerHTML = `<div class="td-container"><div class="td-card">Memuat riwayat ujian & re-test...</div></div>`;
    let modeFilter = '';
    let officialFilter = '';

    async function loadAndRender() {
        const qs = new URLSearchParams({ per_page: '50' });
        if (modeFilter) qs.set('mode', modeFilter);
        if (officialFilter) qs.set('official', officialFilter);
        const res = await apiRequest(`/history?${qs.toString()}`);

        const rowsHtml = (res.items || []).map((a) => `
            <tr>
                <td data-label="Paket">
                    <div>
                        <strong>${escapeHtml(a.assessment_title)}</strong>
                        <div class="td-text-muted" style="font-size: 0.75rem;">${a.mode === 'daily_quiz' ? 'Kuis Harian' : 'Tryout CAT'}</div>
                    </div>
                </td>
                <td data-label="Tipe Sesi">
                    <span class="td-badge ${a.is_official_ranking ? 'td-badge-navy' : 'td-badge-muted'}">
                        ${a.is_official_ranking ? 'Resmi #1' : 'Re-Test'}
                    </span>
                </td>
                <td data-label="Rincian" class="td-num">TWK ${a.score_twk} • TIU ${a.score_tiu} • TKP ${a.score_tkp}</td>
                <td data-label="Total" class="td-num"><strong>${a.score_total}</strong> / ${a.max_score}</td>
                <td data-label="Status"><span class="td-badge ${a.passed_pg ? 'td-badge-success' : 'td-badge-crimson'}">${a.passed_pg ? 'Lulus PG' : 'Belum Lulus'}</span></td>
                <td data-label="Selesai" class="td-text-muted">${formatDateID(a.completed_at)}</td>
                <td data-label="" class="td-flex-center td-mobile-actions">
                    <a href="#/pembahasan/${a.uuid}" class="td-btn td-btn-navy td-btn-sm">Pembahasan</a>
                    <button type="button" data-retest-slug="${escapeHtml(a.assessment_slug)}" class="td-btn td-btn-outline td-btn-sm">Ulangi</button>
                </td>
            </tr>
        `).join('');

        rootEl.innerHTML = `
            <div class="td-container">
                <div class="td-card">
                    <div class="td-card-header">
                        <div>
                            <h1 class="td-card-title" style="font-size: 1.25rem;">Riwayat Ujian & Latihan Mandiri (Re-Test)</h1>
                            <p class="td-card-subtitle">Total ${res.total} sesi selesai tersimpan di akun Anda</p>
                        </div>
                        <div class="td-filter-group">
                            <select id="hist-mode-sel" class="td-select" style="width: auto;">
                                <option value="" ${modeFilter === '' ? 'selected' : ''}>Semua Jenis</option>
                                <option value="cat_tryout" ${modeFilter === 'cat_tryout' ? 'selected' : ''}>Tryout CAT</option>
                                <option value="daily_quiz" ${modeFilter === 'daily_quiz' ? 'selected' : ''}>Kuis Harian</option>
                            </select>
                            <select id="hist-off-sel" class="td-select" style="width: auto;">
                                <option value="" ${officialFilter === '' ? 'selected' : ''}>Resmi + Re-Test</option>
                                <option value="true" ${officialFilter === 'true' ? 'selected' : ''}>Hanya Percobaan Resmi #1</option>
                                <option value="false" ${officialFilter === 'false' ? 'selected' : ''}>Hanya Latihan Re-Test</option>
                            </select>
                        </div>
                    </div>
                    ${rowsHtml
                        ? `<div class="td-table-wrap">
                            <table class="td-table td-table-cards">
                                <thead>
                                    <tr>
                                        <th>Paket</th>
                                        <th>Tipe Sesi</th>
                                        <th>Rincian Subtes</th>
                                        <th>Total</th>
                                        <th>Status</th>
                                        <th>Waktu Selesai</th>
                                        <th>Aksi</th>
                                    </tr>
                                </thead>
                                <tbody>${rowsHtml}</tbody>
                            </table>
                           </div>`
                        : `<p class="td-text-muted">Tidak ada riwayat untuk filter ini.</p>`
                    }
                </div>
            </div>
        `;

        document.getElementById('hist-mode-sel')?.addEventListener('change', (e) => {
            modeFilter = e.target.value;
            loadAndRender();
        });
        document.getElementById('hist-off-sel')?.addEventListener('change', (e) => {
            officialFilter = e.target.value;
            loadAndRender();
        });
        rootEl.querySelectorAll('[data-retest-slug]').forEach((btn) => {
            btn.addEventListener('click', () => startExamBySlug(btn.getAttribute('data-retest-slug')));
        });
    }

    try {
        await loadAndRender();
    } catch (err) {
        rootEl.innerHTML = `<div class="td-container"><div class="td-alert td-alert-error">${escapeHtml(err.message)}</div></div>`;
    }
}

async function renderLeaderboardView(targetSlug = '') {
    rootEl.innerHTML = `<div class="td-container"><div class="td-card">Memuat Peringkat Nasional...</div></div>`;
    try {
        const [tryouts, dailyQuiz] = await Promise.all([
            apiRequest('/tryouts'),
            apiRequest('/daily-quiz/today').catch(() => null),
        ]);
        const options = [];
        if (dailyQuiz) options.push(dailyQuiz);
        for (const t of (tryouts || [])) options.push(t);

        if (options.length === 0) {
            rootEl.innerHTML = `<div class="td-container"><div class="td-card"><p class="td-text-muted">Belum ada paket ujian untuk ditampilkan peringkatnya.</p></div></div>`;
            return;
        }

        const activeSlug = targetSlug || options[0].slug;
        const lb = await apiRequest(`/assessments/${encodeURIComponent(activeSlug)}/leaderboard`);

        const selectorOpts = options.map((o) =>
            `<option value="${escapeHtml(o.slug)}" ${o.slug === activeSlug ? 'selected' : ''}>${escapeHtml(o.title)}</option>`
        ).join('');

        const rowsHtml = (lb.entries || []).map((e) => `
            <tr style="${e.is_current_user ? 'background: var(--td-navy-soft); font-weight: 600;' : ''}">
                <td data-label="Rank" class="td-num"><strong>#${e.rank}</strong></td>
                <td data-label="Peserta">
                    <span>
                        ${escapeHtml(e.display_name)}
                        ${e.is_current_user ? `<span class="td-badge td-badge-navy" style="margin-left: 6px;">Anda</span>` : ''}
                    </span>
                </td>
                <td data-label="TWK" class="td-num">${e.score_twk}</td>
                <td data-label="TIU" class="td-num">${e.score_tiu}</td>
                <td data-label="TKP" class="td-num">${e.score_tkp}</td>
                <td data-label="Total" class="td-num"><strong>${e.score_total}</strong></td>
                <td data-label="Status PG"><span class="td-badge ${e.passed_pg ? 'td-badge-success' : 'td-badge-crimson'}">${e.passed_pg ? 'Lulus PG' : 'Belum Lulus'}</span></td>
                <td data-label="Durasi" class="td-num td-text-muted">${formatDuration(e.duration_used_seconds)}</td>
            </tr>
        `).join('');

        rootEl.innerHTML = `
            <div class="td-container">
                <div class="td-card">
                    <div class="td-card-header">
                        <div>
                            <h1 class="td-card-title" style="font-size: 1.25rem;">Peringkat Global Nasional (Standar Tie-Breaker BKN)</h1>
                            <p class="td-card-subtitle">Hanya menghitung percobaan pertama • Urutan: Lulus PG → Total → TKP → TIU → TWK → Tercepat</p>
                        </div>
                        <div class="td-filter-group">
                            <select id="lb-slug-select" class="td-select" style="max-width: 340px;">${selectorOpts}</select>
                        </div>
                    </div>

                    ${lb.my_rank ? `
                        <div class="td-alert td-alert-success">
                            Posisi Resmi Anda: <strong>Peringkat #${lb.my_rank.rank}</strong> dari ${lb.total_participants} peserta (Skor Total: <strong>${lb.my_rank.score_total}</strong>).
                        </div>
                    ` : `
                        <div class="td-alert" style="background: var(--td-surface-alt); border-color: var(--td-border);">
                            Anda belum menyelesaikan percobaan pertama pada paket ini.
                        </div>
                    `}

                    ${rowsHtml
                        ? `<div class="td-table-wrap">
                            <table class="td-table td-table-cards">
                                <thead>
                                    <tr>
                                        <th>Rank</th>
                                        <th>Peserta</th>
                                        <th>TWK</th>
                                        <th>TIU</th>
                                        <th>TKP</th>
                                        <th>Total</th>
                                        <th>Status PG</th>
                                        <th>Durasi</th>
                                    </tr>
                                </thead>
                                <tbody>${rowsHtml}</tbody>
                            </table>
                           </div>`
                        : `<p class="td-text-muted">Belum ada peserta yang menyelesaikan paket ini.</p>`
                    }
                </div>
            </div>
        `;

        document.getElementById('lb-slug-select')?.addEventListener('change', (e) => {
            window.location.hash = `#/peringkat/${encodeURIComponent(e.target.value)}`;
        });
    } catch (err) {
        rootEl.innerHTML = `<div class="td-container"><div class="td-alert td-alert-error">${escapeHtml(err.message)}</div></div>`;
    }
}

async function renderMaterialsListView() {
    rootEl.innerHTML = `<div class="td-container"><div class="td-card">Memuat modul Materi SKD HOTS...</div></div>`;
    try {
        const res = await apiRequest('/materials');
        const groups = {};
        for (const item of (res.items || [])) {
            if (!groups[item.subtest]) groups[item.subtest] = [];
            groups[item.subtest].push(item);
        }

        const labelMap = {
            INTRO: 'Pengantar & Strategi SKD',
            TWK: 'Tes Wawasan Kebangsaan (TWK HOTS)',
            TIU: 'Tes Intelegensi Umum (TIU)',
            TKP: 'Tes Karakteristik Pribadi (TKP)',
        };

        const sectionsHtml = ['INTRO', 'TWK', 'TIU', 'TKP']
            .filter((k) => groups[k]?.length)
            .map((k) => `
                <div class="td-card td-mb-2">
                    <h2 class="td-card-title td-mb-2">${escapeHtml(labelMap[k] || k)}</h2>
                    <div class="td-grid-2">
                        ${groups[k].map((m) => `
                            <a href="#/materi/${encodeURIComponent(m.slug)}" class="td-card" style="text-decoration: none; color: inherit; background: var(--td-canvas);">
                                <div class="td-flex-between td-mb-1">
                                    <span class="td-badge td-badge-navy">${escapeHtml(m.module_title)}</span>
                                    <span class="td-badge ${m.is_completed ? 'td-badge-success' : 'td-badge-muted'}">
                                        ${m.is_completed ? '✓ Selesai' : `${m.read_minutes} mnt baca`}
                                    </span>
                                </div>
                                <div style="font-weight: 700; color: var(--td-navy);">${escapeHtml(m.topic_title)}</div>
                            </a>
                        `).join('')}
                    </div>
                </div>
            `).join('');

        rootEl.innerHTML = `
            <div class="td-container">
                <div class="td-card td-mb-3">
                    <div class="td-flex-between">
                        <div>
                            <h1 class="td-card-title" style="font-size: 1.25rem;">Materi SKD CPNS HOTS</h1>
                            <p class="td-card-subtitle">Rangkuman konsep inti, rumus cepat, & jebakan soal TWK, TIU, TKP</p>
                        </div>
                        <span class="td-badge td-badge-success" style="font-size: 0.875rem; padding: 6px 14px;">
                            Progres: ${res.completed_topics} / ${res.total_topics} (${res.progress_percent}%)
                        </span>
                    </div>
                    <div class="td-progress-track td-mt-2">
                        <div class="td-progress-fill success" style="width: ${res.progress_percent}%;"></div>
                    </div>
                </div>
                ${sectionsHtml}
            </div>
        `;
    } catch (err) {
        rootEl.innerHTML = `<div class="td-container"><div class="td-alert td-alert-error">${escapeHtml(err.message)}</div></div>`;
    }
}

async function renderMaterialDetailView(slug) {
    rootEl.innerHTML = `<div class="td-container"><div class="td-card">Memuat topik materi...</div></div>`;
    try {
        const m = await apiRequest(`/materials/${encodeURIComponent(slug)}`);
        rootEl.innerHTML = `
            <div class="td-container">
                <div class="td-card" style="max-width: 840px; margin: 0 auto;">
                    <div class="td-flex-between td-mb-2">
                        <a href="#/materi" class="td-btn td-btn-outline td-btn-sm">← Daftar Materi</a>
                        <div class="td-flex-center">
                            <span class="td-badge td-badge-navy">${escapeHtml(m.subtest)} • ${m.read_minutes} mnt</span>
                            <button type="button" id="mat-toggle-btn" class="td-btn ${m.is_completed ? 'td-btn-outline' : 'td-btn-primary'} td-btn-sm">
                                ${m.is_completed ? '✓ Sudah Selesai (Batalkan)' : 'Tandai Selesai'}
                            </button>
                        </div>
                    </div>
                    <div class="td-text-muted td-mb-2" style="font-weight: 600;">${escapeHtml(m.module_title)}</div>
                    <div class="td-prose">${renderSimpleMarkdown(m.content_markdown)}</div>
                    <div class="td-flex-between td-mt-3" style="padding-top: 16px; border-top: 1px solid var(--td-border);">
                        ${m.prev_topic
                            ? `<a href="#/materi/${encodeURIComponent(m.prev_topic.slug)}" class="td-btn td-btn-outline td-btn-sm">← ${escapeHtml(m.prev_topic.topic_title)}</a>`
                            : `<span></span>`
                        }
                        ${m.next_topic
                            ? `<a href="#/materi/${encodeURIComponent(m.next_topic.slug)}" class="td-btn td-btn-navy td-btn-sm">${escapeHtml(m.next_topic.topic_title)} →</a>`
                            : `<a href="#/materi" class="td-btn td-btn-navy td-btn-sm">Kembali ke Modul</a>`
                        }
                    </div>
                </div>
            </div>
        `;
        document.getElementById('mat-toggle-btn')?.addEventListener('click', async () => {
            try {
                const res = await apiRequest(`/materials/${encodeURIComponent(slug)}/toggle-complete`, { method: 'POST' });
                showFlash('success', res.is_completed ? 'Topik ditandai selesai!' : 'Status selesai dibatalkan.');
                renderMaterialDetailView(slug);
            } catch (err) {
                showFlash('error', err.message);
            }
        });
    } catch (err) {
        rootEl.innerHTML = `<div class="td-container"><div class="td-alert td-alert-error">${escapeHtml(err.message)}</div></div>`;
    }
}

async function renderProfileView() {
    rootEl.innerHTML = `<div class="td-container"><div class="td-card">Memuat profil...</div></div>`;
    try {
        const user = await apiRequest('/me');
        setAuthSession(getToken(), user);
        renderNav('#/profil');
        rootEl.innerHTML = `
            <div class="td-container">
                <div class="td-grid-2">
                    <div class="td-card">
                        <h2 class="td-card-title td-mb-2">Profil & Privasi Peringkat</h2>
                        <form id="prof-form">
                            <div class="td-mb-2">
                                <label class="td-label">Email (Tidak dapat diubah)</label>
                                <input type="email" class="td-input" value="${escapeHtml(user.email)}" disabled>
                            </div>
                            <div class="td-mb-2">
                                <label class="td-label" for="prof-name">Nama Lengkap</label>
                                <input id="prof-name" type="text" class="td-input" value="${escapeHtml(user.name)}" required minlength="2">
                            </div>
                            <div class="td-mb-3">
                                <label style="display: flex; align-items: center; gap: 10px; min-height: 44px; cursor: pointer; font-size: 0.875rem;">
                                    <input id="prof-mask" type="checkbox" ${user.is_name_masked ? 'checked' : ''}>
                                    <span>Samarkan nama saya di Peringkat Nasional (Tampilan: <strong>${escapeHtml(user.display_name)}</strong>)</span>
                                </label>
                            </div>
                            <button type="submit" class="td-btn td-btn-navy">Simpan Profil</button>
                        </form>
                    </div>

                    <div class="td-card">
                        <h2 class="td-card-title td-mb-2">Ubah Password</h2>
                        <form id="pwd-form">
                            <div class="td-mb-2">
                                <label class="td-label" for="cur-pwd">Password Saat Ini</label>
                                <input id="cur-pwd" type="password" class="td-input" required>
                            </div>
                            <div class="td-mb-3">
                                <label class="td-label" for="new-pwd">Password Baru</label>
                                <input id="new-pwd" type="password" class="td-input" required minlength="6">
                            </div>
                            <button type="submit" class="td-btn td-btn-primary">Perbarui Password</button>
                        </form>
                    </div>
                </div>
            </div>
        `;

        document.getElementById('prof-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
                const updated = await apiRequest('/me', {
                    method: 'PATCH',
                    body: {
                        name: document.getElementById('prof-name').value.trim(),
                        is_name_masked: document.getElementById('prof-mask').checked,
                    },
                });
                setAuthSession(getToken(), updated);
                showFlash('success', 'Profil & pengaturan privasi diperbarui.');
                renderProfileView();
            } catch (err) {
                showFlash('error', err.message);
            }
        });

        document.getElementById('pwd-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
                await apiRequest('/me', {
                    method: 'PATCH',
                    body: {
                        current_password: document.getElementById('cur-pwd').value,
                        new_password: document.getElementById('new-pwd').value,
                    },
                });
                document.getElementById('pwd-form').reset();
                showFlash('success', 'Password berhasil diperbarui.');
            } catch (err) {
                showFlash('error', err.message);
            }
        });
    } catch (err) {
        rootEl.innerHTML = `<div class="td-container"><div class="td-alert td-alert-error">${escapeHtml(err.message)}</div></div>`;
    }
}

function renderStaticPlaceholderView(kind) {
    if (kind === 'komunitas') {
        rootEl.innerHTML = `
            <div class="td-container">
                <div class="td-card" style="max-width: 720px; margin: 0 auto;">
                    <span class="td-badge td-badge-warning td-mb-2">SEGERA HADIR (FASE PASCA-V1)</span>
                    <h1 class="td-card-title" style="font-size: 1.25rem;">Ruang Diskusi & Komunitas Pejuang CASN</h1>
                    <p class="td-text-muted td-mt-1">
                        Fitur forum diskusi antar-peserta dan komentar per soal sedang disiapkan untuk rilis berikutnya. Saat ini seluruh fokus sistem diarahkan pada kestabilan Simulasi Tryout CAT 110 Soal, Kuis Harian, dan Pembahasan Lengkap Gratis.
                    </p>
                    <a href="#/cat" class="td-btn td-btn-navy td-mt-2">Ke Katalog Tryout CAT</a>
                </div>
            </div>
        `;
        return;
    }

    rootEl.innerHTML = `
        <div class="td-container">
            <div class="td-card" style="max-width: 760px; margin: 0 auto;">
                <span class="td-badge td-badge-success td-mb-2">STATUS PAKET: PREMIUM VIP TANPA BATAS (NONPROFIT)</span>
                <h1 class="td-card-title" style="font-size: 1.25rem;">Akses Penuh Gratis — Tanpa Pembayaran di V1</h1>
                <p class="td-text-muted td-mt-1 td-mb-2">
                    mauCASN.com saat ini dioperasikan secara <strong>nonprofit</strong>. Seluruh fitur setara paket tertinggi telah diaktifkan otomatis pada akun Anda tanpa biaya langganan:
                </p>
                <div class="td-grid-2 td-mb-3">
                    <div class="td-card" style="background: var(--td-canvas);">
                        <strong>✓ Tryout CAT 110 Soal & Re-Test</strong>
                        <p class="td-text-muted" style="margin: 4px 0 0;">Kuota pengerjaan dan latihan ulang tanpa batas.</p>
                    </div>
                    <div class="td-card" style="background: var(--td-canvas);">
                        <strong>✓ Pembahasan Penuh Soal 1–110</strong>
                        <p class="td-text-muted" style="margin: 4px 0 0;">Kunci jawaban TWK/TIU dan bobot lengkap 1–5 TKP terbuka penuh.</p>
                    </div>
                    <div class="td-card" style="background: var(--td-canvas);">
                        <strong>✓ Kuis Harian & Materi HOTS</strong>
                        <p class="td-text-muted" style="margin: 4px 0 0;">Reset kuis setiap 00:00 WIB + pelacakan progres modul bacaan.</p>
                    </div>
                    <div class="td-card" style="background: var(--td-canvas);">
                        <strong>✓ Peringkat Nasional Standar BKN</strong>
                        <p class="td-text-muted" style="margin: 4px 0 0;">Dilengkapi fitur privasi penyamaran nama peserta.</p>
                    </div>
                </div>
                <a href="#/dashboard" class="td-btn td-btn-primary">Kembali ke Dashboard</a>
            </div>
        </div>
    `;
}

/* ---------------- ROUTER ---------------- */

async function handleRoute() {
    cleanupActiveExamRunner();
    closeProfileDropdown();
    const rawHash = window.location.hash || '#/dashboard';
    const token = getToken();

    if (!token && rawHash !== '#/login' && rawHash !== '#/register') {
        window.location.hash = '#/login';
        return;
    }
    if (token && (rawHash === '#/login' || rawHash === '#/register' || rawHash === '#/' || rawHash === '')) {
        window.location.hash = '#/dashboard';
        return;
    }

    renderNav(rawHash);

    if (rawHash === '#/login') return renderLoginView();
    if (rawHash === '#/register') return renderRegisterView();
    if (rawHash === '#/dashboard') return renderDashboardView();
    if (rawHash === '#/harian') return renderDailyQuizView();
    if (rawHash === '#/cat') return renderCatCatalogView();
    if (rawHash === '#/riwayat') return renderHistoryView();
    if (rawHash === '#/materi') return renderMaterialsListView();
    if (rawHash.startsWith('#/materi/')) {
        const slug = decodeURIComponent(rawHash.slice('#/materi/'.length));
        return renderMaterialDetailView(slug);
    }
    if (rawHash === '#/peringkat') return renderLeaderboardView('');
    if (rawHash.startsWith('#/peringkat/')) {
        const slug = decodeURIComponent(rawHash.slice('#/peringkat/'.length));
        return renderLeaderboardView(slug);
    }
    if (rawHash.startsWith('#/ujian/')) {
        const uuid = decodeURIComponent(rawHash.slice('#/ujian/'.length));
        return mountExamRunner(uuid, { rootEl, examHeaderEl, mainHeaderEl, bottomNavEl, shellEl, showFlash });
    }
    if (rawHash.startsWith('#/pembahasan/')) {
        const uuid = decodeURIComponent(rawHash.slice('#/pembahasan/'.length));
        return renderReviewView(uuid);
    }
    if (rawHash === '#/profil') return renderProfileView();
    if (rawHash === '#/komunitas') return renderStaticPlaceholderView('komunitas');
    if (rawHash === '#/akses-penuh') return renderStaticPlaceholderView('akses-penuh');

    window.location.hash = '#/dashboard';
}

window.addEventListener('hashchange', handleRoute);
window.addEventListener('DOMContentLoaded', handleRoute);
