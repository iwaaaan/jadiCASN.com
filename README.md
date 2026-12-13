# mauCASN.com — Platform Persiapan SKD CPNS Nonprofit (V1)

`mauCASN.com` adalah platform latihan soal harian dan simulasi ujian **Computer Assisted Test (CAT) Seleksi Kompetensi Dasar (SKD) CPNS** yang dibangun menggunakan **Goravel (`v1.18.1`)** dan **PostgreSQL** dengan arsitektur **API-First (`/api/v1/...`)** serta aplikasi web client-side terintegrasi di `public/` (mengadaptasi sistem desain `--td-*` `TryoutDaily`).

## Fitur Utama V1 (100% Gratis / Akses Tanpa Kuota)

- **Engine `Assessment` Terpadu**: Melayani Kuis Harian (10 soal, 15 menit, reset harian pukul `00:00 WIB`) dan Simulasi Tryout CAT SKD penuh (110 soal: 30 TWK, 35 TIU, 45 TKP dalam 100 menit).
- **Penilaian & Kelulusan Standar BKN**:
  - **TWK**: Benar `+5`, salah/kosong `0` (Passing Grade `65`)
  - **TIU**: Benar `+5`, salah/kosong `0` (Passing Grade `80`)
  - **TKP**: Bobot bertingkat `1–5` (Passing Grade `166`)
- **Timer Otoritatif Server & Batch Auto-Save**: Jawaban ditampung di `localStorage` klien dan disinkronisasi secara periodik lewat *batch UPSERT* (`PATCH /api/v1/attempts/{uuid}/answers`) dengan *lazy expiration* otomatis di server.
- **Keamanan Anti-Scraping**: Payload sesi ujian aktif (`in_progress`) tidak pernah menyertakan bobot nilai, kunci jawaban, atau teks pembahasan; pembahasan baru dibuka setelah ujian berstatus `completed`.
- **Peringkat Global Standar Tie-Breaker BKN**: Hanya menghitung **percobaan pertama yang selesai** per paket ujian (pengerjaan ulang/*re-test* dicatat sebagai latihan mandiri), diurutkan menurut: `Status Lulus PG` → `Skor Total` → `Skor TKP` → `Skor TIU` → `Skor TWK` → `Durasi Tercepat`, dilengkapi fitur penyamaran nama peserta (`is_name_masked`).
- **Materi SKD HOTS & Progres Baca**: Modul ringkasan konsep TWK, TIU, dan TKP berformat Markdown dengan penanda selesai (*completion toggle*).
- **CLI Impor Bank Soal JSON + Mirroring Gambar**: Perintah `artisan import:questions` memvalidasi berkas JSON (termasuk peta `points` 1–5 TKP dan gambar opsi figural TIU) secara idempoten (berbasis SHA-256) serta menyalin gambar eksternal ke penyimpanan lokal `storage/app/public/questions/`.

---

## Prasyarat & Instalasi Lokal

1. **Go** `>= 1.25` dan **PostgreSQL** aktif di mesin lokal.
2. Buat database pengembangan (misalnya `maucasn_dev`) dan sesuaikan variabel koneksi PostgreSQL di `.env` bila berbeda dari default lokal:
   - `DB_CONNECTION=postgres`
   - `DB_HOST=127.0.0.1`
   - `DB_PORT=5432`
   - `DB_DATABASE=maucasn_dev`
   - `DB_USERNAME=<postgres_user>`
   - `DB_PASSWORD=<postgres_password>`
   - `DB_SSLMODE=disable`
   - `LOG_FORMAT=json`
   - `HTTP_REQUEST_TIMEOUT=15`
3. Bangkitkan kunci aplikasi & JWT secret:
   ```bash
   go run . artisan key:generate
   go run . artisan jwt:secret
   ```
4. Jalankan migrasi skema PostgreSQL dan semai modul Materi SKD HOTS:
   ```bash
   go run . artisan migrate
   go run . artisan materials:seed
   ```
5. Impor bank soal JSON (mendukung `--dry-run`, `--tryout-slug`, `--tryout-title`, dan `--skip-images`):
   ```bash
   go run . artisan import:questions /path/ke/alfaiz_skd_part39.json --tryout-slug=tryout-skd-part-39 --tryout-title="Simulasi Tryout CAT SKD — Paket 39"
   ```
6. Jalankan server aplikasi (default `http://127.0.0.1:3000`):
   ```bash
   go run .
   ```

---

## Ringkasan Kontrak REST API (`/api/v1`)

| Method & Endpoint | Autentikasi | Deskripsi |
| :--- | :--- | :--- |
| `GET /api/v1/health` | Publik | Pemeriksaan status layanan API |
| `POST /api/v1/auth/register` | Publik | Registrasi akun peserta baru & terbitkan Bearer JWT |
| `POST /api/v1/auth/login` | Publik | Login email/password & terbitkan Bearer JWT |
| `POST /api/v1/auth/refresh` | Bearer JWT | Perbarui token dalam jendela `JWT_REFRESH_TTL` |
| `POST /api/v1/auth/logout` | Bearer JWT | Akhiri sesi token |
| `GET /api/v1/me` & `PATCH /api/v1/me` | Bearer JWT | Profil peserta, ubah password, & toggle `is_name_masked` |
| `GET /api/v1/dashboard` | Bearer JWT | Metrik ringkasan belajar, kesiapan TWK/TIU/TKP, & 5 riwayat terbaru |
| `GET /api/v1/daily-quiz/today` | Bearer JWT | Kuis Harian 10 soal tanggal berjalan (`Asia/Jakarta`) |
| `GET /api/v1/tryouts` & `GET /api/v1/tryouts/{slug}` | Bearer JWT | Katalog dan detail paket Tryout CAT 110 soal |
| `POST /api/v1/assessments/{slug}/attempts` | Bearer JWT | Mulai percobaan baru atau lanjutkan sesi aktif |
| `GET /api/v1/attempts/{uuid}` | Bearer JWT | Ambil soal sesi aktif (tanpa kunci jawaban & pembahasan) |
| `PATCH /api/v1/attempts/{uuid}/answers` | Bearer JWT | *Batch UPSERT* pilihan jawaban & tanda *ragu-ragu* |
| `POST /api/v1/attempts/{uuid}/submit` | Bearer JWT | Kumpulkan jawaban & hitung skor TWK/TIU/TKP + Passing Grade |
| `GET /api/v1/attempts/{uuid}/review` | Bearer JWT | Pembahasan lengkap & bobot tiap opsi (khusus sesi `completed`) |
| `GET /api/v1/history` | Bearer JWT | Riwayat ujian selesai & latihan ulang (*re-test*) |
| `GET /api/v1/assessments/{slug}/leaderboard` | Bearer JWT | Peringkat Global Nasional berstandar *tie-breaker* BKN |
| `GET /api/v1/materials` & `GET /api/v1/materials/{slug}` | Bearer JWT | Daftar modul & isi topik Materi SKD HOTS |
| `POST /api/v1/materials/{slug}/toggle-complete` | Bearer JWT | Tandai/batalkan selesai baca topik materi |

---

## Menjalankan Pengujian Otomatis

```bash
go vet ./...
DB_DATABASE=maucasn_test go test -v ./tests/...
```

Dokumen arsitektur dan spesifikasi lengkap tersedia di [docs/designs/maucasn_v1.md](./docs/designs/maucasn_v1.md).
