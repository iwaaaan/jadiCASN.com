# mauCASN.com — Platform Persiapan SKD CPNS Nonprofit (V1)

*   **Author:** pkshk-fsh
*   **Status:** Proposed
*   **Date:** 2026-12-11

--------------------------------------------------------------------------------

## Overview

`mauCASN.com` adalah platform latihan soal harian dan simulasi ujian Seleksi Kompetensi Dasar (SKD) Calon Pegawai Negeri Sipil (CPNS) bersifat nonprofit (100% gratis tanpa batasan kuota). Sistem ini dibangun di atas **Goravel (`v1.18.1`, `go 1.25.0`)** dan **PostgreSQL** sebagai backend REST API murni (`/api/v1/...`) dengan autentikasi Bearer JWT, disertai aplikasi web client-side di dalam repositori yang mengadaptasi sistem desain antarmuka `TryoutDaily` (`--td-*` CSS design tokens). Pemisahan murni antara REST API dan klien web memastikan kontrak API yang sama dapat langsung dipakai oleh aplikasi mobile di fase berikutnya tanpa duplikasi logika bisnis di server.

## The Problem

Calon peserta SKD CPNS menghadapi dua hambatan utama pada platform persiapan ujian yang ada saat ini:
1. **Pembatasan kuota & paywall pada fitur latihan inti**: Platform komersial membatasi jumlah kuis harian gratis, mengunci pembahasan soal (misalnya hanya membuka 3 dari 10 soal), dan membatasi akses riwayat latihan kecuali pengguna membayar paket langganan.
2. **Ketergantungan pada arsitektur monolit server-rendered (Laravel Blade)**: Implementasi prototipe sebelumnya (`TryoutDaily` berbasis Laravel Blade) sudah memiliki tampilan dan alur pengguna yang tervalidasi, tetapi terikat erat pada rendering HTML server PHP sehingga tidak menyediakan kontrak REST API berbasis token yang siap dikonsumsi aplikasi mobile maupun menangani lonjakan trafik pengerjaan Computer Assisted Test (CAT) 110 soal dengan efisiensi runtime Go.

Solusi V1 `mauCASN.com` memigrasikan pengalaman belajar inti `TryoutDaily` ke arsitektur **API-First di Goravel + PostgreSQL** dengan klien web client-side ringan di repositori yang sama, membuka seluruh fitur latihan inti dan pembahasan secara gratis, serta memangkas fitur berbiaya variabel tinggi (seperti chat LLM per soal dan infrastruktur pembayaran) pada rilis pertama.

## Goals

*   **Akses Latihan Tanpa Kuota (100% Gratis di V1)**: Pengguna terdaftar dapat mengerjakan Kuis Harian (10 soal, 15 menit, reset harian pukul 00:00 WIB/UTC+7) dan paket Tryout CAT SKD penuh (110 soal: 30 TWK, 35 TIU, 45 TKP dalam 100 menit) beserta pembahasan seluruh soal dan pengerjaan ulang (*re-test*) tanpa batas.
*   **Penilaian & Kelulusan Standar BKN**: Menghitung skor secara akurat sesuai aturan SKD resmi — Tes Wawasan Kebangsaan (TWK: benar +5, salah/kosong 0, ambang batas/Passing Grade 65), Tes Intelegensi Umum (TIU: benar +5, salah/kosong 0, Passing Grade 80), dan Tes Karakteristik Pribadi (TKP: bobot opsi 1–5 tanpa nilai 0 bagi soal terjawab, Passing Grade 166).
*   **Kontrak REST API Tunggal Siap Mobile (`/api/v1/...`)**: Seluruh alur autentikasi, pengerjaan ujian, autosave jawaban, pembahasan, peringkat, materi, dan dasbor dilayani melalui JSON REST API berautentikasi Bearer JWT tanpa ketergantungan pada session cookie browser.
*   **Adaptasi UI Web `TryoutDaily`**: Menyajikan antarmuka web client-side yang mempertahankan tata letak, palet warna (`--td-*`), dan pengalaman navigasi dari prototipe `TryoutDaily` (termasuk tampilan menu status akses penuh gratis / fitur mendatang secara statis di sisi klien).
*   **Peringkat Global yang Adil & Deterministik**: Menampilkan papan peringkat nasional per paket Tryout CAT yang hanya menghitung **percobaan pertama yang selesai** per pengguna, diurutkan menggunakan aturan *tie-breaker* BKN (`Status Lulus PG` → `Skor Total` → `Skor TKP` → `Skor TIU` → `Skor TWK` → `Waktu Selesai`).
*   **Akuisisi Bank Soal Otomatis & Mandiri**: Menyediakan perkakas CLI untuk mengimpor bank soal JSON (format referensi `alfaiz_skd_part39.json` termasuk bobot 1–5 TKP) secara idempoten sekaligus menyalin (*mirror*) gambar soal/pembahasan eksternal ke penyimpanan lokal server agar bebas dari risiko tautan pihak ketiga yang mati.

## Non-Goals

*   **Monetisasi, Pembayaran, & Affiliate di Backend**: V1 tidak membangun tabel transaksi, integrasi payment gateway (QRIS/VA), invoice PDF, sistem poin/diskon, kode referral affiliate, maupun endpoint `/api/v1/capabilities`.
*   **AI Daily Assistant**: Fitur tanya-jawab berbasis LLM per soal ditunda dari V1 untuk menjaga biaya operasional tetap nol.
*   **Peringkat Regional & Instansi**: Filter peringkat berdasarkan Provinsi, Kabupaten/Kota, dan Instansi tujuan ditunda ke pasca-V1 hingga jumlah peserta memadai.
*   **Fitur Sosial & Gamifikasi**: Forum Komunitas, komentar diskusi per soal, serta sistem Poin dan Misi harian/mingguan tidak termasuk dalam V1 (meskipun tautan navigasi bertanda "Segera Hadir" diperbolehkan tampil secara statis di UI web).
*   **CMS Admin Berbasis Web & Infrastruktur Terdistribusi Tambahan**: V1 tidak menyediakan editor web untuk Materi HOTS atau form upload JSON via browser (impor dilakukan lewat CLI), serta tidak menggunakan Queue worker terpisah, Redis, maupun OpenTelemetry collector eksternal.

## Open Questions

*   Tidak ada pertanyaan terbuka untuk ruang lingkup produk V1 (seluruh batas fitur dan arsitektur klien-server telah dikunci).

## Critical User Journeys (CUJs)

### CUJ 1: Registrasi, Login, & Ringkasan Dasbor

*   **Given**: Pengunjung belum memiliki sesi aktif dan membuka aplikasi web `mauCASN.com`.
*   **When**: Pengunjung mendaftar akun baru (nama, email, password) atau login melalui klien web yang memanggil `/api/v1/auth/...`.
*   **Then**: Klien menerima Bearer JWT, mengarahkan pengguna ke halaman Dasbor, serta menampilkan ringkasan metrik belajar (total tes selesai, rata-rata skor, skor tertinggi, kesiapan TWK/TIU/TKP terhadap Passing Grade, dan daftar 5 riwayat tes terakhir).

### CUJ 2: Mengerjakan Kuis Harian 10 Soal & Membaca Pembahasan

*   **Given**: Pengguna telah login dan belum menyelesaikan Kuis Harian untuk tanggal berjalan (zona waktu WIB/UTC+7).
*   **When**: Pengguna menekan tombol mulai Kuis Harian, memilih jawaban pada soal 1–10 dalam batas waktu 15 menit, dan menekan tombol selesai (atau waktu habis).
*   **Then**: Server memvalidasi batas waktu, menghitung skor serta status kelulusan, menyimpan hasil secara permanen, dan mengembalikan halaman pembahasan lengkap untuk ke-10 soal (jawaban pengguna vs kunci jawaban/bobot 1–5 TKP beserta teks dan gambar pembahasan).

### CUJ 3: Simulasi Tryout CAT 110 Soal, Gangguan Jaringan, & Peringkat Global

