# mauCASN.com — Platform Persiapan SKD CPNS Nonprofit (API-First)

- **Author:** pkshk-fsh
- **Date:** 2026-12-11

## Overview

Calon peserta Seleksi Kompetensi Dasar (SKD) CPNS membutuhkan sarana latihan soal harian dan simulasi Computer Assisted Test (CAT) sesuai standar Badan Kepegawaian Negara (BKN) tanpa hambatan biaya berlangganan. `mauCASN.com` adalah platform persiapan SKD CPNS nonprofit yang dibangun menggunakan **Goravel (v1.18.1, `go 1.25.0` di `go.mod`)** dan **PostgreSQL**, menyediakan REST API terversi (`/api/v1/...`) untuk melayani klien web (mengadaptasi desain antarmuka referensi `TryoutDaily`) serta aplikasi mobile di masa depan.

Pada versi 1 (V1), seluruh pengguna mendapatkan akses penuh tanpa batasan kuota ke modul belajar inti: Dasbor ringkasan performa, Kuis Harian 10 soal + pembahasan, Tryout CAT 110 soal + Peringkat Global, Materi Higher Order Thinking Skills (HOTS), Riwayat & Re-test, serta impor massal bank soal dari JSON. Fitur *AI Daily Assistant*, sistem pembayaran/affiliate, Komunitas, dan Poin/Misi ditunda ke fase pasca-V1 untuk menjaga biaya operasional nol dan mempercepat rilis inti.

## Analysis

Ringkasan risiko teknis utama dan keputusan arsitektur V1:

### 1. Skema Impor JSON, Skor TKP 1–5, dan Mirroring Gambar
- **Konteks**: Soal SKD terdiri dari tiga subtes: Tes Wawasan Kebangsaan (TWK), Tes Intelegensi Umum (TIU), dan Tes Karakteristik Pribadi (TKP). Pada file sumber referensi (`alfaiz_skd_part39.json`), soal TWK dan TIU menggunakan `correctAnswer` (skor biner: benar 5, salah/kosong 0), sedangkan soal TKP menggunakan objek `"points": {"A": 2, "B": 3, "C": 4, "D": 1, "E": 5}` (bobot bertingkat 1–5). Selain itu, `questionImages` dan `pembahasanImages` berisi tautan eksternal pihak ketiga yang rawan mati.
- **Keputusan V1**: Bangun `QuestionImportService` yang dipanggil lewat CLI `artisan import:questions <file.json>`. Importer memvalidasi kelengkapan opsi A–E (serta bobot 1–5 wajib untuk TKP), menormalisasi data ke tabel `questions` dan `question_options`, mencatat `import_batch_id` secara idempoten, serta mengunduh ulang gambar ke disk `public` lokal melalui `facades.Storage()` (dengan validasi skema `http/https`, MIME gambar, dan batas ukuran file).

### 2. Penyatuan Engine Kuis Harian, Tryout CAT, dan Re-Test
- **Risiko**: Memisahkan Kuis Harian (10 soal) dan Tryout CAT (110 soal) ke tabel atau service berbeda akan menduplikasi logika penilaian TWK/TIU/TKP, kontrol waktu, dan payload pembahasan.
- **Keputusan V1**: Satukan ke dalam satu domain `Assessment` (`mode: daily_quiz | cat_tryout`, `duration_seconds`, batas Passing Grade/PG per subtes) dengan `Attempt` dan `AttemptAnswer`.

### 3. Integritas Timer CAT & Batch Auto-Save
- **Risiko**: Menyimpan setiap klik jawaban langsung ke database pada 110 soal memicu beban tulis tinggi, sedangkan penggunaan *dual-storage* (kolom JSONB sementara + flush saat submit) berisiko menimbulkan *lost update* dan membutuhkan *background sweeper job*.
- **Keputusan V1**: Klien menampung perubahan jawaban secara lokal dan mengirim sinkronisasi *batch* periodik langsung melalui **batch UPSERT ke tabel `attempt_answers`** berdasarkan `(attempt_id, question_id)`. Batas waktu (`started_at` dan `expires_at` + *grace window*) sepenuhnya dikontrol server; attempt yang melewati batas waktu difinalisasi secara *lazy* saat dibaca atau disubmit tanpa *cron/sweeper job* tambahan.

### 4. Peringkat Global & Aturan Tie-Breaker BKN
- **Risiko**: Menghitung peringkat multi-level (Provinsi/Kab-Kota/Instansi) sejak hari pertama memperberat onboarding dan menghasilkan daftar peringkat kosong, sementara penggunaan Queue worker menambah beban operasional V1.
- **Keputusan V1**: V1 hanya menyediakan **Peringkat Global (Nasional)** per paket Tryout. Hanya **percobaan pertama yang selesai** yang masuk peringkat resmi (dikunci di PostgreSQL melalui *unique partial index*), sedangkan *re-test* tercatat sebagai latihan mandiri. Query peringkat dilayani langsung oleh PostgreSQL menggunakan *composite index* sesuai urutan *tie-breaker* standar BKN: `Status Lulus PG` → `Skor Total` → `Skor TKP` → `Skor TIU` → `Skor TWK` → `Waktu Selesai`. Filter regional/instansi ditunda ke fase pasca-V1.

