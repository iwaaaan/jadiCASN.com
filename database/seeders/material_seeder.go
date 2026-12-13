package seeders

import (
	"time"

	"goravel/app/facades"
	"goravel/app/models"
)

type MaterialSeeder struct{}

func (s *MaterialSeeder) Signature() string {
	return "MaterialSeeder"
}

func (s *MaterialSeeder) Run() error {
	now := time.Now()
	seedItems := []models.Material{
		{
			Slug:        "pengantar-peta-belajar-skd",
			Subtest:     "INTRO",
			ModuleTitle: "Pengantar SKD CPNS",
			TopicTitle:  "Peta Belajar & Ambang Batas (Passing Grade) SKD",
			SortOrder:   1,
			ReadMinutes: 5,
			ContentMarkdown: `# Peta Belajar & Ambang Batas SKD CPNS

Seleksi Kompetensi Dasar (SKD) menggunakan sistem Computer Assisted Test (CAT) BKN dengan waktu **100 menit** untuk **110 soal**:

- **Tes Wawasan Kebangsaan (TWK)**: 30 soal, benar +5, salah/kosong 0, **Passing Grade 65** (maksimum 150).
- **Tes Intelegensi Umum (TIU)**: 35 soal, benar +5, salah/kosong 0, **Passing Grade 80** (maksimum 175).
- **Tes Karakteristik Pribadi (TKP)**: 45 soal, bobot bertingkat **1 sampai 5** (kosong 0), **Passing Grade 166** (maksimum 225).

## Aturan Penentuan Peringkat (Tie-Breaker BKN)
Apabila terdapat dua atau lebih peserta yang lulus Passing Grade dan memiliki skor total sama, urutan peringkat ditentukan berturut-turut berdasarkan:
1. Skor **TKP** lebih tinggi
2. Skor **TIU** lebih tinggi
3. Skor **TWK** lebih tinggi
4. Waktu penyelesaian lebih cepat`,
		},
		{
			Slug:        "pengantar-strategi-skor-tkp",
			Subtest:     "INTRO",
			ModuleTitle: "Pengantar SKD CPNS",
			TopicTitle:  "Cara Kerja Skor TKP (Bobot 1–5) & Manajemen Waktu",
			SortOrder:   2,
			ReadMinutes: 5,
			ContentMarkdown: `# Strategi Menaklukkan Skor TKP (Bobot 1–5)

Berbeda dari TWK dan TIU, setiap pilihan jawaban pada TKP memiliki poin dari **1 hingga 5**. Tidak ada pengurangan nilai, sehingga **jangan pernah mengosongkan soal TKP**.

## Alokasi Waktu Ideal (100 Menit)
- **TKP (45 soal)**: 35 menit (~45 detik/soal) — identifikasi kata kunci aspek (Pelayanan Publik, Profesionalisme, Jejaring Kerja, TIK, Sosial Budaya, Anti Radikalisme).
- **TWK (30 soal)**: 25 menit (~50 detik/soal) — fokus pada penalaran konteks kebangsaan, bukan sekadar hafalan pasal.
- **TIU (35 soal)**: 40 menit (~68 detik/soal) — dahulukan soal deret, silogisme, dan perbandingan cepat sebelum analitis panjang.`,
		},
		{
			Slug:        "twk-nasionalisme-bela-negara",
			Subtest:     "TWK",
			ModuleTitle: "TWK HOTS — Kebangsaan",
			TopicTitle:  "Nasionalisme, Cinta Tanah Air, & Bela Negara Nonmiliter",
			SortOrder:   10,
			ReadMinutes: 7,
			ContentMarkdown: `# Nasionalisme & Bela Negara dalam Konteks HOTS

Soal TWK HOTS menguji penerapan nilai kebangsaan dalam studi kasus sehari-hari di birokrasi maupun masyarakat:

- **Nasionalisme**: Menempatkan kepentingan publik dan persatuan di atas kepentingan kelompok/daerah secara rasional dan proporsional (misalnya mendukung karya dalam negeri yang layak mutu, bukan sekadar chauvinisme).
- **Bela Negara Nonmiliter**: Setiap warga negara berperan menghadapi ancaman nonmiliter (serangan siber, krisis pangan, ketergantungan teknologi, disinformasi) sesuai **profesi dan keahlian masing-masing**.

## Jebakan Umum Opsi TWK
Hindari pilihan yang bersifat ekstrem, eksklusif kedaerahan sempit, atau hanya berupa imbauan pasif ketika ada opsi tindakan konkret sesuai kewenangan.`,
		},
		{
			Slug:        "twk-integritas-pilar-negara",
			Subtest:     "TWK",
			ModuleTitle: "TWK HOTS — Integritas & Konsensus",
			TopicTitle:  "Integritas ASN & Empat Konsensus Kebangsaan",
			SortOrder:   11,
			ReadMinutes: 8,
			ContentMarkdown: `# Integritas ASN & Empat Konsensus Kebangsaan

## Prinsip Integritas
Integritas berarti keselarasan antara perkataan, aturan, dan tindakan bahkan tanpa pengawasan:
1. Menolak gratifikasi dan konflik kepentingan dalam pelayanan maupun pengadaan.
2. Melaporkan pelanggaran melalui kanal resmi (*whistleblowing system*), bukan menyebarkan secara liar atau membiarkan demi solidaritas semu.

## Empat Konsensus Dasar
- **Pancasila**: Dasar ideologi dan panduan etika penyelenggaraan negara.
- **UUD NRI 1945**: Konstitusi dan batas kewenangan lembaga negara.
- **NKRI**: Bentuk negara kesatuan dengan desentralisasi/otonomi daerah.
- **Bhinneka Tunggal Ika**: Pengelolaan keberagaman secara inklusif dan setara di depan hukum.`,
		},
		{
			Slug:        "tiu-verbal-silogisme-analitis",
			Subtest:     "TIU",
			ModuleTitle: "TIU — Kemampuan Verbal",
			TopicTitle:  "Penalaran Silogisme & Penalaran Analitis",
			SortOrder:   20,
			ReadMinutes: 8,
			ContentMarkdown: `# Penalaran Silogisme & Analitis

## Aturan Cepat Silogisme
- **Modus Ponens**: Jika $P \Rightarrow Q$ dan $P$ terjadi, maka kesimpulannya $Q$.
- **Modus Tollens**: Jika $P \Rightarrow Q$ dan $\neg Q$ terjadi, maka kesimpulannya $\neg P$.
- **Silogisme Hipotetis**: Jika $P \Rightarrow Q$ dan $Q \Rightarrow R$, maka $P \Rightarrow R$.
- **Kuantor ("Semua" vs "Sebagian")**: Jika salah satu premis partikular (*sebagian/beberapa*), kesimpulan sah tidak boleh berupa kuantor universal (*semua*).

## Tips Penalaran Analitis (Urutan & Posisi)
Gunakan simbol ketaksamaan singkat (mis. ` + "`A > B >= C`" + `) atau tabel slot melingkar/berbaris, lalu eliminasi opsi jawaban satu per satu menggunakan syarat yang paling mengikat.`,
		},
		{
			Slug:        "tiu-numerik-deret-kuantitatif",
			Subtest:     "TIU",
			ModuleTitle: "TIU — Kemampuan Numerik",
			TopicTitle:  "Deret Angka, Perbandingan Senilai/Berbalik Nilai, & Soal Cerita",
			SortOrder:   21,
			ReadMinutes: 8,
			ContentMarkdown: `# Numerik: Deret & Perbandingan Kuantitatif

## Pola Deret Angka
1. Cek selisih tingkat pertama dan kedua ($+d$, $\times r$, kuadrat).
2. Jika deret panjang ($\ge 7$ suku) dan angkanya naik-turun, periksa **pola lompat 1 suku (ganjil vs genap)** atau lompat 2 suku.

## Perbandingan Pekerjaan & Waktu
- **Senilai**: Semakin banyak unit produk, semakin besar bahan yang dibutuhkan ($\frac{A_1}{A_2} = \frac{B_1}{B_2}$).
- **Berbalik Nilai**: Semakin banyak pekerja, semakin singkat waktu selesai ($P_1 \times T_1 = P_2 \times T_2$).
- Untuk pekerjaan gabungan: $\frac{1}{T_{\text{gab}}} = \frac{1}{T_A} + \frac{1}{T_B}$.`,
		},
		{
			Slug:        "tkp-pelayanan-publik-profesionalisme",
			Subtest:     "TKP",
			ModuleTitle: "TKP — Pelayanan & Kinerja",
			TopicTitle:  "Pelayanan Publik, Profesionalisme, & Adaptasi TIK",
			SortOrder:   30,
			ReadMinutes: 7,
			ContentMarkdown: `# Pelayanan Publik, Profesionalisme, & TIK

## Kunci Skor 5 per Aspek
- **Pelayanan Publik**: Tanggap membantu masyarakat sesuai SOP tanpa diskriminasi; jika ada kendala dokumen/prosedur, berikan solusi jelas dan ramah, bukan sekadar menolak.
- **Profesionalisme**: Menyelesaikan tugas utama secara tuntas dan berkualitas meskipun ada gangguan pribadi; menolak mencampuradukkan urusan pribadi pada jam kerja.
- **Adaptasi TIK**: Proaktif mempelajari dan memanfaatkan sistem digital untuk efisiensi, transparansi, serta keamanan data instansi.`,
		},
		{
			Slug:        "tkp-jejaring-sosbud-antiradikalisme",
			Subtest:     "TKP",
			ModuleTitle: "TKP — Kolaborasi & Kebangsaan",
			TopicTitle:  "Jejaring Kerja, Sosial Budaya, & Anti Radikalisme",
			SortOrder:   31,
			ReadMinutes: 7,
			ContentMarkdown: `# Jejaring Kerja, Sosial Budaya, & Anti Radikalisme

## Kunci Skor 5 per Aspek
- **Jejaring Kerja**: Membangun kolaborasi lintas unit secara terbuka, berbagi informasi relevan, dan menghargai kontribusi rekan tim.
- **Sosial Budaya**: Menghormati adat/kebiasaan lokal selama tidak melanggar hukum/etika ASN, serta menjadi penengah yang menenangkan saat terjadi gesekan antarbudaya.
- **Anti Radikalisme**: Berpegang pada konstitusi dan kebijakan resmi, melakukan klarifikasi/pelaporan terukur ke pihak berwenang saat menemukan indikasi intoleransi atau ekstremisme, serta menjaga ruang publik tetap inklusif.`,
		},
	}

	for _, item := range seedItems {
		var existing models.Material
		err := facades.Orm().Query().Where("slug = ?", item.Slug).First(&existing)
		if err == nil && existing.ID > 0 {
			_, updateErr := facades.Orm().Query().Model(&existing).Where("id = ?", existing.ID).Update(map[string]any{
				"subtest":          item.Subtest,
				"module_title":     item.ModuleTitle,
				"topic_title":      item.TopicTitle,
				"sort_order":       item.SortOrder,
				"read_minutes":     item.ReadMinutes,
				"content_markdown": item.ContentMarkdown,
				"updated_at":       now,
			})
			if updateErr != nil {
				return updateErr
			}
			continue
		}
		item.CreatedAt = now
		item.UpdatedAt = now
		if createErr := facades.Orm().Query().Create(&item); createErr != nil {
			return createErr
		}
	}
	return nil
}