*   **Given**: Pengguna terdaftar memilih salah satu paket Tryout CAT 110 soal dari katalog dan memulai percobaan pertamanya (timer 100 menit berjalan di server).
*   **When**: Pengguna menjawab soal demi soal (termasuk menandai *ragu-ragu*), mengalami putus koneksi singkat di tengah ujian lalu memuat ulang halaman, dan akhirnya menyelesaikan ujian sebelum atau tepat saat waktu habis.
*   **Then**: Jawaban yang tersimpan secara lokal dan tersinkronisasi lewat *batch autosave* tetap utuh saat halaman dimuat ulang dengan sisa waktu mengikuti jam server; setelah submit, kunci jawaban dan pembahasan ke-110 soal terbuka, serta skor percobaan pertama tersebut tercatat di Peringkat Global sesuai urutan *tie-breaker* BKN.

### CUJ 4: Pengerjaan Ulang (Re-Test) Tanpa Mengubah Peringkat Resmi

*   **Given**: Pengguna sudah pernah menyelesaikan percobaan pertama pada sebuah paket Tryout CAT atau Kuis Harian.
*   **When**: Pengguna memilih aksi **Ulangi** pada paket yang sama dan menyelesaikannya dengan skor yang lebih tinggi maupun lebih rendah.
*   **Then**: Sistem menyimpan riwayat pengerjaan ulang tersebut sebagai sesi latihan mandiri beserta pembahasannya, tetapi posisi dan skor pengguna pada Peringkat Global resmi tetap menggunakan hasil percobaan pertama.

### CUJ 5: Belajar Materi HOTS & Penanda Selesai

*   **Given**: Pengguna telah login dan membuka menu Materi SKD (TWK, TIU, TKP).
*   **When**: Pengguna membaca sebuah topik materi dan menekan tombol **Tandai Selesai** (*completion toggle*).
*   **Then**: Status penyelesaian topik tersimpan ke akun pengguna di database dan persentase progres belajar materi pada halaman Materi maupun Dasbor ikut diperbarui.

### CUJ 6: Impor Massal Bank Soal oleh Admin via CLI

*   **Given**: Admin memiliki berkas JSON soal SKD (seperti `alfaiz_skd_part39.json`) yang memuat soal TWK, TIU, dan TKP beserta URL gambar eksternal.
*   **When**: Admin menjalankan perintah CLI `go run . artisan import:questions <path-file.json>` di server.
*   **Then**: Sistem memvalidasi struktur tiap soal (termasuk kelengkapan bobot 1–5 pada soal TKP), mengunduh gambar soal/pembahasan ke penyimpanan lokal `public` server, menyimpan soal secara idempoten tanpa duplikasi jika perintah dijalankan ulang pada berkas yang sama, dan melaporkan jumlah soal berhasil/gagal di terminal.

--------------------------------------------------------------------------------

## Technical Plan (Architecture)

### 1. System Component Layout & Data Flow

`mauCASN.com` V1 menggunakan arsitektur **Single-Process API Backend + Static Client-Side Web App** di atas PostgreSQL tanpa ketergantungan layanan tambahan (tanpa Redis, tanpa Queue worker terpisah).

```mermaid
flowchart LR
    subgraph Clients["Klien Konsumen"]
        WebSPA["Web SPA (public/)\nHTML + --td-* CSS + Vanilla ESM\nLocalStorage Buffer"]
        MobileFuture["Aplikasi Mobile (Pasca-V1)"]
    end

    subgraph Goravel["Goravel Server (Gin Driver)"]
        StaticRoute["Static Routes (routes/web.go)\n/ -> public/index.html\n/assets/* -> public/assets\n/storage/* -> storage/app/public"]
        Middleware["API Middleware\nX-Request-ID + CORS + RateLimit + JWT"]
        Controllers["API v1 Controllers\n(/api/v1/...)"]
        Services["Domain Services\nAuth | Assessment | Leaderboard\nDashboard | Material | QuestionImport"]
        ArtisanCLI["CLI: artisan import:questions"]
    end

    subgraph Persistence["Penyimpanan Lokal & Database"]
        PG[("PostgreSQL\nTabel Transaksional &\nComposite Indexes")]
        Disk[("Local Public Disk\nstorage/app/public/questions/")]
    end

    WebSPA -->|"GET aset statis & gambar"| StaticRoute
    WebSPA -->|"JSON + Bearer JWT"| Middleware
    MobileFuture -.->|"JSON + Bearer JWT"| Middleware
    Middleware --> Controllers --> Services
    ArtisanCLI --> Services
    Services --> PG
    Services --> Disk
    StaticRoute --> Disk
```

**Batas Komponen Utama:**
1. **Static Web Host (`routes/web.go` + `public/`)**: Goravel menyajikan shell aplikasi web satu halaman (`public/index.html`, `public/assets/css/tryoutdaily.css` hasil ekstraksi `--td-*` tokens dari `styles.blade.php`, dan modul JavaScript ES6 `public/assets/js/*.js`) serta direktori gambar hasil *mirroring* (`/storage` → `./storage/app/public`). Navigasi web menggunakan Hash router ringan di sisi klien sehingga seluruh data dinamis diambil murni dari `/api/v1/...`.
2. **REST API Layer (`routes/api.go` + `app/http/controllers/api/v1/`)**: Seluruh endpoint berada di bawah prefix `/api/v1`, dilindungi middleware `RequestId` (`X-Request-ID`), `Cors`, `Throttle` (rate limiter per-IP/per-user), dan `JwtAuth` (memakai guard `user` ber-driver `jwt` bawaan `config/auth.go` dan `config/jwt.go` dengan `JWT_TTL=60` menit dan `JWT_REFRESH_TTL=20160` menit).
3. **Core Domain Services (`app/services/`)**:
   - `AssessmentService`: Mengelola siklus hidup Kuis Harian (`daily_quiz`) maupun Tryout CAT (`cat_tryout`), pembangkitan paket kuis harian otomatis per tanggal WIB (`Asia/Jakarta`), *batch UPSERT* jawaban, *lazy expiration*, serta perhitungan skor TWK/TIU/TKP.
   - `LeaderboardService`: Menyajikan Peringkat Global berbasis indeks PostgreSQL dengan aturan *tie-breaker* BKN.
   - `MaterialService` & `DashboardService`: Mengelola daftar modul/topik Materi HOTS (konten Markdown statis yang disemai/di-seed ke tabel `materials` + tabel progres `user_material_progress`) dan agregasi metrik Dasbor.
   - `QuestionImportService`: Dipanggil oleh perintah CLI `artisan import:questions` untuk memvalidasi JSON sumber, mengunduh gambar eksternal ke disk `public`, dan menyimpan soal secara idempoten.

---

### 2. Skema Database PostgreSQL (DDL Konseptual & Indeks)

Seluruh tabel menggunakan `BIGSERIAL` sebagai primary key internal dan `UUID` publik (atau `slug`) pada entitas yang terekspos di URL untuk mencegah enumerasi ID berurutan.

1. **`users`**
   - Kolom: `id BIGSERIAL PK`, `uuid UUID UNIQUE NOT NULL`, `name VARCHAR(150) NOT NULL`, `email VARCHAR(191) UNIQUE NOT NULL`, `password_hash VARCHAR(255) NOT NULL`, `role VARCHAR(20) NOT NULL DEFAULT 'user'` (`user` | `admin`), `is_name_masked BOOLEAN NOT NULL DEFAULT FALSE`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`.
2. **`import_batches`**
   - Kolom: `id BIGSERIAL PK`, `source_filename VARCHAR(255) NOT NULL`, `file_sha256 CHAR(64) UNIQUE NOT NULL`, `total_rows INT NOT NULL`, `imported_rows INT NOT NULL`, `image_failures INT NOT NULL DEFAULT 0`, `created_at TIMESTAMPTZ`.
   - Tujuan: Menjamin idempotensi impor berdasarkan hash konten berkas (`file_sha256`) atau komposit `(source_filename, source_no)`.
3. **`questions`**
   - Kolom: `id BIGSERIAL PK`, `import_batch_id BIGINT NULL FK -> import_batches(id)`, `source_key VARCHAR(191) UNIQUE NULL` (hash deterministik atau `<batch_slug>:<no>`), `subtest VARCHAR(10) NOT NULL` (`TWK` | `TIU` | `TKP`), `question_text TEXT NOT NULL`, `question_images JSONB NOT NULL DEFAULT '[]'` (array path relatif di disk `public`, mis. `["questions/abc123.png"]`), `explanation_text TEXT NOT NULL`, `explanation_images JSONB NOT NULL DEFAULT '[]'`, `has_image_warning BOOLEAN NOT NULL DEFAULT FALSE`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`.
   - Indeks: `idx_questions_subtest (subtest)`.
