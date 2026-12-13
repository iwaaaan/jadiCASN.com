# Stage 7: Critic Review Report

Target: `concepts_brief.md` (FeatureRange: 1–69)

## Design Critic (`egm-design`)
1. **[Blocker] Celah Integritas Auto-Save JSONB & Attempt Kedaluwarsa** (`### 3`): Risiko *lost update* pada penimpaan JSONB tanpa *optimistic locking*/merge per-soal, serta attempt kedaluwarsa yang tidak pernah di-flush tanpa sweeper.
2. **[Major] Ketergantungan Infrastruktur Queue & Konkurensi Aturan Peringkat** (`### 4`): Driver Goravel Queue belum ditentukan; aturan "percobaan pertama" perlu dikunci dengan *unique partial index* di PostgreSQL.
3. **[Major] Tidak Ada Bagian Proposed Architecture & Batas Integrasi Klien** (`## Overview`, `## Analysis`): Belum ada pemetaan batas komponen dan alur integrasi UI Blade lama vs API.
4. **[Major] Risiko Biaya Egress, SSRF, & Kegagalan Parsial saat Image Mirroring** (`### 1`): Fetcher gambar perlu validasi MIME, blokir IP privat (anti-SSRF), batas ukuran, dan penanganan *partial failure*.
5. **[Major] Detail State Rotating Refresh Token & Batas Akses Endpoint Belum Jelas** (`### 5`): Butuh tabel `refresh_tokens` + matriks akses publik vs terautentikasi.
6. **[Nit] Ambiguitas Ruang Lingkup terhadap Referensi Laravel (`routes_tryoutdaily.php`)** (`## Goals vs. Non-Goals`): Belum ditegaskan apakah *topic completion toggle* dan *diskusi per soal* masuk V1 atau ditunda.

## Structural Validator (`egm-structural`)
1. **[Major] Bagian Wajib Hilang: `## Proposed Architecture`** (`## Analysis`, `## Key Decisions`).
2. **[Major] Bagian Wajib Hilang: `## Risks & Mitigations`** (`## Analysis`).
3. **[Nit] Problem Statement Belum Eksplisit** (`## Overview`).
4. **[Nit] Inkonsistensi Penanda Daftar (*Bullet Marker*)** (`*` vs `-`).

## Style & Clarity (`egm-style`)
1. **[Major] Spekulasi Terbuka yang Inkonsisten dengan Key Decisions** (`### 4`, baris 32): Masih tertulis *"pertimbangkan apakah filter Provinsi/Kab-Kota/Instansi perlu langsung aktif di V1"*, padahal di `Key Decisions #2` sudah diputuskan ditunda.
2. **[Nit] Jargon Proses Internal** (`## Analysis`, `### 3–5`): Hapus daftar nama reviewer internal dan label `(TRIZ: ...)`.
3. **[Nit] Frasa Pemasaran** (`## Overview`): Ganti `"setara tier Premium Tanpa Batas"` dengan `"akses penuh tanpa batasan kuota"`.
4. **[Nit] Defensive Caveat Redundan** (`## Goals vs. Non-Goals`): Hapus `"kecuali diprioritaskan ulang"`.
5. **[Nit] Kata Subjektif** (`## Key Decisions`, `## Goals`): Ganti `"hingga volume user mencukupi"` dan `"tanpa CMS kompleks"`.
