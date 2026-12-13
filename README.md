# jadiCASN.com — Platform Latihan & Simulasi CAT SKD CPNS

`jadicasn.com` adalah platform persiapan **Seleksi Kompetensi Dasar (SKD) CPNS** berbasis **Goravel (`v1.18.1`)**, **PostgreSQL**, dan **React + Vite + Tailwind + ReUI** dengan arsitektur **API-First (`/api/v1`)**.

> **Terakhir diverifikasi:** 13 Desember 2026 (`routes/api.go`, `routes/web.go`, `bootstrap/migrations.go`, `src/`).

---

## Fitur Utama

- **Tryout CAT SKD (`#/cat`, `#/ujian/:uuid`)**
  - Paket simulasi penuh 110 soal (`30 TWK`, `35 TIU`, `45 TKP`) dalam 100 menit dengan passing grade BKN (`TWK 65`, `TIU 80`, `TKP 166`).
  - Pengelompokan **Seri VR** & **Seri PA**, filter cepat (`Semua`, `Seri VR`, `Seri PA`, `Belum Dikerjakan`), dan banner format standar terpusat.
  - Timer otoritatif server, autosave tahan gangguan koneksi, anti-scraping (kunci/bobot/pembahasan ditahan sampai status `completed`), serta pop-up himbauan pelaporan **Soal Rusak** sebelum Soal No. 1.