4. **`question_options`**
   - Kolom: `id BIGSERIAL PK`, `question_id BIGINT NOT NULL FK -> questions(id) ON DELETE CASCADE`, `option_key CHAR(1) NOT NULL` (`A`..`E`), `option_text TEXT NOT NULL`, `score_weight SMALLINT NOT NULL` (TWK/TIU: `5` untuk jawaban benar dan `0` untuk pengecoh; TKP: `1`..`5` wajib unik/lengkap sesuai objek `points`).
   - Constraint: `UNIQUE (question_id, option_key)`.
5. **`assessments`**
   - Kolom: `id BIGSERIAL PK`, `slug VARCHAR(191) UNIQUE NOT NULL`, `title VARCHAR(255) NOT NULL`, `mode VARCHAR(20) NOT NULL` (`daily_quiz` | `cat_tryout`), `quiz_date DATE NULL UNIQUE` (khusus `daily_quiz` zona WIB `Asia/Jakarta`), `duration_seconds INT NOT NULL` (`900` untuk kuis harian, `6000` untuk CAT 110 soal), `question_count INT NOT NULL` (`10` atau `110`), `pg_twk SMALLINT NOT NULL DEFAULT 65`, `pg_tiu SMALLINT NOT NULL DEFAULT 80`, `pg_tkp SMALLINT NOT NULL DEFAULT 166`, `is_published BOOLEAN NOT NULL DEFAULT TRUE`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`.
6. **`assessment_questions`**
   - Kolom: `assessment_id BIGINT NOT NULL FK -> assessments(id) ON DELETE CASCADE`, `question_id BIGINT NOT NULL FK -> questions(id)`, `seq_no SMALLINT NOT NULL` (`1..10` atau `1..110`).
   - Constraint: `PRIMARY KEY (assessment_id, seq_no)`, `UNIQUE (assessment_id, question_id)`.
7. **`attempts`**
   - Kolom: `id BIGSERIAL PK`, `uuid UUID UNIQUE NOT NULL`, `user_id BIGINT NOT NULL FK -> users(id)`, `assessment_id BIGINT NOT NULL FK -> assessments(id)`, `status VARCHAR(20) NOT NULL` (`in_progress` | `completed`), `is_official_ranking BOOLEAN NOT NULL DEFAULT FALSE`, `started_at TIMESTAMPTZ NOT NULL`, `expires_at TIMESTAMPTZ NOT NULL`, `completed_at TIMESTAMPTZ NULL`, `duration_used_seconds INT NULL`, `score_twk SMALLINT NOT NULL DEFAULT 0`, `score_tiu SMALLINT NOT NULL DEFAULT 0`, `score_tkp SMALLINT NOT NULL DEFAULT 0`, `score_total SMALLINT NOT NULL DEFAULT 0`, `passed_pg BOOLEAN NOT NULL DEFAULT FALSE`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`.
   - **Constraint & Indeks Kritis Peringkat**:
     - *Unique Partial Index* untuk mengunci aturan "hanya percobaan pertama selesai yang masuk peringkat resmi":
       `CREATE UNIQUE INDEX uq_attempts_first_official ON attempts (user_id, assessment_id) WHERE is_official_ranking = TRUE;`
     - *Unique Partial Index* untuk mencegah dua sesi ujian aktif bersamaan pada paket yang sama:
       `CREATE UNIQUE INDEX uq_attempts_active_session ON attempts (user_id, assessment_id) WHERE status = 'in_progress';`
     - *Composite Index* Peringkat Global sesuai urutan *tie-breaker* BKN:
       `CREATE INDEX idx_attempts_bkn_leaderboard ON attempts (assessment_id, passed_pg DESC, score_total DESC, score_tkp DESC, score_tiu DESC, score_twk DESC, duration_used_seconds ASC, completed_at ASC) WHERE is_official_ranking = TRUE AND status = 'completed';`
8. **`attempt_answers`**
   - Kolom: `attempt_id BIGINT NOT NULL FK -> attempts(id) ON DELETE CASCADE`, `question_id BIGINT NOT NULL FK -> questions(id)`, `selected_option CHAR(1) NULL` (`A`..`E` atau `NULL` jika dikosongkan), `is_doubtful BOOLEAN NOT NULL DEFAULT FALSE`, `score_awarded SMALLINT NOT NULL DEFAULT 0`, `updated_at TIMESTAMPTZ NOT NULL`.
   - Constraint: `PRIMARY KEY (attempt_id, question_id)`.
9. **`materials` & `user_material_progress`**
   - `materials`: `id BIGSERIAL PK`, `slug VARCHAR(191) UNIQUE NOT NULL`, `subtest VARCHAR(10) NOT NULL` (`INTRO` | `TWK` | `TIU` | `TKP`), `module_title VARCHAR(191) NOT NULL`, `topic_title VARCHAR(191) NOT NULL`, `sort_order INT NOT NULL`, `read_minutes SMALLINT NOT NULL DEFAULT 5`, `content_markdown TEXT NOT NULL`.
   - `user_material_progress`: `user_id BIGINT NOT NULL FK -> users(id)`, `material_id BIGINT NOT NULL FK -> materials(id)`, `completed_at TIMESTAMPTZ NOT NULL`, `PRIMARY KEY (user_id, material_id)`.

---

### 3. Siklus Hidup Engine `Assessment`, Timer Server, & Lazy Expiration

```text
[Mulai Ujian] -> Cek attempt status='in_progress' milik user pada assessment tersebut
   ├── Jika ada & now() <= expires_at -> Kembalikan attempt aktif + jawaban tersimpan (Resume)
   ├── Jika ada & now() > expires_at  -> Jalankan FinalizeAttempt() otomatis (Lazy Expiration), lalu buat attempt baru jika diminta Re-test
   └── Jika belum ada                 -> Buat baris attempts (started_at = now(), expires_at = now() + duration_seconds)

[Batch Auto-Save] -> PATCH /api/v1/attempts/{uuid}/answers (tiap 15 detik / tiap 5 perubahan / saat pindah tab)
   ├── Jika now() > expires_at + 10s (grace window jaringan) -> Tolak perubahan baru, jalankan FinalizeAttempt(), kembalikan status 'completed'
   └── Jika masih valid -> Batch UPSERT ke attempt_answers ON CONFLICT (attempt_id, question_id) DO UPDATE

[Submit / Lazy Read] -> POST /api/v1/attempts/{uuid}/submit (atau GET attempt saat now() > expires_at)
   └── Transaksi DB tunggal (SELECT ... FOR UPDATE pada baris attempts):
       1. Hitung score_twk, score_tiu, score_tkp, score_total dari JOIN attempt_answers + question_options
       2. Evaluasi passed_pg:
          - Untuk cat_tryout: (score_twk >= pg_twk AND score_tiu >= pg_tiu AND score_tkp >= pg_tkp)
          - Untuk daily_quiz (10 soal campuran/tematik): score_total >= 70% dari skor maksimum paket
       3. Cek apakah sudah ada baris dengan is_official_ranking = TRUE untuk (user_id, assessment_id); jika belum ada, set is_official_ranking = TRUE (dilindungi uq_attempts_first_official)
       4. Set completed_at = LEAST(now(), expires_at), duration_used_seconds, status = 'completed'
```

---

### 4. Kontrak REST API (`/api/v1/...`) & Keamanan Anti-Scraping

Seluruh respons JSON mengikuti amplop seragam:
- Sukses: `{"data": ..., "meta": {"request_id": "..."}}`
- Gagal: `{"error": {"code": "VALIDATION_ERROR", "message": "...", "details": ...}, "meta": {"request_id": "..."}}`

