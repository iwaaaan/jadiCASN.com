package migrations

import (
	"goravel/app/facades"
)

type M20261213000019CreateFormationsTable struct{}

func (r *M20261213000019CreateFormationsTable) Signature() string {
	return "20261213000019_create_formations_table"
}

func (r *M20261213000019CreateFormationsTable) Up() error {
	return facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS formations (
			id BIGSERIAL PRIMARY KEY,
			external_id VARCHAR(64) NOT NULL UNIQUE,
			event_id VARCHAR(64) NOT NULL DEFAULT '',
			nama_event TEXT NOT NULL DEFAULT '',
			rekrutmen_id VARCHAR(64) NOT NULL DEFAULT '',
			instansi TEXT NOT NULL DEFAULT '',
			jenis_pengadaan VARCHAR(80) NOT NULL DEFAULT '',
			jenis_formasi VARCHAR(80) NOT NULL DEFAULT '',
			periode INTEGER NOT NULL DEFAULT 0,
			jabatan_kode VARCHAR(64) NOT NULL DEFAULT '',
			nama_jabatan TEXT NOT NULL DEFAULT '',
			group_pendidikan VARCHAR(100) NOT NULL DEFAULT '',
			nama_pendidikan TEXT NOT NULL DEFAULT '',
			lokasi_formasi TEXT NOT NULL DEFAULT '',
			is_disabilitas BOOLEAN NULL,
			jumlah INTEGER NOT NULL DEFAULT 0,
			usia_min INTEGER NULL,
			usia_max INTEGER NULL,
			jobdesc TEXT NOT NULL DEFAULT '',
			penghasilan_min BIGINT NULL,
			penghasilan_max BIGINT NULL,
			is_butuh_str BOOLEAN NULL,
			persyaratan JSONB NOT NULL DEFAULT '[]'::jsonb,
			structure_hash VARCHAR(64) NOT NULL DEFAULT '',
			is_active BOOLEAN NOT NULL DEFAULT TRUE,
			last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);

		CREATE INDEX IF NOT EXISTS idx_formations_instansi ON formations (instansi);
		CREATE INDEX IF NOT EXISTS idx_formations_jenis_pengadaan ON formations (jenis_pengadaan);
		CREATE INDEX IF NOT EXISTS idx_formations_group_pendidikan ON formations (group_pendidikan);
		CREATE INDEX IF NOT EXISTS idx_formations_lokasi_formasi ON formations (lokasi_formasi);
		CREATE INDEX IF NOT EXISTS idx_formations_is_active ON formations (is_active);
	`)
}

func (r *M20261213000019CreateFormationsTable) Down() error {
	return facades.Schema().DropIfExists("formations")
}
