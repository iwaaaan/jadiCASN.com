package services

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/goravel/framework/contracts/database/orm"

	"goravel/app/facades"
	"goravel/app/models"
)

type FlexBool struct {
	Value *bool
}

func (fb *FlexBool) UnmarshalJSON(data []byte) error {
	s := strings.TrimSpace(string(data))
	if s == "" || s == "null" {
		fb.Value = nil
		return nil
	}
	var b bool
	if err := json.Unmarshal(data, &b); err == nil {
		fb.Value = &b
		return nil
	}
	var str string
	if err := json.Unmarshal(data, &str); err == nil {
		switch strings.ToLower(strings.TrimSpace(str)) {
		case "1", "true", "ya", "yes":
			v := true
			fb.Value = &v
		case "0", "false", "tidak", "no":
			v := false
			fb.Value = &v
		default:
			fb.Value = nil
		}
		return nil
	}
	var n int
	if err := json.Unmarshal(data, &n); err == nil {
		v := n != 0
		fb.Value = &v
		return nil
	}
	return fmt.Errorf("invalid boolean value: %s", s)
}

type RawFormationJSON struct {
	ID             string          `json:"id"`
	EventID        string          `json:"event_id"`
	NamaEvent      string          `json:"nama_event"`
	RekrutmenID    string          `json:"rekrutmen_id"`
	Instansi       string          `json:"instansi"`
	JenisPengadaan string          `json:"jenis_pengadaan"`
	JenisFormasi   string          `json:"jenis_formasi"`
	Periode        int             `json:"periode"`
	JabatanKode    string          `json:"jabatan_kode"`
	NamaJabatan    string          `json:"nama_jabatan"`
	GroupPendidikan string         `json:"group_pendidikan"`
	NamaPendidikan string          `json:"nama_pendidikan"`
	LokasiFormasi  string          `json:"lokasi_formasi"`
	IsDisabilitas  FlexBool        `json:"is_disabilitas"`
	Jumlah         int             `json:"jumlah"`
	UsiaMin        *int            `json:"usia_min"`
	UsiaMax        *int            `json:"usia_max"`
	Jobdesc        string          `json:"jobdesc"`
	PenghasilanMin *int64          `json:"penghasilan_min"`
	PenghasilanMax *int64          `json:"penghasilan_max"`
	IsButuhSTR     FlexBool        `json:"is_butuh_str"`
	Persyaratan    json.RawMessage `json:"persyaratan"`
	StructureHash  string          `json:"structure_hash"`
}

type FormationImportReport struct {
	TotalRows  int
	TotalQuota int
	Upserted   int
	FileSHA256 string
}

type FormationFilter struct {
	Query           string
	Instansi        string
	JenisPengadaan  string
	GroupPendidikan string
	Lokasi          string
	Page            int
	PerPage         int
}

type FormationService struct{}

func NewFormationService() *FormationService {
	return &FormationService{}
}