| Grup | Method & Path | Auth | Perilaku Utama |
| :--- | :--- | :--- | :--- |
| **Auth** | `POST /api/v1/auth/register` | Publik (Rate-limited) | Validasi input, hash bcrypt via `facades.Hash()`, terbitkan JWT. |
| | `POST /api/v1/auth/login` | Publik (Rate-limited) | Verifikasi kredensial, terbitkan JWT (`facades.Auth(ctx).Login`). |
| | `POST /api/v1/auth/refresh` | Bearer JWT (Refresh window) | Perbarui token via `facades.Auth(ctx).Refresh()`. |
| | `POST /api/v1/auth/logout` | Bearer JWT | Invalidate sesi token via `facades.Auth(ctx).Logout()`. |
| | `GET /api/v1/me` & `PATCH /api/v1/me` | Bearer JWT | Profil pengguna, ubah nama/password, dan toggle `is_name_masked`. |
| **Dasbor** | `GET /api/v1/dashboard` | Bearer JWT | Agregat SQL: total tes selesai, rata-rata nilai, nilai tertinggi, rata-rata skor TWK/TIU/TKP terbaru vs PG, progres materi, status kuis harian hari ini, & 5 riwayat terakhir. |
| **Kuis Harian** | `GET /api/v1/daily-quiz/today` | Bearer JWT | Ambil (atau bangkitkan secara malas/deterministik dengan `INSERT ... ON CONFLICT (quiz_date) DO NOTHING` dari bank soal) kuis 10 soal tanggal berjalan (`Asia/Jakarta`) beserta status pengerjaan user. |
| **Tryout CAT** | `GET /api/v1/tryouts` | Bearer JWT | Daftar katalog paket Tryout CAT 110 soal + status percobaan user. |
| | `GET /api/v1/tryouts/{slug}` | Bearer JWT | Detail aturan paket, Passing Grade, dan riwayat percobaan user pada paket tersebut. |
| **Attempt Engine** | `POST /api/v1/assessments/{slug}/attempts` | Bearer JWT | Mulai ujian baru atau kembalikan sesi `in_progress` yang masih aktif. |
| | `GET /api/v1/attempts/{uuid}` | Bearer JWT | Ambil soal ujian + jawaban tersimpan + `server_now` & `expires_at`. **Aturan Anti-Scraping**: Selama `status == 'in_progress'`, server **DILARANG** menyertakan `score_weight`, kunci jawaban, maupun `explanation_text`/`explanation_images`. |
| | `PATCH /api/v1/attempts/{uuid}/answers` | Bearer JWT | Payload array `[{"question_id": 12, "selected_option": "C", "is_doubtful": false}]` (maks 110 item); eksekusi *batch UPSERT*. |
| | `POST /api/v1/attempts/{uuid}/submit` | Bearer JWT | Finalisasi ujian secara idempoten dan kembalikan ringkasan skor. |
| | `GET /api/v1/attempts/{uuid}/review` | Bearer JWT | Hanya diizinkan jika `status == 'completed'`; mengembalikan ke-10/110 soal lengkap dengan `score_weight` tiap opsi, jawaban benar, dan pembahasan. |
| **Riwayat & Peringkat** | `GET /api/v1/history` | Bearer JWT | Daftar terpaginasi seluruh attempt selesai (`mode=daily_quiz|cat_tryout`, filter percobaan pertama vs *re-test*). |
| | `GET /api/v1/assessments/{slug}/leaderboard` | Bearer JWT | Peringkat Global terpaginasi (50 baris/halaman) + baris posisi user sendiri (`my_rank`). Nama user yang mengaktifkan `is_name_masked` disamarkan di server (mis. `Pe***ng`). |
| **Materi HOTS** | `GET /api/v1/materials` | Bearer JWT | Pohon modul & topik materi SKD beserta status `is_completed` milik user. |
| | `GET /api/v1/materials/{slug}` | Bearer JWT | Konten Markdown topik materi + navigasi topik sebelum/sesudah. |
| | `POST /api/v1/materials/{slug}/toggle-complete` | Bearer JWT | Toggle selesai/belum selesai pada `user_material_progress`. |

---

### 5. Spesifikasi CLI Impor Soal (`artisan import:questions`)

- **Signature**: `go run . artisan import:questions {file} {--tryout-slug=} {--tryout-title=} {--dry-run}`
- **Pemetaan Format `alfaiz_skd_part39.json`**:
  - `"Tes Wawasan Kebangsaan"` → `TWK`; `"Tes Intelegensi Umum"` → `TIU`; `"Tes Karakteristik Pribadi"` → `TKP`.
  - Untuk `TWK` & `TIU`: wajib memiliki `correctAnswer` $\in \{\text{A, B, C, D, E}\}$; opsi yang cocok diberi `score_weight = 5`, opsi lain `0`.
  - Untuk `TKP`: wajib memiliki objek `points` dengan kelima kunci `A..E` bernilai integer `1..5` (jika `points` tidak ada pada soal TKP, baris ditolak pada validasi sebelum transaksi komitmen).
  - **Mirroring Gambar**: Setiap URL pada `questionImages` dan `pembahasanImages` diunduh menggunakan HTTP client Goravel (`timeout: 15s`, skema wajib `http`/`https`, ukuran maks `5 MB`, validasi *magic bytes* MIME `image/png`, `image/jpeg`, `image/webp`, `image/gif`) lalu disimpan ke `storage/app/public/questions/<sha256>.<ext>`. Jika unduhan gambar gagal (mis. 404 di server asal), soal tetap dapat disimpan dengan `has_image_warning = TRUE` dan dicatat pada ringkasan `image_failures` agar admin dapat meninjau tanpa menggagalkan ratusan soal lain dalam berkas yang sama.
  - Bila `--tryout-slug` disertakan dan jumlah soal valid adalah 110, importer otomatis membuat/memperbarui entitas `assessments` (`mode = 'cat_tryout'`) beserta pemetaan `assessment_questions` (`seq_no 1..110`).

---

### 6. Adaptasi Klien Web `TryoutDaily` (`public/`)

- **Tanpa Build Step Tambahan**: Menggunakan HTML5 (`public/index.html`), CSS murni hasil ekstraksi langsung sistem desain `TryoutDaily` (`public/assets/css/tryoutdaily.css` berisi `--td-canvas`, `--td-navy`, `--td-crimson`, `.td-topbar`, `.td-card`, grid nomor soal CAT), dan modul JavaScript ES6 (`public/assets/js/app.js`, `api.js`, `exam-runner.js`).
- **Ketahanan Jaringan saat Ujian (`exam-runner.js`)**: Setiap klik opsi A–E atau tombol *Ragu-ragu* langsung disimpan ke `localStorage` (`maucasn_draft_{attempt_uuid}`) dan ditandai *dirty*. Loop sinkronisasi mengirim *batch* jawaban *dirty* ke `PATCH /api/v1/attempts/{uuid}/answers` setiap 15 detik, saat jumlah perubahan mencapai 5 soal, pada event `visibilitychange`, dan tepat sebelum memanggil `POST .../submit`.
- **Menu Placeholder Statis**: Tautan navigasi untuk fitur pasca-V1 (seperti Komunitas atau info Status Akses Penuh Nonprofit) dirender statis di UI web dengan penanda "Akses Gratis Penuh / Segera Hadir" tanpa memanggil endpoint backend.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Keamanan & Privasi**:
    *   Password di-hash menggunakan Bcrypt via `facades.Hash()`.
    *   Kunci jawaban (`score_weight`) dan teks pembahasan tidak pernah dikirim ke klien sebelum attempt berstatus `completed`.
    *   Penyamaran nama (`is_name_masked`) dilakukan di serializer server sehingga nama asli tidak bocor di payload JSON `/leaderboard`.
    *   Rate limiting diterapkan pada endpoint autentikasi (maks 10 req/menit/IP) dan endpoint API ujian (maks 120 req/menit/user).
*   **Performa & Konfigurasi Server**:
    *   `request_timeout` pada `config/http.go` dinaikkan dari default `3` detik menjadi `15` detik (dapat dikonfigurasi via `HTTP_REQUEST_TIMEOUT`) untuk mengakomodasi koneksi seluler lambat saat submit 110 soal.
    *   Query Peringkat Global memanfaatkan `idx_attempts_bkn_leaderboard` sehingga pembacaan halaman Top 50 tidak memerlukan *full table sort*.
*   **Observabilitas**:
    *   `config/logging.go` dikonfigurasi menggunakan JSON structured formatter (dikendalikan env `LOG_FORMAT=json`) dengan menyertakan `request_id` (`X-Request-ID`), `user_id`, `method`, `path`, `status`, dan `duration_ms`.

### Risks & Mitigations

