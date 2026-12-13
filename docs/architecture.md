# Arsitektur Aplikasi `jadicasn.com`

**Tujuan:** Mendokumentasikan batas sistem, kepemilikan data, dan kontrol keamanan aktif.  
**Terakhir diverifikasi:** 13 Desember 2026 (`app/`, `bootstrap/`, `config/`, `routes/`, `src/`).

---

## 1. Gambaran Umum

```mermaid
flowchart LR
  User["Browser / PWA (React + Vite + ReUI)"] -->|"HTTPS + Bearer JWT"| API["Goravel API /api/v1"]
  User -->|"Static SPA & Icons"| Web["Goravel Web Routes"]
  API --> MW["Middleware: RequestID, SecurityHeaders, JwtAuth, AdminOnly"]
  MW --> Svc["Domain Services"]
  Svc --> PG["PostgreSQL"]
  Svc --> Ref["storage/reference/*.json (non-publik)"]
```

- **Backend**: Go (`Goravel v1.18.1`) dengan rute terdaftar di [routes/api.go](../routes/api.go) dan [routes/web.go](../routes/web.go).
- **Frontend**: Single-Page App (hash routing via [useHashRoute.ts](../src/hooks/useHashRoute.ts)), komponen ReUI/shadcn, di-build ke `public/assets/dist/`.
- **Database**: PostgreSQL dengan migrasi terurut di [bootstrap/migrations.go](../bootstrap/migrations.go).

---

## 2. Tabel Database Utama & Batas Domain

| Domain | Tabel | Catatan Penting |
| :--- | :--- | :--- |
| **Identitas & Akses** | `users`, `app_settings`, `allowed_emails` | `users.active_token_hash` (single-session), `users.last_seen_at` (throttled 2 menit), `users.is_active`, field onboarding (`phone_wa`, `domicile_province`, `domicile_city`, `education_level`, `alma_mater`, `study_program`, `graduation_year`, `target_instansi`, `target_jabatan`, `onboarding_completed_at`). |
| **Bank Soal & Tryout Resmi** | `import_batches`, `questions`, `question_options`, `assessments`, `assessment_questions`, `attempts`, `attempt_answers` | `questions.category` menyimpan subtopik ternormalisasi. `attempts.is_official_ranking` memisahkan percobaan pertama resmi dari *re-test*. |
| **Drilling Soal** | `drilling_sessions`, `drilling_items` | Terpisah dari `attempts` agar latihan fokus topik tidak memengaruhi peringkat resmi Tryout CAT. |
| **Materi SKD** | `materials`, `user_material_progress` | Modul ringkasan konsep TWK, TIU, TKP dan status selesai baca per user. |
| **Formasi CASN** | `formations` | Dataset formasi (`external_id` unik) dengan pencarian ter-escape di [formation_service.go](../app/services/formation_service.go). |
| **Moderasi & Bantuan** | `question_reports`, `support_tickets` | `support_tickets` menyatukan Tiket Bantuan (`type = 'ticket'`) dan Kritik & Saran (`type = 'feedback'`). |

---

## 3. Kontrol Keamanan Aktif

- **Autentikasi & Single-Session** ([jwt_auth.go](../app/http/middleware/jwt_auth.go)): Memverifikasi JWT Bearer, `users.is_active`, serta mencocokkan hash token aktif (`subtle.ConstantTimeCompare`). Token dari perangkat lama otomatis ditolak (`SESSION_REVOKED`).
- **Google OAuth** ([auth_controller.go](../app/http/controllers/api/v1/auth_controller.go)): Menggunakan `state` CSPRNG 16-byte di cookie `HttpOnly` + `SameSite=Lax` + `Secure` (HTTPS).
- **Header Keamanan** ([security_headers.go](../app/http/middleware/security_headers.go)): `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- **CORS Terbatas** ([cors.go](../config/cors.go)): Hanya mengizinkan origin resmi produksi (`jadicasn.com`, `skd.webojs.com`) dan localhost dev.
- **Anti-Scraping Soal**: `AssessmentService` dan `DrillingService` tidak mengirim `score_weight` maupun `explanation_text` sebelum sesi berstatus `completed`.
- **Anti-XSS**: [RichText.tsx](../src/components/RichText.tsx) memakai `DOMParser` dengan whitelist tag dan validasi skema `img src`, tanpa `dangerouslySetInnerHTML`.
- **Data Referensi Non-Publik**: `kecamatan.json`, `universities.json`, dan `study_programs.json` disimpan di `storage/reference/` (bukan `public/data/`) dan diakses melalui endpoint ber-JWT `/api/v1/reference/*` ([reference_controller.go](../app/http/controllers/api/v1/reference_controller.go)).
- **Penanganan Search Engine**: Meta `robots` (`noindex, nofollow, noai`) dan header `X-Robots-Tag` dipasang pada `/` dan `/robots.txt`.

---

## 4. Peta Rute Frontend (`src/App.tsx`)

- **Publik**: `#/` (Landing), `#/login`, `#/register`.
- **Onboarding**: `#/onboarding` (wajib untuk user non-admin jika `User.OnboardingStep() !== "completed"`).
- **Peserta**: `#/dashboard`, `#/materi`, `#/harian`, `#/drilling`, `#/drilling/:uuid`, `#/cat`, `#/ujian/:uuid`, `#/pembahasan/:uuid`, `#/riwayat`, `#/peringkat`, `#/analisis`, `#/profil`, `#/bantuan`, `#/kritik-saran`.
- **Admin**: `#/admin/users` (manajemen akun, kontrol pendaftaran, kolom `Terakhir Mengakses`, drawer detail progres tryout), `#/admin/reports` (laporan soal rusak).

---

## 5. Keterbatasan & Catatan Pemeliharaan

- `JwtRefreshAuth` melewati pengecekan `ActiveTokenHash` selama jendela refresh; pastikan handler `Refresh` selalu memvalidasi ulang status aktif user.
- Panel admin untuk membalas/mengubah status `support_tickets` belum tersedia (saat ini data tersimpan di tabel `support_tickets`).
