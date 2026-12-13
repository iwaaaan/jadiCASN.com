package migrations

import (
	"goravel/app/facades"
)

type M20261211000009CreateMaterialsTables struct{}

func (r *M20261211000009CreateMaterialsTables) Signature() string {
	return "20261211000009_create_materials_tables"
}

func (r *M20261211000009CreateMaterialsTables) Up() error {
	return facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS materials (
			id BIGSERIAL PRIMARY KEY,
			slug VARCHAR(191) NOT NULL UNIQUE,
			subtest VARCHAR(10) NOT NULL CHECK (subtest IN ('INTRO', 'TWK', 'TIU', 'TKP')),
			module_title VARCHAR(191) NOT NULL,
			topic_title VARCHAR(191) NOT NULL,
			sort_order INT NOT NULL DEFAULT 0,
			read_minutes SMALLINT NOT NULL DEFAULT 5,
			content_markdown TEXT NOT NULL,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
		CREATE INDEX IF NOT EXISTS idx_materials_sort ON materials (sort_order ASC);

		CREATE TABLE IF NOT EXISTS user_material_progress (
			user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			material_id BIGINT NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
			completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			PRIMARY KEY (user_id, material_id)
		);
	`)
}

func (r *M20261211000009CreateMaterialsTables) Down() error {
	if err := facades.Schema().DropIfExists("user_material_progress"); err != nil {
		return err
	}
	return facades.Schema().DropIfExists("materials")
}
