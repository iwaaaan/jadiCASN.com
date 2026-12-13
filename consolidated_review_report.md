# Consolidated Review Report — `concepts_brief.md`

* **Target:** `concepts_brief.md`
* **Mode:** Uninterrupted Full Flow (Stages 5 → 6 → 7 → 8 → 9)
* **Stage Reports:** `zoom_out_report.md`, `comprehension_report.md`, `critic_report.md`, `intermediate_zoom_out_report.md`, `implementation_readiness_report.md`

---

## Ringkasan Eksekutif

`concepts_brief.md` sudah memiliki arah produk yang jelas, tetapi **belum siap langsung dikodekan** karena masih berupa *concept brief* (belum ada skema DB, kontrak API, dan rencana implementasi) serta mengandung beberapa *premature optimization* yang saling memicu kompleksitas baru.

---

## Prioritized Action Items

### 🔴 Blocker

1. **B1 — Hilangkan Dual-Storage Auto-Save (JSONB + Flush) → Ganti ke Batch UPSERT + Lazy Expiration**
   - **Citation**: `concepts_brief.md` → `## Analysis` → `### 3. Integritas Timer CAT & Write Amplification saat Auto-Save` (*"ke satu kolom JSONB per `attempt_id`, lalu flush ke tabel ternormalisasi saat submit"*)
   - **Action**: Hapus pola *dual-storage* JSONB sementara yang memicu risiko *lost update* dan kebutuhan *sweeper job*. Gunakan *batch UPSERT* langsung ke `attempt_answers` per `(attempt_id, question_id)` dan *lazy expiration* berbasis `expires_at` server.

2. **B2 — Perbaiki Diskrepansi Versi Go (`go.mod`)**
   - **Citation**: `concepts_brief.md` → `## Overview` (*"Goravel (v1.18.1, Go 1.27)"*) vs `go.mod` (`go 1.25.0`)
   - **Action**: Selaraskan spesifikasi runtime dengan `go.mod` (`go 1.25.0`, toolchain lokal `1.27.4`).

3. **B3 — Kunci Artefak Implementasi di `/egm-draft` (Skema DB, Kontrak API, File Boundary, Test Plan)**
   - **Citation**: `concepts_brief.md` (keseluruhan dokumen; `DetailedRange: N/A`)
   - **Action**: Sebelum mulai coding, lanjutkan ke `/egm-draft` untuk menyusun: (a) skema DDL PostgreSQL + migrasi Goravel (`users`, `assessments`, `questions`, `question_options`, `attempts`, `attempt_answers`, `import_batches`), (b) kontrak REST API `/api/v1/...` lengkap, (c) spesifikasi CLI `artisan import:questions`, dan (d) *File Boundary* + *Test Plan*.

---

### 🟡 Major

4. **M1 — Pangkas Premature Optimization & YAGNI untuk V1**
   - **Citation**: `concepts_brief.md` → `### 4` (*"pre-aggregated table yang diperbarui saat `AttemptSubmitted` via Goravel Queue"*), `### 5` (*"rotating refresh token"*, `"/api/v1/capabilities"`), `### 1` (*"S3-compatible + CDN"*)
   - **Action**:
     - Peringkat Global V1: pakai query PostgreSQL langsung dengan *unique partial index* (kunci percobaan pertama) + *composite index* tie-breaker BKN — tanpa Queue worker.
     - Auth V1: pakai guard JWT bawaan Goravel (`facades.Auth()`), tanpa tabel `refresh_tokens` kustom.
     - Storage V1: pakai disk `public` lokal via `facades.Storage()` (driver S3 belum ada di `go.mod`), dengan validasi MIME & ukuran dasar pada CLI `artisan`.
     - Capabilities: tunda `/api/v1/capabilities` hingga klien mobile benar-benar dirilis; atur menu placeholder statis di klien web.