func ParseFormationsJSON(raw []byte) ([]models.Formation, int, string, error) {
	var items []RawFormationJSON
	if err := json.Unmarshal(raw, &items); err != nil {
		return nil, 0, "", fmt.Errorf("format JSON formasi tidak valid: %w", err)
	}
	if len(items) == 0 {
		return nil, 0, "", errors.New("berkas JSON formasi kosong")
	}

	sum := sha256.Sum256(raw)
	fileSHA := hex.EncodeToString(sum[:])

	now := time.Now()
	seen := make(map[string]struct{}, len(items))
	out := make([]models.Formation, 0, len(items))
	totalQuota := 0

	for idx, it := range items {
		extID := strings.TrimSpace(it.ID)
		if extID == "" {
			return nil, 0, "", fmt.Errorf("baris ke-%d tidak memiliki id", idx+1)
		}
		if _, dup := seen[extID]; dup {
			continue
		}
		seen[extID] = struct{}{}

		persyaratan := it.Persyaratan
		if len(persyaratan) == 0 || string(persyaratan) == "null" {
			persyaratan = json.RawMessage("[]")
		}

		hash := strings.TrimSpace(it.StructureHash)
		if hash == "" {
			recBytes, _ := json.Marshal(it)
			recSum := sha256.Sum256(recBytes)
			hash = hex.EncodeToString(recSum[:])
		}

		totalQuota += it.Jumlah
		out = append(out, models.Formation{
			ExternalID:      extID,
			EventID:         strings.TrimSpace(it.EventID),
			NamaEvent:       strings.TrimSpace(it.NamaEvent),
			RekrutmenID:     strings.TrimSpace(it.RekrutmenID),
			Instansi:        strings.TrimSpace(it.Instansi),
			JenisPengadaan:  strings.TrimSpace(it.JenisPengadaan),
			JenisFormasi:    strings.TrimSpace(it.JenisFormasi),
			Periode:         it.Periode,
			JabatanKode:     strings.TrimSpace(it.JabatanKode),
			NamaJabatan:     strings.TrimSpace(it.NamaJabatan),
			GroupPendidikan: strings.TrimSpace(it.GroupPendidikan),
			NamaPendidikan:  strings.TrimSpace(it.NamaPendidikan),
			LokasiFormasi:   strings.TrimSpace(it.LokasiFormasi),
			IsDisabilitas:   it.IsDisabilitas.Value,
			Jumlah:          it.Jumlah,
			UsiaMin:         it.UsiaMin,
			UsiaMax:         it.UsiaMax,
			Jobdesc:         strings.TrimSpace(it.Jobdesc),
			PenghasilanMin:  it.PenghasilanMin,
			PenghasilanMax:  it.PenghasilanMax,
			IsButuhSTR:      it.IsButuhSTR.Value,
			Persyaratan:     persyaratan,
			StructureHash:   hash,
			IsActive:        true,
			LastSyncedAt:    now,
		})
	}
	return out, totalQuota, fileSHA, nil
}

