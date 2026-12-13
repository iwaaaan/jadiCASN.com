package models

import (
	"encoding/json"
	"time"
)

type Formation struct {
	ID              uint            `gorm:"primaryKey" json:"id"`
	ExternalID      string          `gorm:"column:external_id;uniqueIndex" json:"external_id"`
	EventID         string          `gorm:"column:event_id" json:"event_id"`
	NamaEvent       string          `gorm:"column:nama_event" json:"nama_event"`
	RekrutmenID     string          `gorm:"column:rekrutmen_id" json:"rekrutmen_id"`
	Instansi        string          `gorm:"column:instansi" json:"instansi"`
	JenisPengadaan  string          `gorm:"column:jenis_pengadaan" json:"jenis_pengadaan"`
	JenisFormasi    string          `gorm:"column:jenis_formasi" json:"jenis_formasi"`
	Periode         int             `gorm:"column:periode" json:"periode"`
	JabatanKode     string          `gorm:"column:jabatan_kode" json:"jabatan_kode"`
	NamaJabatan     string          `gorm:"column:nama_jabatan" json:"nama_jabatan"`
	GroupPendidikan string          `gorm:"column:group_pendidikan" json:"group_pendidikan"`
	NamaPendidikan  string          `gorm:"column:nama_pendidikan" json:"nama_pendidikan"`
	LokasiFormasi   string          `gorm:"column:lokasi_formasi" json:"lokasi_formasi"`
	IsDisabilitas   *bool           `gorm:"column:is_disabilitas" json:"is_disabilitas"`
	Jumlah          int             `gorm:"column:jumlah" json:"jumlah"`
	UsiaMin         *int            `gorm:"column:usia_min" json:"usia_min"`
	UsiaMax         *int            `gorm:"column:usia_max" json:"usia_max"`
	Jobdesc         string          `gorm:"column:jobdesc" json:"jobdesc"`
	PenghasilanMin  *int64          `gorm:"column:penghasilan_min" json:"penghasilan_min"`
	PenghasilanMax  *int64          `gorm:"column:penghasilan_max" json:"penghasilan_max"`
	IsButuhSTR      *bool           `gorm:"column:is_butuh_str" json:"is_butuh_str"`
	Persyaratan     json.RawMessage `gorm:"column:persyaratan;type:jsonb" json:"persyaratan"`
	StructureHash   string          `gorm:"column:structure_hash" json:"structure_hash"`
	IsActive        bool            `gorm:"column:is_active;default:true" json:"is_active"`
	LastSyncedAt    time.Time       `gorm:"column:last_synced_at" json:"last_synced_at"`
	CreatedAt       time.Time       `gorm:"column:created_at" json:"created_at"`
	UpdatedAt       time.Time       `gorm:"column:updated_at" json:"updated_at"`
}

func (f *Formation) TableName() string {
	return "formations"
}