| Risiko | Dampak / Kondisi Gagal | Mitigasi V1 |
| :--- | :--- | :--- |
| **Putus koneksi internet di tengah Tryout CAT 110 soal** | Jawaban terbaru belum terkirim ke server atau waktu habis saat offline. | Buffer `localStorage` di klien dengan retry otomatis saat online; server menerima jawaban selama dalam `expires_at + 10s` (*grace window*) dan melakukan *lazy finalization* atas jawaban yang sudah masuk jika pengguna tidak kembali. |
| **Double-submit atau dua tab ujian terbuka bersamaan** | Skor ganda masuk ke Peringkat Global atau sesi tumpang tindih. | Dikunci di level PostgreSQL dengan `uq_attempts_active_session` (`WHERE status = 'in_progress'`) dan `uq_attempts_first_official` (`WHERE is_official_ranking = TRUE`) serta `SELECT ... FOR UPDATE` saat submit. |
| **Gambar eksternal pada JSON sumber mati (404) saat impor** | Proses impor berhenti di tengah jalan atau gambar soal rusak saat ujian. | Importer memvalidasi MIME/ukuran, menyalin gambar ke disk lokal `public`, menandai `has_image_warning = TRUE` bila gagal unduh tanpa membatalkan transaksi batch, dan mencetak laporan baris bermasalah di CLI. |
| **Scraping bank soal melalui REST API gratis** | Seluruh soal dan pembahasan disedot bot secara otomatis. | Wajib autentikasi JWT, rate limiting ketat pada pembuatan attempt, dan pemisahan mutlak payload soal ujian (`GET /attempts/{uuid}`) dari payload pembahasan (`GET /attempts/{uuid}/review`). |

--------------------------------------------------------------------------------

## Alternatives Considered

### Alternative A: Porting Tampilan Blade ke Go HTML Template di Goravel + REST API `/api/v1/...` (Dual-Adapter)

*   **Pros**: Konversi tampilan `TryoutDaily` berbasis Blade ke template HTML server-rendered di Goravel bersifat 1:1 pada struktur markup tanpa perlu menulis state management client-side di JavaScript.
*   **Cons**: Backend Goravel harus memelihara dua lapisan presentasi sekaligus (route Web HTML berbasis cookie/session dan route `/api/v1/...` JSON berbasis JWT), sehingga setiap penambahan atau perubahan fitur menyentuh dua set controller dan middleware.
*   **Reason for Rejection**: Rejected by author: Memilih arsitektur murni REST API `/api/v1/...` dengan klien web client-side di `public/` agar Web dan calon aplikasi Mobile mengonsumsi satu kontrak API dan satu mekanisme autentikasi (JWT) yang persis sama tanpa duplikasi lapisan presentasi di server.

### Alternative B: Memisahkan Repositori Backend Goravel dari Repositori UI Web

*   **Pros**: Repositori Goravel hanya berisi kode Go murni (API, migrasi database, dan CLI `artisan`), menjaga batas kode backend tetap ramping.
*   **Cons**: Pengujian end-to-end dan deployment membutuhkan koordinasi lintas dua repositori serta konfigurasi server/runtime terpisah sejak hari pertama.
*   **Reason for Rejection**: Rejected by author: Menyertakan aset klien web ringan (HTML + CSS `--td-*` + ES6 modules tanpa build pipeline Node.js) langsung di `public/` dalam repositori yang sama memungkinkan aplikasi dijalankan, diuji secara visual, dan di-deploy sebagai satu kesatuan.

### Alternative C: Modul Terpisah antara Kuis Harian (10 Soal) dan Tryout CAT (110 Soal)

*   **Pros**: Skema tabel dan endpoint masing-masing fitur terlihat spesifik untuk ukurannya (kuis singkat vs ujian panjang).
*   **Cons**: Menggandakan logika penilaian SKD (TWK/TIU biner 5/0 vs TKP bobot 1–5), validasi batas waktu server, struktur penyimpanan jawaban, serta serializer halaman pembahasan.
*   **Reason for Rejection**: Rejected by author: Menyatukan keduanya ke dalam satu domain `Assessment` (`mode: daily_quiz | cat_tryout`) memangkas separuh kode domain dan memastikan halaman Riwayat, Re-test, serta Pembahasan bekerja konsisten di kedua mode.

### Alternative D: Dual-Storage Auto-Save (Kolom JSONB Sementara di `attempts` + Flush ke `attempt_answers` saat Submit)

*   **Pros**: Setiap siklus autosave hanya memperbarui satu baris pada tabel `attempts`.
*   **Cons**: Menimbulkan risiko *lost update* apabila dua request autosave datang berdekatan tanpa *optimistic locking*, serta memaksa pembuatan *background sweeper/cron job* untuk mem-flush dan menilai sesi ujian yang ditinggalkan pengguna hingga kedaluwarsa.
*   **Reason for Rejection**: Rejected by author: *Batch UPSERT* langsung ke `attempt_answers` per `(attempt_id, question_id)` dipadukan dengan *lazy expiration* berbasis `expires_at` server menghilangkan risiko penimpaan jawaban lintas soal dan meniadakan kebutuhan *sweeper job* di V1.

### Alternative E: Queue Worker & Tabel Pre-Aggregated untuk Peringkat V1

*   **Pros**: Pembacaan papan peringkat skala sangat besar (ratusan ribu peserta serentak) tidak melakukan agregasi pada tabel `attempts`.
*   **Cons**: Mengharuskan pengoperasian worker antrean terpisah (atau Redis), memperkenalkan *eventual consistency* (jeda munculnya peringkat setelah submit), dan menambah kompleksitas kegagalan job pada rilis awal.
*   **Reason for Rejection**: Rejected by author: Karena V1 difokuskan pada Peringkat Global (hanya percobaan pertama), penggunaan *unique partial index* (`uq_attempts_first_official`) dan *composite index* sesuai urutan *tie-breaker* BKN (`idx_attempts_bkn_leaderboard`) di PostgreSQL sudah mampu melayani query Top 50 dalam hitungan milidetik tanpa worker tambahan.

### Alternative F: Menyimpan Hotlink Gambar Eksternal Langsung dari JSON Sumber & Upload Soal via Panel Web Admin

*   **Pros**: Proses impor tidak memerlukan ruang disk lokal maupun unduhan HTTP saat ingesti, dan admin non-teknis dapat mengunggah berkas lewat browser.
*   **Cons**: Tautan gambar pihak ketiga pada berkas JSON sumber rawan mati (404) atau memblokir *hotlinking*, sedangkan endpoint HTTP upload untuk berkas ribuan baris beserta unduhan gambar rentan terkena *HTTP request timeout* dan membutuhkan UI/RBAC admin penuh.
*   **Reason for Rejection**: Rejected by author: Menyalin (*mirror*) gambar ke disk lokal `public` melalui `QuestionImportService` yang dipanggil lewat CLI `artisan import:questions` menjamin ketersediaan aset gambar jangka panjang tanpa membebani lingkup V1 dengan pembuatan UI admin web.

--------------------------------------------------------------------------------

### Additional Resources

*   Referensi konsep dan hasil sintesis brainstorming: [concepts_brief.md](../../concepts_brief.md)
*   Laporan audit review desain awal: [consolidated_review_report.md](../../consolidated_review_report.md)
*   Referensi sistem desain UI/UX (`--td-*` CSS tokens & struktur halaman): prototipe `TryoutDaily` (`_tryoutdaily_build/resources/views/mahasiswa/tryout/`)
*   Referensi skema bank soal JSON sumber (TWK/TIU `correctAnswer` & TKP `points` 1–5): `alfaiz_skd_part39.json`

### Future Improvements

*   **Peringkat Multi-Level (Pasca-V1)**: Menambahkan atribut profil Provinsi, Kabupaten/Kota, dan Instansi tujuan untuk mendukung filter peringkat regional/instansi setelah basis pengguna aktif bertumbuh.
*   **Migrasi Object Storage S3-Compatible (Cloudflare R2 / MinIO)**: Mengganti driver `public` lokal pada `config/filesystems.go` ke driver S3/CDN zero-egress tanpa mengubah data soal (karena database hanya menyimpan path relatif gambar).
*   **Aplikasi Mobile & Endpoint `/api/v1/capabilities`**: Membangun klien mobile (Android/iOS) di atas kontrak `/api/v1/...` yang sama beserta kontrol visibilitas fitur lintas versi aplikasi.
*   **Fitur Komunitas, Gamifikasi Poin/Misi, & AI Daily Assistant**: Menambahkan forum diskusi per soal, streak/misi belajar, serta asisten AI berkuota ketat setelah model pendanaan/sponsor nonprofit siap.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Target Files to Create/Modify

