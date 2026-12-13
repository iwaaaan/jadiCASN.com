import { apiRequest } from './api.js';

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

const REPORT_REASONS = [
    { value: 'gambar_rusak', label: 'Gambar atau tabel tidak muncul / rusak' },
    { value: 'teks_typo', label: 'Teks soal atau opsi salah ketik / terpotong' },
    { value: 'kunci_keliru', label: 'Kunci jawaban atau pembahasan keliru' },
    { value: 'bug_tampilan', label: 'Bug tampilan / tombol tidak berfungsi' },
    { value: 'lainnya', label: 'Masalah lainnya' },
];

export function openQuestionReportModal({ questionId, seqNo, attemptUUID, onSuccess }) {
    const existing = document.getElementById('td-report-modal-backdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'td-report-modal-backdrop';
    backdrop.className = 'td-modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'td-report-modal-title');

    const reasonsHtml = REPORT_REASONS.map((r, idx) => `
        <label class="td-report-reason-item">
            <input type="radio" name="td-report-reason" value="${r.value}" ${idx === 0 ? 'checked' : ''}>
            <span>${escapeHtml(r.label)}</span>
        </label>
    `).join('');

    backdrop.innerHTML = `
        <div class="td-modal-card">
            <div class="td-flex-between td-mb-2">
                <div>
                    <span class="td-badge td-badge-crimson">Soal No. ${escapeHtml(seqNo)}</span>
                    <h3 id="td-report-modal-title" class="td-card-title" style="margin-top: 6px;">Laporkan Soal Rusak / Bug</h3>
                </div>
                <button type="button" id="td-report-close-x" class="td-btn td-btn-outline td-btn-sm" aria-label="Tutup dialog">✕</button>
            </div>
            <p class="td-text-muted td-mb-2" style="margin-top: 0;">
                Timer ujian tetap berjalan normal. Laporan Anda membantu kami memperbaiki kualitas bank soal.
            </p>
            <form id="td-report-form">
                <div class="td-mb-2">
                    <div class="td-label">Jenis Masalah</div>
                    <div class="td-report-reasons">${reasonsHtml}</div>
                </div>
                <div class="td-mb-3">
                    <label class="td-label" for="td-report-notes">Detail Tambahan (Opsional)</label>
                    <textarea id="td-report-notes" class="td-textarea" rows="3" maxlength="1000" placeholder="Jelaskan bagian yang rusak, gambar hilang, atau bug yang terjadi..."></textarea>
                </div>
                <div id="td-report-err" class="td-alert td-alert-error" style="display: none;"></div>
                <div class="td-flex-between">
                    <button type="button" id="td-report-cancel-btn" class="td-btn td-btn-outline">Batal</button>
                    <button type="submit" id="td-report-submit-btn" class="td-btn td-btn-primary">Kirim Laporan</button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(backdrop);

    function closeModal() {
        document.removeEventListener('keydown', onKeyDown);
        backdrop.remove();
    }

    function onKeyDown(e) {
        if (e.key === 'Escape') {
            closeModal();
        }
    }

    document.addEventListener('keydown', onKeyDown);
    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal();
    });
    document.getElementById('td-report-close-x')?.addEventListener('click', closeModal);
    document.getElementById('td-report-cancel-btn')?.addEventListener('click', closeModal);

    document.getElementById('td-report-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = document.getElementById('td-report-err');
        const submitBtn = document.getElementById('td-report-submit-btn');
        const checked = backdrop.querySelector('input[name="td-report-reason"]:checked');
        const reason = checked ? checked.value : 'lainnya';
        const notes = document.getElementById('td-report-notes')?.value.trim() || '';

        errBox.style.display = 'none';
        submitBtn.disabled = true;
        submitBtn.textContent = 'Mengirim...';

        try {
            await apiRequest(`/questions/${encodeURIComponent(questionId)}/report`, {
                method: 'POST',
                body: {
                    attempt_uuid: attemptUUID || '',
                    reason,
                    notes,
                },
            });
            closeModal();
            if (typeof onSuccess === 'function') {
                onSuccess();
            }
        } catch (err) {
            errBox.textContent = err.message;
            errBox.style.display = 'block';
            submitBtn.disabled = false;
            submitBtn.textContent = 'Kirim Laporan';
        }
    });
}
