# Stage 8: Intermediate Zoom Out Review Report

Target: `concepts_brief.md`
Audited against: `zoom_out_report.md`, `critic_report.md`

## Findings (`egm-zoom-out`)
1. **[Blocker] Sweeper Job & Optimistic Locking JSONB** (`critic_report.md` #1; `concepts_brief.md` `### 3`): Hanya muncul karena memaksakan *dual-storage* (JSONB + flush). Gunakan **batch UPSERT langsung ke `attempt_answers`** per `(attempt_id, question_id)` + *lazy expiration* berbasis `expires_at` server tanpa *sweeper job*.
2. **[Major] Tabel `refresh_tokens` & Rotating Refresh Token Kustom** (`critic_report.md` #5; `concepts_brief.md` `### 5`): Goravel sudah menyediakan guard `jwt` bawaan (`facades.Auth()`). Gunakan JWT bawaan Goravel dulu di V1.
3. **[Major] SSRF-Safe Image Mirrorer Penuh** (`critic_report.md` #4; `concepts_brief.md` `### 1`): Impor hanya lewat CLI admin lokal (`artisan`), bukan input publik. Cukup validasi skema `http/https`, ukuran maksimum, dan MIME gambar.
4. **[Major] Dual-Adapter Web + API Sejak Hari Pertama** (`zoom_out_report.md` Inventive Catalyst #1; `critic_report.md` #3): Pilih satu pola untuk V1 — REST API `/api/v1/...` sebagai satu-satunya backend (dikonsumsi klien web ringan yang mengadaptasi HTML/CSS Blade lama).
5. **[Major] YAGNI & Premature Optimization yang Belum Dihapus** (`concepts_brief.md` `### 4`, `### 5`, `### 6`): Hapus Goravel Queue + tabel *pre-aggregated* ranking (cukup *unique partial index* + *composite index* PostgreSQL), hapus `/api/v1/capabilities` di V1, dan tunda OpenTelemetry.

## Arsitektur V1 Paling Sederhana & Koheren
- **Backend Tunggal**: Goravel REST API (`/api/v1/...`) + PostgreSQL, tanpa Queue worker, tanpa *sweeper/cron job*, tanpa dual-adapter.
- **Autentikasi**: JWT bawaan Goravel (`facades.Auth()`).
- **Engine `Assessment` & Auto-Save**: Satu domain untuk Kuis Harian (10 soal) & Tryout CAT (110 soal); *batch UPSERT* langsung ke `attempt_answers` + *lazy expiration*.
- **Peringkat Global**: Query langsung PostgreSQL dengan *unique partial index* + *composite index* sesuai urutan *tie-breaker* BKN.
- **Impor Soal**: `QuestionImportService` dipanggil via `artisan import:questions`, *mirror* gambar ke disk lokal via `facades.Storage()`.
- **Observabilitas**: Structured JSON logging dengan `X-Request-ID`.