*(Seluruh path relatif di bawah ini mengacu ke root repositori `mauCASN.com`.)*

#### A. Konfigurasi & Bootstrap Framework Goravel

1. `./.env.example` (Modify)
   *   **Type / Scope**: Environment Configuration Template
   *   **Proposed Changes**: Menambahkan variabel contoh `JWT_SECRET`, `JWT_TTL=60`, `JWT_REFRESH_TTL=20160`, `DB_SSLMODE=disable`, `LOG_FORMAT=json`, `HTTP_REQUEST_TIMEOUT=15`, dan `APP_TIMEZONE=Asia/Jakarta` agar setup environment developer baru lengkap tanpa perlu menebak kunci konfigurasi.

2. `./config/auth.go` (Modify)
   *   **Type / Scope**: Auth Guard Configuration
   *   **Proposed Changes**: Mengikat `"model": &models.User{}` pada provider `"user"` (`driver: "orm"`) agar guard `"user"` (`driver: "jwt"`) dapat memuat dan memetakan entitas `User` dari PostgreSQL secara otomatis saat `facades.Auth(ctx).User(&user)` dipanggil.

3. `./config/cors.go` (Modify)
   *   **Type / Scope**: HTTP CORS Configuration
   *   **Proposed Changes**: Mengisi `"paths": []string{"api/*"}` dan `"exposed_headers": []string{"X-Request-ID", "Authorization"}` agar klien web maupun aplikasi mobile masa depan dapat mengakses `/api/v1/...` dan membaca header korelasi `X-Request-ID` serta pembaruan token.

4. `./config/database.go` (Modify)
   *   **Type / Scope**: PostgreSQL Connection Configuration
   *   **Proposed Changes**: Mengubah `"sslmode": "disable"` yang saat ini di-*hardcode* menjadi `config.Env("DB_SSLMODE", "disable")` supaya koneksi lokal tetap berjalan tanpa SSL sementara deployment production dapat mengaktifkan `require`.

5. `./config/http.go` (Modify)
   *   **Type / Scope**: HTTP Server Timeout Configuration
   *   **Proposed Changes**: Mengubah `"request_timeout": 3` menjadi `config.Env("HTTP_REQUEST_TIMEOUT", 15)` agar proses submit Tryout CAT 110 soal pada jaringan seluler berlatensi tinggi tidak terputus prematur.

6. `./config/logging.go` (Modify)
   *   **Type / Scope**: Structured Logging Configuration
   *   **Proposed Changes**: Mengubah `"formatter": "text"` pada kanal `single` dan `daily` menjadi `config.Env("LOG_FORMAT", "json")` agar seluruh log produksi terstruktur dalam JSON dan mudah ditelusuri menggunakan `request_id`.

7. `./bootstrap/commands.go` (Create)
   *   **Type / Scope**: Console Command Registry
   *   **Proposed Changes**: Mendefinisikan fungsi `Commands() []console.Command` yang mendaftarkan `&commands.ImportQuestions{}` dan `&commands.SeedMaterials{}` sehingga perintah CLI kustom dikenali oleh `./artisan`.

8. `./bootstrap/seeders.go` (Create)
   *   **Type / Scope**: Database Seeder Registry
   *   **Proposed Changes**: Mendefinisikan fungsi `Seeders() []seeder.Seeder` yang mendaftarkan `&seeders.MaterialSeeder{}` untuk menyemai modul dan topik awal Materi SKD HOTS (Pengantar, TWK, TIU, TKP).

9. `./bootstrap/migrations.go` (Modify)
   *   **Type / Scope**: Database Migration Registry
   *   **Proposed Changes**: Mendaftarkan secara berurutan ke-9 migrasi domain baru (`CreateUsersTable`, `CreateImportBatchesTable`, `CreateQuestionsTable`, `CreateQuestionOptionsTable`, `CreateAssessmentsTable`, `CreateAssessmentQuestionsTable`, `CreateAttemptsTable`, `CreateAttemptAnswersTable`, `CreateMaterialsTables`) setelah `M20210101000001CreateJobsTable`.

10. `./bootstrap/app.go` (Modify)
    *   **Type / Scope**: Application Bootstrapper
    *   **Proposed Changes**: Menambahkan pemanggilan `routes.Api()` di dalam `WithRouting(...)`, mendaftarkan `WithCommands(Commands)` dan `WithSeeders(Seeders)`, serta mendaftarkan middleware global `RequestId` melalui `WithMiddleware(...)` dan konfigurasi rate limiter aplikasi.

#### B. Skema Migrasi PostgreSQL & Seeder

11. `./database/migrations/20261211000001_create_users_table.go` (Create)
    *   **Type / Scope**: Database Migration
    *   **Proposed Changes**: Membuat tabel `users` (`id`, `uuid`, `name`, `email` unik, `password_hash`, `role`, `is_name_masked`, `created_at`, `updated_at`) untuk menyimpan akun peserta dan admin.

12. `./database/migrations/20261211000002_create_import_batches_table.go` (Create)
    *   **Type / Scope**: Database Migration
    *   **Proposed Changes**: Membuat tabel `import_batches` (`id`, `source_filename`, `file_sha256` unik, `total_rows`, `imported_rows`, `image_failures`, `created_at`) untuk menjamin idempotensi dan jejak audit CLI impor soal.

13. `./database/migrations/20261211000003_create_questions_table.go` (Create)
    *   **Type / Scope**: Database Migration
    *   **Proposed Changes**: Membuat tabel `questions` (`id`, `import_batch_id`, `source_key` unik, `subtest`, `question_text`, `question_images` JSONB, `explanation_text`, `explanation_images` JSONB, `has_image_warning`, timestamps) beserta indeks `idx_questions_subtest`.

14. `./database/migrations/20261211000004_create_question_options_table.go` (Create)
    *   **Type / Scope**: Database Migration
    *   **Proposed Changes**: Membuat tabel `question_options` (`id`, `question_id` FK cascade, `option_key` A–E, `option_text`, `score_weight` SMALLINT) dengan constraint `UNIQUE (question_id, option_key)` agar baik soal biner TWK/TIU (5/0) maupun soal berbobot TKP (1–5) disimpan seragam.

15. `./database/migrations/20261211000005_create_assessments_table.go` (Create)
    *   **Type / Scope**: Database Migration
    *   **Proposed Changes**: Membuat tabel `assessments` (`id`, `slug` unik, `title`, `mode` `daily_quiz|cat_tryout`, `quiz_date` unik nullable, `duration_seconds`, `question_count`, `pg_twk`, `pg_tiu`, `pg_tkp`, `is_published`, timestamps).

16. `./database/migrations/20261211000006_create_assessment_questions_table.go` (Create)
    *   **Type / Scope**: Database Migration
    *   **Proposed Changes**: Membuat tabel penghubung `assessment_questions` (`assessment_id`, `question_id`, `seq_no`) dengan `PRIMARY KEY (assessment_id, seq_no)` dan `UNIQUE (assessment_id, question_id)`.

17. `./database/migrations/20261211000007_create_attempts_table.go` (Create)
    *   **Type / Scope**: Database Migration
    *   **Proposed Changes**: Membuat tabel `attempts` beserta raw SQL DDL pada `Up()` untuk tiga indeks PostgreSQL kritis: *unique partial index* `uq_attempts_first_official` (`WHERE is_official_ranking = TRUE`), *unique partial index* `uq_attempts_active_session` (`WHERE status = 'in_progress'`), dan *composite index* `idx_attempts_bkn_leaderboard` sesuai urutan *tie-breaker* BKN.

18. `./database/migrations/20261211000008_create_attempt_answers_table.go` (Create)
    *   **Type / Scope**: Database Migration
    *   **Proposed Changes**: Membuat tabel `attempt_answers` (`attempt_id`, `question_id`, `selected_option`, `is_doubtful`, `score_awarded`, `updated_at`) dengan `PRIMARY KEY (attempt_id, question_id)` sebagai target operasi *batch UPSERT* `ON CONFLICT DO UPDATE`.