### 5. Autentikasi, Wiring Goravel, dan Keamanan Anti-Scraping
- **Keputusan V1**:
  - Daftarkan `routes.Api()` (`/api/v1/...`) dan `WithCommands(...)` di `bootstrap/app.go`, serta sesuaikan `request_timeout` di `config/http.go`.
  - Gunakan guard JWT bawaan Goravel (`facades.Auth()`) untuk autentikasi endpoint `/api/v1/...` tanpa tabel `refresh_tokens` kustom di V1. Menu placeholder (seperti info akses penuh gratis / fitur mendatang) dikelola statis di sisi klien pada V1 tanpa endpoint atau tabel billing di backend.
  - Payload soal saat ujian berlangsung dilarang menyertakan kunci jawaban, bobot `points`, atau `pembahasan` (hanya dikembalikan setelah attempt berstatus selesai). Terapkan rate limiting dan structured JSON logging dengan header `X-Request-ID`.

## Goals vs. Non-Goals

- **In-Scope Goals (V1):**
  - Backend REST API terversi (`/api/v1/...`) di Goravel + PostgreSQL dengan autentikasi Bearer JWT bawaan Goravel.
  - Satu engine `Assessment` terpadu untuk Kuis Harian (10 soal, reset harian zona waktu WIB/UTC+7) dan Tryout CAT (110 soal, timer otoritatif server, batch UPSERT ke `attempt_answers`, *lazy expiration*).
  - Penilaian SKD resmi (TWK/TIU biner 5/0, TKP bobot 1–5), halaman pembahasan, Riwayat, dan Re-test.
  - Peringkat Global per paket Tryout (percobaan pertama, *tie-breaker* BKN) berbasis indeks PostgreSQL.
  - CLI `artisan import:questions` dengan dukungan bobot TKP 1–5 dan *mirroring* gambar ke disk `public` via `facades.Storage()`.
  - Dasbor ringkasan performa (query agregat SQL) dan Materi HOTS berbasis konten statis/Markdown beserta penanda selesai (*topic completion toggle*).
- **Out-of-Scope Non-Goals (V1):**
  - Alur pembayaran, checkout, invoice, tabel billing, affiliate, dan endpoint `/api/v1/capabilities`.
  - Fitur AI Daily Assistant (chat LLM per soal).
  - Peringkat regional (Provinsi, Kabupaten/Kota) dan Instansi.
  - Forum Komunitas, diskusi komentar per soal, dan sistem Poin/Misi.
  - CMS kustom untuk mengedit materi HOTS, UI web admin untuk unggah soal, Queue worker terpisah, dan OpenTelemetry collector.

## Alternatives Weighed

- **Rejected by author — Modul terpisah untuk Kuis Harian vs Tryout CAT**: Menduplikasi logika penilaian TWK/TIU/TKP, kontrol waktu, dan struktur pembahasan; disatukan ke satu engine `Assessment`.
- **Rejected by author — Dual-storage Auto-Save (kolom JSONB sementara + flush saat submit)**: Menimbulkan risiko *lost update* antar-batch dan memaksa pembuatan *sweeper job* untuk attempt kedaluwarsa; diganti dengan *batch UPSERT* langsung ke `attempt_answers` + *lazy expiration*.
- **Rejected by author — Menyimpan hotlink gambar eksternal dari JSON sumber**: Tautan pihak ketiga rawan mati; gambar di-*mirror* ke storage internal saat impor CLI.
- **Rejected by author — Queue worker & tabel pre-aggregated untuk Peringkat V1**: Berlebihan untuk Peringkat Global V1; *unique partial index* dan *composite index* PostgreSQL sudah memadai tanpa infrastruktur tambahan.
- **Rejected by author — Tabel/endpoint stub Billing, Affiliate, & Panel Admin Web Upload di V1**: Menambah *dead code* pada fase nonprofit; impor soal cukup menggunakan CLI `artisan` yang memanggil `QuestionImportService`.

## Key Decisions & Staging for Next Steps

1. **Impor JSON & Mirroring Gambar**: Menggunakan `QuestionImportService` via CLI `artisan import:questions` dengan dukungan `points` (1–5) untuk TKP dan *mirroring* gambar ke disk `public` (`facades.Storage()`).
2. **Peringkat V1**: Peringkat Global (Nasional) per paket Tryout untuk percobaan pertama saja, menggunakan indeks PostgreSQL dan *tie-breaker* standar BKN.
3. **Batas Ruang Lingkup V1**: Fokus pada engine `Assessment` terpadu, Dasbor ringkasan, dan Materi HOTS (+ *completion toggle*); Komunitas, diskusi per soal, Poin/Misi, AI Assistant, dan Billing ditunda ke pasca-V1.