5. **M2 — Selaraskan Inkonsistensi Ruang Lingkup & Tambahkan Bagian Wajib Standar**
   - **Citation**: `concepts_brief.md` → `### 4` (*"pertimbangkan apakah filter Provinsi/Kab-Kota/Instansi perlu langsung aktif di V1"*) vs `## Key Decisions #2`; `## Overview` & `## Analysis`
   - **Action**: Hapus kalimat spekulatif di `### 4` agar selaras dengan `Key Decisions #2`, tegaskan status fitur dari referensi `TryoutDaily` (*topic completion toggle* dan *diskusi per soal*), dan tambahkan bagian `## Proposed Architecture` serta `## Risks & Mitigations` di dokumen desain (`/egm-draft`).

6. **M3 — Perjelas Strategi Migrasi UI Blade `TryoutDaily` vs Backend API**
   - **Citation**: `concepts_brief.md` → `## Overview` (*"REST API terpisah (`/api/v1/...`)"*)
   - **Action**: Kunci satu pola di V1: jadikan Goravel REST API `/api/v1/...` sebagai satu-satunya backend, dan adaptasi tampilan HTML/CSS Blade yang sudah disetujui sebagai klien frontend ringan yang mengonsumsi API tersebut (hindari *dual-adapter* SSR + API di Goravel).

7. **M4 — Cantumkan Contoh Skema `alfaiz_skd_part39.json` & Daftar Wiring Goravel**
   - **Citation**: `concepts_brief.md` → `## Overview` & `### 1` (*"mengacu pada format `alfaiz_skd_part39.json`"*)
   - **Action**: Dokumentasikan pemetaan field JSON (termasuk `points` TKP 1–5) dan daftar wiring wajib di `bootstrap/app.go` (`routes.Api()`, `WithCommands(...)`) serta tinjau `config/http.go` (`request_timeout: 3` detik).

---

### 🟢 Nit

8. **N1 — Bersihkan Jargon Proses Internal, Istilah Domain, & Format Markdown**
   - **Citation**: `concepts_brief.md` → `## Overview`, `## Analysis`, `## Goals vs. Non-Goals`
   - **Action**: Hapus daftar nama reviewer internal & label `(TRIZ: ...)`, ganti `"setara tier Premium Tanpa Batas"` menjadi `"akses penuh tanpa batasan kuota"`, jabarkan singkat `TWK`, `TIU`, `PG`, `BKN`, `HOTS`, tunda OpenTelemetry (cukup JSON logging + `X-Request-ID`), dan seragamkan *bullet marker* (`-`).

---

## Traceability Matrix

| Action Item | Sumber Temuan (Stage & Reviewer) |
| :--- | :--- |
| **B1** | Stage 5 (`egm-zoom-out` #1), Stage 6 (`egm-comprehension` #3), Stage 7 (`egm-design` #1), Stage 8 (`egm-zoom-out` #1) |
| **B2** | Stage 9 (`egm-codebase-details` #1) |
| **B3** | Stage 9 (`egm-implementation-readiness` #1–5, `egm-codebase-details` #5) |
| **M1** | Stage 5 (`egm-zoom-out` #2, #3, #5), Stage 7 (`egm-design` #2, #4, #5), Stage 8 (`egm-zoom-out` #2, #3, #5), Stage 9 (`egm-codebase-details` #2, #3) |
| **M2** | Stage 7 (`egm-structural` #1, #2; `egm-style` #1; `egm-design` #6) |
| **M3** | Stage 5 (`egm-inventive-catalyst` #1), Stage 7 (`egm-design` #3), Stage 8 (`egm-zoom-out` #4) |
| **M4** | Stage 6 (`egm-comprehension` #1), Stage 9 (`egm-codebase-details` #4, #6) |
| **N1** | Stage 5 (`egm-zoom-out` #4), Stage 6 (`egm-comprehension` #2, #4), Stage 7 (`egm-structural` #3, #4; `egm-style` #2–5) |