19. `./database/migrations/20261211000009_create_materials_tables.go` (Create)
    *   **Type / Scope**: Database Migration
    *   **Proposed Changes**: Membuat tabel `materials` (daftar modul/topik SKD HOTS berformat Markdown) dan `user_material_progress` (`PRIMARY KEY (user_id, material_id)`) untuk menyimpan penanda selesai baca tiap pengguna.

20. `./database/seeders/material_seeder.go` (Create)
    *   **Type / Scope**: Database Seeder
    *   **Proposed Changes**: Menyemai topik awal Materi SKD HOTS (Pengantar SKD & Cara Kerja Skor TKP 1–5, modul inti TWK, TIU, dan TKP) secara idempoten (`FirstOrCreate` berdasarkan `slug`) sehingga menu Materi langsung berfungsi setelah instalasi.

#### C. Model ORM (`app/models/`)

21. `./app/models/user.go` (Create)
    *   **Type / Scope**: ORM Model
    *   **Proposed Changes**: Mendefinisikan struct `User` beserta fungsi pembantu `DisplayName()` yang mengembalikan nama tersamar (mis. `Pe***ng`) ketika `IsNameMasked == true` untuk menjaga privasi di papan peringkat.

22. `./app/models/import_batch.go` (Create)
    *   **Type / Scope**: ORM Model
    *   **Proposed Changes**: Mendefinisikan struct `ImportBatch` untuk memetakan riwayat berkas JSON yang diimpor.

23. `./app/models/question.go` (Create)
    *   **Type / Scope**: ORM Model
    *   **Proposed Changes**: Mendefinisikan struct `Question` dan `QuestionOption` dengan relasi `Options []QuestionOption`, serta metode proyeksi aman `ToExamDTO()` (tanpa `ScoreWeight` dan tanpa `ExplanationText`) vs `ToReviewDTO()` (lengkap dengan bobot dan pembahasan).

24. `./app/models/assessment.go` (Create)
    *   **Type / Scope**: ORM Model
    *   **Proposed Changes**: Mendefinisikan struct `Assessment` dan `AssessmentQuestion` untuk memetakan paket Kuis Harian dan Tryout CAT.

25. `./app/models/attempt.go` (Create)
    *   **Type / Scope**: ORM Model
    *   **Proposed Changes**: Mendefinisikan struct `Attempt` dan `AttemptAnswer` beserta pemeriksaan batas waktu (`IsExpired(now)` dan `WithinGraceWindow(now, grace)`).

26. `./app/models/material.go` (Create)
    *   **Type / Scope**: ORM Model
    *   **Proposed Changes**: Mendefinisikan struct `Material` dan `UserMaterialProgress` untuk modul bacaan HOTS.

#### D. Domain Services & Console Command (`app/services/` & `app/console/`)

27. `./app/services/auth_service.go` (Create)
    *   **Type / Scope**: Domain Service
    *   **Proposed Changes**: Menyediakan fungsi `Register`, `Login`, `UpdateProfile`, dan `ChangePassword` menggunakan `facades.Hash()` dan `facades.Auth(ctx)`.

28. `./app/services/assessment_service.go` (Create)
    *   **Type / Scope**: Domain Service
    *   **Proposed Changes**: Mengimplementasikan logika inti ujian: `GetOrGenerateDailyQuiz(dateWIB)` (memilih 10 soal proporsional TWK/TIU/TKP secara deterministik per tanggal WIB), `StartOrResumeAttempt`, `BatchUpsertAnswers` (raw SQL `INSERT INTO attempt_answers ... ON CONFLICT (attempt_id, question_id) DO UPDATE`), `FinalizeAttempt` (transaksi `SELECT ... FOR UPDATE`, kalkulasi skor TWK/TIU/TKP, evaluasi Passing Grade, penentuan `is_official_ranking`, dan *lazy expiration* jika waktu habis), serta `GetAttemptReview`.

29. `./app/services/leaderboard_service.go` (Create)
    *   **Type / Scope**: Domain Service
    *   **Proposed Changes**: Mengimplementasikan `GetGlobalLeaderboard(assessmentSlug, userID, page, perPage)` yang mengeksekusi query peringkat terurut sesuai *tie-breaker* BKN memanfaatkan `idx_attempts_bkn_leaderboard` sekaligus menghitung baris peringkat pribadi `my_rank`.

30. `./app/services/dashboard_service.go` (Create)
    *   **Type / Scope**: Domain Service
    *   **Proposed Changes**: Mengimplementasikan `GetSummary(userID)` dengan query agregat SQL untuk menghitung total tes selesai, rata-rata skor, skor tertinggi, rata-rata subtes TWK/TIU/TKP terhadap Passing Grade, persentase penyelesaian materi, dan 5 riwayat attempt terakhir.

31. `./app/services/material_service.go` (Create)
    *   **Type / Scope**: Domain Service
    *   **Proposed Changes**: Mengimplementasikan `ListWithProgress(userID)`, `GetBySlug(slug, userID)`, dan `ToggleComplete(slug, userID)`.

32. `./app/services/question_import_service.go` (Create)
    *   **Type / Scope**: Domain Service
    *   **Proposed Changes**: Mengimplementasikan parser dan validator berkas JSON format `alfaiz_skd_part39.json` (mendukung `correctAnswer` biner TWK/TIU dan peta `points` 1–5 wajib untuk TKP), pengunduh gambar eksternal ke `facades.Storage().Disk("public")` (`questions/<sha256>.<ext>`) dengan validasi MIME dan batas 5 MB, serta opsional perakitan otomatis paket `cat_tryout` 110 soal.

33. `./app/console/commands/import_questions.go` (Create)
    *   **Type / Scope**: Artisan Console Command
    *   **Proposed Changes**: Menyediakan antarmuka CLI `artisan import:questions {file} {--tryout-slug=} {--tryout-title=} {--dry-run}` yang memanggil `QuestionImportService` dan mencetak ringkasan hasil impor ke terminal.

34. `./app/console/commands/seed_materials.go` (Create)
    *   **Type / Scope**: Artisan Console Command
    *   **Proposed Changes**: Menyediakan perintah praktis `artisan materials:seed` untuk menjalankan `MaterialSeeder` tanpa menyentuh data pengguna atau riwayat ujian.

#### E. HTTP Middleware, Response Envelope, Controllers, & Routes

35. `./app/http/responses/api_response.go` (Create)
    *   **Type / Scope**: HTTP JSON Serializer Helper
    *   **Proposed Changes**: Menyediakan helper seragam `Success(ctx, status, data)` dan `Error(ctx, status, code, message, details)` yang selalu menyertakan `meta.request_id` dari header `X-Request-ID`.

36. `./app/http/middleware/request_id.go` (Create)
    *   **Type / Scope**: HTTP Middleware
    *   **Proposed Changes**: Membaca atau membangkitkan UUID `X-Request-ID` pada setiap request, menyimpannya di konteks request, mengembalikannya di response header, dan mencatat satu baris structured log (`request_id`, `method`, `path`, `status`, `duration_ms`).

37. `./app/http/middleware/jwt_auth.go` (Create)
    *   **Type / Scope**: HTTP Middleware
    *   **Proposed Changes**: Memvalidasi header `Authorization: Bearer <token>` melalui `facades.Auth(ctx).Parse(token)`, memuat `models.User` aktif ke konteks request, atau menolak dengan HTTP `401 UNAUTHORIZED` beramplop standar.

38. `./app/http/controllers/api/v1/auth_controller.go` (Create)
    *   **Type / Scope**: REST API Controller
    *   **Proposed Changes**: Menangani `Register`, `Login`, `Refresh`, `Logout`, `Me`, dan `UpdateMe`.

39. `./app/http/controllers/api/v1/dashboard_controller.go` (Create)
    *   **Type / Scope**: REST API Controller
    *   **Proposed Changes**: Menangani `GET /api/v1/dashboard`.

40. `./app/http/controllers/api/v1/assessment_controller.go` (Create)
    *   **Type / Scope**: REST API Controller
    *   **Proposed Changes**: Menangani `TodayDailyQuiz`, `ListTryouts`, `GetTryoutDetail`, `StartAttempt`, `GetAttempt`, `BatchSaveAnswers`, `SubmitAttempt`, `GetAttemptReview`, dan `ListHistory`.