- **Kuis Harian (`#/harian`)** — Latihan harian singkat yang di-reset pukul `00:00 WIB` (`Asia/Jakarta`).
- **Drilling Soal (`#/drilling`, `#/drilling/:uuid`)** — Latihan fokus subtes & topik (`questions.category`), mode sumber soal (`random`, `unseen_first`, `wrong_only`), jumlah soal (`5–100`), durasi (`1–120` menit), statistik per topik, dan pembahasan.
- **Analisis Hasil Belajar (`#/analisis`)** — Agregasi lintas aktivitas (`all`, `cat_tryout`, `daily_quiz`, `drilling`), filter `official_only`, akurasi **TKP** berbasis bobot poin (`score_earned / (total * 5)`), distribusi jawaban, tren skor 20 sesi terakhir, dan rekomendasi fokus prioritas yang terhubung langsung ke `#/drilling`.
- **Onboarding 2 Langkah (`#/onboarding`)** — Input **Kecamatan Domisili** (indeks 7.215 kecamatan di `storage/reference/kecamatan.json`) yang otomatis mengisi kota/kabupaten & provinsi, serta pencarian **Formasi CASN 2026** (30.695 formasi di tabel `formations`) dengan opsi isi manual.
- **Peringkat & Riwayat (`#/peringkat`, `#/riwayat`, `#/pembahasan/:uuid`)** — Peringkat percobaan resmi pertama (`is_official_ranking`) dengan tie-breaker standar BKN (`Lulus PG` → `Total` → `TKP` → `TIU` → `TWK` → `Durasi`) dan opsi penyamaran nama.
- **Materi SKD (`#/materi`)** — Ringkasan materi TWK, TIU, TKP berformat Markdown dengan pelacakan progres baca.
- **Bantuan & Kritik/Saran (`#/bantuan`, `#/kritik-saran`)** — FAQ interaktif, tiket bantuan, dan formulir kritik/saran terpadu (`support_tickets`).
- **Panel Admin (`#/admin/users`, `#/admin/reports`)** — Manajemen akun (aktif/nonaktif, ubah role, kontrol pendaftaran `open`/`allowlist`, kolom **Terakhir Mengakses**, drawer **Detail Progres Tryout**), dan moderasi laporan soal rusak.
- **PWA & Keamanan** — Manifest & service worker dengan tema putih bersih (`theme_color: #ffffff`), prompt pasang dari atas layar, `Google OAuth` ber-`state` CSPRNG, **single-session enforcement** (`active_token_hash`), header keamanan (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`), CORS terbatas domain resmi, dan data referensi non-publik di belakang JWT.

---

## Ringkasan Dokumentasi

| Dokumen | Deskripsi |
| :--- | :--- |
| [docs/README.md](./docs/README.md) | Indeks dokumentasi proyek |
| [docs/architecture.md](./docs/architecture.md) | Arsitektur backend, skema database, keamanan, dan alur frontend |
| [docs/deployment.md](./docs/deployment.md) | Panduan build, migrasi, impor dataset, dan prosedur deploy produksi |

---

## Instalasi Lokal Singkat

1. **Prasyarat**: Go `>= 1.25`, Node.js `>= 20`, dan PostgreSQL.
2. Siapkan `.env` dari `.env.example` (jangan commit `.env`).
3. Generate key & secret, jalankan migrasi & seed materi:
   ```bash
   go run . artisan key:generate
   go run . artisan jwt:secret
   go run . artisan migrate
   go run . artisan materials:seed
   ```
4. Impor data soal & formasi (opsional untuk pengembangan):
   ```bash
   go run . artisan import:questions /path/ke/file.json --tryout-slug=contoh-1 --tryout-title="Tryout Contoh"
   go run . artisan import:formations dataset/2026/formasi-all.json
   ```
5. Build frontend dan jalankan server:
   ```bash
   npm install && npm run build
   go run .
   ```

---

## Ringkasan REST API (`/api/v1`)

| Grup | Endpoint | Auth |
| :--- | :--- | :--- |
| **Health** | `GET /health` | Publik |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `GET /auth/providers`, `GET /auth/google`, `GET /auth/google/callback`, `POST /auth/refresh` | Publik / Refresh |
| **Profil** | `POST /auth/logout`, `GET /me`, `PATCH /me`, `POST /me/avatar`, `DELETE /me/avatar` | Bearer JWT |
| **Dashboard & Analitik** | `GET /dashboard`, `GET /analytics?scope=...&official_only=...` | Bearer JWT |
| **Tryout & Kuis** | `GET /daily-quiz/today`, `GET /daily-quizzes/today`, `GET /tryouts`, `GET /tryouts/{slug}`, `POST /assessments/{slug}/attempts`, `GET /assessments/{slug}/leaderboard` | Bearer JWT |
| **Sesi Ujian** | `GET /attempts/{uuid}`, `PATCH /attempts/{uuid}/answers`, `POST /attempts/{uuid}/submit`, `GET /attempts/{uuid}/review`, `GET /history` | Bearer JWT |
| **Drilling** | `GET /drilling/topics`, `POST /drilling/sessions`, `GET /drilling/sessions/{uuid}`, `PATCH /drilling/sessions/{uuid}/answers`, `POST /drilling/sessions/{uuid}/submit`, `GET /drilling/sessions/{uuid}/review` | Bearer JWT |
| **Referensi & Formasi** | `GET /formasi`, `GET /formasi/{id}`, `GET /reference/kecamatan?q=...`, `GET /reference/education` | Bearer JWT |
| **Materi, Laporan & Bantuan** | `GET /materials`, `GET /materials/{slug}`, `POST /materials/{slug}/toggle-complete`, `POST /questions/{id}/report`, `GET /support`, `POST /support` | Bearer JWT |
| **Admin** | `GET /admin/users`, `GET /admin/users/{id}/summary`, `PATCH /admin/users/{id}/status`, `PATCH /admin/users/{id}/role`, `GET /admin/registration-settings`, `PATCH /admin/registration-settings`, `POST /admin/allowed-emails`, `DELETE /admin/allowed-emails/{id}`, `GET /admin/question-reports`, `PATCH /admin/question-reports/{id}`, `PATCH /admin/questions/{id}` | JWT + Admin |

---

## Verifikasi & Pengujian

```bash
go vet ./...
go test -v ./app/models
go test -v ./tests/feature -run TestDrillingTestSuite
go test -v ./tests/feature -run TestAnalyticsTestSuite
go test -v ./tests/feature -run TestSupportTestSuite
npm run build
```
