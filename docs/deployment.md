# Panduan Build, Migrasi & Deployment Produksi

**Tujuan:** Prosedur rilis yang dapat diulang tanpa menyimpan kredensial di repositori.  
**Terakhir diverifikasi:** 13 Desember 2026.

---

## 1. Build Artefak Rilis

Jalankan dari root repositori:

```bash
npm run build
go vet ./...
mkdir -p build
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -o build/maucasn-server .
tar -czf build/deploy.tar.gz -C build maucasn-server -C .. public storage/reference
```

> Pastikan tidak ada file `.env*`, kredensial, atau data pribadi yang masuk ke dalam `deploy.tar.gz`.

---

## 2. Langkah Deploy di Server Produksi

1. Unggah `build/deploy.tar.gz` ke direktori sementara di server.
2. Hentikan service aplikasi, hapus folder lama `public/data` (bila masih ada), ekstrak artefak, jalankan migrasi, lalu nyalakan ulang service:

```bash
sudo systemctl stop maucasn
sudo rm -rf /var/www/maucasn/public/data
sudo tar -xzf /tmp/deploy.tar.gz -C /var/www/maucasn
rm -f /tmp/deploy.tar.gz
cd /var/www/maucasn
sudo ./maucasn-server artisan migrate
sudo systemctl start maucasn
```

---

## 3. Perintah Operasional (Artisan CLI)

| Perintah | Kegunaan |
| :--- | :--- |
| `./maucasn-server artisan migrate` | Menjalankan seluruh migrasi PostgreSQL terbaru |
| `./maucasn-server artisan materials:seed` | Menyemai modul Materi SKD |
| `./maucasn-server artisan import:questions <file.json> --tryout-slug=... --tryout-title=...` | Impor bank soal JSON (idempoten berbasis SHA-256) |
| `./maucasn-server artisan import:formations <file.json>` | Impor/upsert dataset formasi CASN ke tabel `formations` |

---

## 4. Verifikasi Pasca-Rilis

```bash
curl -sS -o /dev/null -w "health:%{http_code}\n" https://jadicasn.com/api/v1/health
curl -sS -o /dev/null -w "data_wilayah:%{http_code}\n" https://jadicasn.com/data/wilayah.json
curl -sS -o /dev/null -w "ref_unauth:%{http_code}\n" "https://jadicasn.com/api/v1/reference/kecamatan?q=cibiru"
curl -sI https://jadicasn.com/api/v1/health | grep -iE "^(HTTP/|x-content-type|x-frame|referrer-policy|permissions-policy)"
```

Ekspektasi hasil:
- `health:200`
- `data_wilayah:404`
- `ref_unauth:401`
- Header keamanan (`nosniff`, `DENY`, `strict-origin-when-cross-origin`, `permissions-policy`) tampil.
- Hash bundle di `https://jadicasn.com/` cocok dengan `public/index.html` terbaru.
