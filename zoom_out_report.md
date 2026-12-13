# Stage 5: Initial Zoom Out Review Report

Target: `concepts_brief.md`
Context: `TryoutDaily` (`_tryoutdaily_build/routes_tryoutdaily.php`)

## Zoom Out Findings (`egm-zoom-out`)
1. **[Major] Premature Optimization — Dual-Storage Auto-Save (JSONB + Flush ke Tabel Ternormalisasi)**
   - **Lokasi**: `## Analysis` → `### 3. Integritas Timer CAT & Write Amplification saat Auto-Save`
   - **Rekomendasi**: Pilih salah satu untuk V1: langsung *batch UPSERT* ke `attempt_answers` setiap interval, atau simpan jawaban penuh sebagai JSONB di `attempts`.
2. **[Major] Premature Optimization — Goravel Queue & Pre-Aggregated Table untuk Peringkat Global V1**
   - **Lokasi**: `## Analysis` → `### 4. Kontradiksi Konkurensi Ujian vs Peringkat Multi-Level`
   - **Rekomendasi**: Gunakan *composite index* PostgreSQL pada tabel `attempts` untuk Peringkat Global V1 tanpa infrastruktur Queue worker tambahan.
3. **[Major] YAGNI — Endpoint `/api/v1/capabilities` untuk Menu Placeholder**
   - **Lokasi**: `## Analysis` → `### 5`, `## Goals vs. Non-Goals`, `## Key Decisions #3`
   - **Rekomendasi**: Hilangkan menu placeholder atau atur statis di klien untuk V1; bangun `/api/v1/capabilities` baru saat ada fitur aktif lintas versi klien mobile.
4. **[Nit] Premature Operational Overhead — OpenTelemetry Tracing di V1**
   - **Lokasi**: `## Analysis` → `### 6. Keamanan Anti-Scraping & Observabilitas`
   - **Rekomendasi**: Cukup gunakan structured JSON logging (`X-Request-ID`, `duration_ms`) di V1.
5. **[Nit] Simplifikasi Storage Mirroring Gambar di V1**
   - **Lokasi**: `## Analysis` → `### 1`
   - **Rekomendasi**: Gunakan driver disk lokal via `facades.Storage()` dulu di V1; migrasi ke S3/R2 lewat konfigurasi saat trafik meningkat.

## Inventive Catalyst Findings (`egm-inventive-catalyst`)
1. **[Major] Migrasi UI Blade yang Sudah Disetujui vs. Arsitektur API-First Murni**
   - **Lokasi**: `## Overview` & `## Goals vs. Non-Goals`
   - **Resolusi**: Pisahkan *core domain service* di Goravel, lalu pasang dua adapter tipis: `/api/v1/...` (JSON + Bearer JWT) untuk mobile/eksternal, dan adapter web tipis (porting langsung HTML/CSS Blade yang sudah disetujui) agar tidak perlu *rewrite* SPA penuh.
2. **[Nit] Kecepatan V1 (CLI-Only Import) vs. Operasional Impor Soal Non-Teknis**
   - **Lokasi**: `## Alternatives Weighed` & `## Goals vs. Non-Goals`
   - **Resolusi**: Ekstrak logika impor ke `QuestionImportService` yang dipanggil CLI `artisan`, sehingga endpoint admin HTTP bisa ditambahkan nanti tanpa duplikasi logika.