func (s *FormationService) ImportFile(filePath string, dryRun bool) (*FormationImportReport, error) {
	raw, err := os.ReadFile(filePath)
	if err != nil {
		return nil, fmt.Errorf("gagal membaca berkas %s: %w", filePath, err)
	}
	formations, totalQuota, fileSHA, err := ParseFormationsJSON(raw)
	if err != nil {
		return nil, err
	}
	report := &FormationImportReport{
		TotalRows:  len(formations),
		TotalQuota: totalQuota,
		FileSHA256: fileSHA,
	}
	if dryRun {
		return report, nil
	}

	const batchSize = 200
	err = facades.Orm().Transaction(func(tx orm.Query) error {
		for start := 0; start < len(formations); start += batchSize {
			end := start + batchSize
			if end > len(formations) {
				end = len(formations)
			}
			if err := upsertFormationBatch(tx, formations[start:end]); err != nil {
				return err
			}
			report.Upserted += end - start
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return report, nil
}

func upsertFormationBatch(tx orm.Query, batch []models.Formation) error {
	const colsPerRow = 25
	placeholders := make([]string, 0, len(batch))
	args := make([]any, 0, len(batch)*colsPerRow)

	for i, f := range batch {
		base := i * colsPerRow
		placeholders = append(placeholders, fmt.Sprintf(
			"($%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d,$%d::jsonb,$%d,$%d,$%d,NOW(),NOW())",
			base+1, base+2, base+3, base+4, base+5,
			base+6, base+7, base+8, base+9, base+10,
			base+11, base+12, base+13, base+14, base+15,
			base+16, base+17, base+18, base+19, base+20,
			base+21, base+22, base+23, base+24, base+25,
		))
		args = append(args,
			f.ExternalID, f.EventID, f.NamaEvent, f.RekrutmenID, f.Instansi,
			f.JenisPengadaan, f.JenisFormasi, f.Periode, f.JabatanKode, f.NamaJabatan,
			f.GroupPendidikan, f.NamaPendidikan, f.LokasiFormasi, f.IsDisabilitas, f.Jumlah,
			f.UsiaMin, f.UsiaMax, f.Jobdesc, f.PenghasilanMin, f.PenghasilanMax,
			f.IsButuhSTR, string(f.Persyaratan), f.StructureHash, f.IsActive, f.LastSyncedAt,
		)
	}

	sql := `INSERT INTO formations (
		external_id, event_id, nama_event, rekrutmen_id, instansi,
		jenis_pengadaan, jenis_formasi, periode, jabatan_kode, nama_jabatan,
		group_pendidikan, nama_pendidikan, lokasi_formasi, is_disabilitas, jumlah,
		usia_min, usia_max, jobdesc, penghasilan_min, penghasilan_max,
		is_butuh_str, persyaratan, structure_hash, is_active, last_synced_at,
		created_at, updated_at
	) VALUES ` + strings.Join(placeholders, ",") + `
	ON CONFLICT (external_id) DO UPDATE SET
		event_id = EXCLUDED.event_id,
		nama_event = EXCLUDED.nama_event,
		rekrutmen_id = EXCLUDED.rekrutmen_id,
		instansi = EXCLUDED.instansi,
		jenis_pengadaan = EXCLUDED.jenis_pengadaan,
		jenis_formasi = EXCLUDED.jenis_formasi,
		periode = EXCLUDED.periode,
		jabatan_kode = EXCLUDED.jabatan_kode,
		nama_jabatan = EXCLUDED.nama_jabatan,
		group_pendidikan = EXCLUDED.group_pendidikan,
		nama_pendidikan = EXCLUDED.nama_pendidikan,
		lokasi_formasi = EXCLUDED.lokasi_formasi,
		is_disabilitas = EXCLUDED.is_disabilitas,
		jumlah = EXCLUDED.jumlah,
		usia_min = EXCLUDED.usia_min,
		usia_max = EXCLUDED.usia_max,
		jobdesc = EXCLUDED.jobdesc,
		penghasilan_min = EXCLUDED.penghasilan_min,
		penghasilan_max = EXCLUDED.penghasilan_max,
		is_butuh_str = EXCLUDED.is_butuh_str,
		persyaratan = EXCLUDED.persyaratan,
		structure_hash = EXCLUDED.structure_hash,
		is_active = TRUE,
		last_synced_at = EXCLUDED.last_synced_at,
		updated_at = NOW()`

	_, err := tx.Exec(sql, args...)
	return err
}

func (s *FormationService) List(f FormationFilter) ([]models.Formation, int64, error) {
	if f.Page < 1 {
		f.Page = 1
	}
	if f.PerPage < 1 || f.PerPage > 100 {
		f.PerPage = 20
	}

	query := facades.Orm().Query().Model(&models.Formation{}).Where("is_active = ?", true)
	if q := strings.ToLower(strings.TrimSpace(f.Query)); q != "" {
		like := "%" + q + "%"
		query = query.Where("(LOWER(nama_jabatan) LIKE ? OR LOWER(instansi) LIKE ? OR LOWER(nama_pendidikan) LIKE ? OR LOWER(lokasi_formasi) LIKE ?)", like, like, like, like)
	}
	if v := strings.ToLower(strings.TrimSpace(f.Instansi)); v != "" {
		query = query.Where("LOWER(instansi) LIKE ?", "%"+v+"%")
	}
	if v := strings.ToLower(strings.TrimSpace(f.JenisPengadaan)); v != "" {
		query = query.Where("LOWER(jenis_pengadaan) = ?", v)
	}
	if v := strings.ToLower(strings.TrimSpace(f.GroupPendidikan)); v != "" {
		query = query.Where("LOWER(group_pendidikan) LIKE ?", "%"+v+"%")
	}
	if v := strings.ToLower(strings.TrimSpace(f.Lokasi)); v != "" {
		query = query.Where("LOWER(lokasi_formasi) LIKE ?", "%"+v+"%")
	}

	total, err := query.Count()
	if err != nil {
		return nil, 0, err
	}

	var rows []models.Formation
	if err := query.Order("instansi asc").Order("nama_jabatan asc").
		Offset((f.Page - 1) * f.PerPage).
		Limit(f.PerPage).
		Find(&rows); err != nil {
		return nil, 0, err
	}
	return rows, total, nil
}

func (s *FormationService) GetByExternalID(externalID string) (*models.Formation, error) {
	var row models.Formation
	if err := facades.Orm().Query().Where("external_id = ?", strings.TrimSpace(externalID)).First(&row); err != nil {
		return nil, err
	}
	if row.ID == 0 {
		return nil, errors.New("formasi tidak ditemukan")
	}
	return &row, nil
}