41. `./app/http/controllers/api/v1/leaderboard_controller.go` (Create)
    *   **Type / Scope**: REST API Controller
    *   **Proposed Changes**: Menangani `GET /api/v1/assessments/{slug}/leaderboard`.

42. `./app/http/controllers/api/v1/material_controller.go` (Create)
    *   **Type / Scope**: REST API Controller
    *   **Proposed Changes**: Menangani `ListMaterials`, `GetMaterial`, dan `ToggleComplete`.

43. `./app/http/controllers/user_controller.go` (Delete)
    *   **Type / Scope**: Unused Scaffold Controller
    *   **Proposed Changes**: Menghapus controller contoh bawaan scaffold Goravel (`/users` kosong) agar tidak meninggalkan endpoint mati di luar kontrak `/api/v1/...`.

44. `./routes/api.go` (Create)
    *   **Type / Scope**: API Route Definitions
    *   **Proposed Changes**: Mendefinisikan grup route `/api/v1` beserta konfigurasi rate limiter (`auth` 10 req/menit/IP; `api` 120 req/menit/user) dan memasang middleware `JwtAuth` pada seluruh endpoint terproteksi.

45. `./routes/web.go` (Modify)
    *   **Type / Scope**: Static & SPA Web Route Definitions
    *   **Proposed Changes**: Mengganti halaman bawaan `welcome.tmpl` dan `/users` dengan penyajian file statis `public/` (`/` → `./public/index.html`, `/assets` → `./public/assets`) serta ekspos direktori gambar soal `/storage` → `./storage/app/public`.

#### F. Aplikasi Web Client-Side (Adaptasi Desain `TryoutDaily` di `public/`)

46. `./public/index.html` (Create)
    *   **Type / Scope**: SPA HTML Shell
    *   **Proposed Changes**: Menyediakan struktur HTML utama (`.td-app`, `.td-topbar` dengan branding `mauCASN` dan menu navigasi selaras `TryoutDaily`, kontainer alert, serta `<main id="app-root">`) yang memuat CSS desain `--td-*` dan entry module `./assets/js/app.js`.

47. `./public/assets/css/tryoutdaily.css` (Create)
    *   **Type / Scope**: Design System Stylesheet
    *   **Proposed Changes**: Mengekstrak sistem token desain `--td-*` dari prototipe `styles.blade.php` (`--td-canvas`, `--td-navy`, `--td-crimson`, `.td-topbar`, `.td-card`, `.td-badge`, `.td-btn`, grid navigasi 110 soal CAT, progress bar Passing Grade, dan tampilan responsif mobile).

48. `./public/assets/js/api.js` (Create)
    *   **Type / Scope**: HTTP API Client Module
    *   **Proposed Changes**: Mengelola penyimpanan JWT di `localStorage`, injeksi otomatis header `Authorization: Bearer ...`, pembaruan token via `/api/v1/auth/refresh` saat kedaluwarsa, serta pembungkus error standar.

49. `./public/assets/js/exam-runner.js` (Create)
    *   **Type / Scope**: CAT & Daily Quiz Runner Module
    *   **Proposed Changes**: Mengelola hitung mundur timer tersinkronisasi `server_now`/`expires_at`, navigasi nomor soal & filter subtes, penyimpanan instan klik jawaban/`ragu-ragu` ke `localStorage`, loop *batch autosave* (`PATCH .../answers` tiap 15 detik / 5 perubahan / `visibilitychange`), dan flush akhir saat `POST .../submit`.

50. `./public/assets/js/app.js` (Create)
    *   **Type / Scope**: Client Router & View Renderer
    *   **Proposed Changes**: Merender seluruh tampilan pengguna selaras `TryoutDaily` berdasarkan hash route (`#/login`, `#/register`, `#/dashboard`, `#/materi`, `#/materi/:slug`, `#/harian`, `#/cat`, `#/ujian/:uuid`, `#/pembahasan/:uuid`, `#/riwayat`, `#/peringkat/:slug`, `#/profil`, serta halaman informasi statis `#/komunitas` dan `#/akses-penuh` sebagai penanda fitur gratis/segera hadir).

#### G. Pengujian Otomatis & Dokumentasi

51. `./tests/unit/question_import_service_test.go` (Create)
    *   **Type / Scope**: Unit Test
    *   **Proposed Changes**: Menguji pemetaan JSON soal TWK/TIU (`correctAnswer` → bobot 5/0), validasi wajib `points` 1–5 pada soal TKP (termasuk penolakan TKP tanpa `points`), idempotensi impor ulang berkas yang sama, serta penanganan kegagalan unduh gambar (`has_image_warning = true`).

52. `./tests/feature/auth_and_dashboard_test.go` (Create)
    *   **Type / Scope**: Feature / Integration Test
    *   **Proposed Changes**: Menguji alur `POST /api/v1/auth/register`, `login`, proteksi `401` tanpa token, penyamaran nama `is_name_masked`, dan akurasi metrik `GET /api/v1/dashboard`.

53. `./tests/feature/assessment_and_leaderboard_test.go` (Create)
    *   **Type / Scope**: Feature / Integration Test
    *   **Proposed Changes**: Menguji siklus penuh ujian: (a) anti-scraping (memastikan `GET /api/v1/attempts/{uuid}` saat `in_progress` tidak membocorkan `score_weight` atau pembahasan, dan `GET .../review` ditolak sebelum submit), (b) *batch UPSERT* jawaban dan kalkulasi akurat skor TWK/TIU/TKP + Passing Grade, (c) *lazy expiration* saat melewati `expires_at + 10s`, serta (d) aturan Peringkat Global (hanya percobaan pertama masuk peringkat, *re-test* tidak mengubah skor peringkat, dan urutan *tie-breaker* BKN bekerja akurat).

54. `./tests/feature/material_progress_test.go` (Create)
    *   **Type / Scope**: Feature / Integration Test
    *   **Proposed Changes**: Menguji daftar Materi HOTS dan perubahan status *toggle complete* per pengguna.

55. `./tests/feature/example_test.go` (Delete)
    *   **Type / Scope**: Unused Scaffold Test
    *   **Proposed Changes**: Menghapus test kosong bawaan scaffold dan menggantinya dengan ke-4 berkas pengujian domain di atas.

56. `./README.md` (Modify)
    *   **Type / Scope**: Project Documentation
    *   **Proposed Changes**: Mengganti README generik scaffold Goravel dengan panduan setup lokal `mauCASN.com` (konfigurasi `.env` PostgreSQL, `artisan jwt:secret`, `artisan migrate`, `artisan materials:seed`, `artisan import:questions`, cara menjalankan server, dan ringkasan endpoint `/api/v1`).

### Verification Plan

*   **Compilation/Build**: `go build ./...` harus selesai dengan exit code `0` tanpa error kompilasi.
*   **Static Analysis & Vet**: `go vet ./...` harus bersih tanpa peringatan.
*   **Unit Tests**: `go test -v ./tests/unit/...` memverifikasi parser JSON `alfaiz_skd_part39.json` (TWK/TIU + bobot 1–5 TKP), idempotensi batch, dan *image mirroring* menggunakan HTTP test server lokal (`httptest.NewServer`).
*   **Feature / Integration Tests**: `go test -v ./tests/feature/...` (menggunakan PostgreSQL test database / `s.RefreshDatabase()`) memverifikasi autentikasi JWT, anti-scraping sebelum submit, *batch UPSERT* 110 soal, *lazy expiration*, aturan percobaan pertama & *tie-breaker* BKN pada Peringkat Global, serta toggle Materi HOTS.
*   **End-to-End CLI & Smoke Verification**:
    1. Menjalankan `go run . artisan migrate` dan `go run . artisan materials:seed`.
    2. Mengimpor berkas nyata `/Users/iwan/Documents/Aplikasi/13 - Fakulltas Syariah dan Hukum/alfaiz_skd_part39.json` menggunakan `go run . artisan import:questions` dan memastikan soal TWK/TIU/TKP beserta gambarnya tersimpan di PostgreSQL dan `storage/app/public/questions/`.
    3. Membuka UI Web di browser dan memverifikasi alur login → Dasbor → Kuis Harian → Tryout CAT → Pembahasan → Peringkat Global.

--------------------------------------------------------------------------------

*Drafted with EGM*
