package migrations

import (
	"goravel/app/facades"
)

type M20261211000002CreateImportBatchesTable struct{}

func (r *M20261211000002CreateImportBatchesTable) Signature() string {
	return "20261211000002_create_import_batches_table"
}

func (r *M20261211000002CreateImportBatchesTable) Up() error {
	return facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS import_batches (
			id BIGSERIAL PRIMARY KEY,
			source_filename VARCHAR(255) NOT NULL,
			file_sha256 CHAR(64) NOT NULL UNIQUE,
			total_rows INT NOT NULL DEFAULT 0,
			imported_rows INT NOT NULL DEFAULT 0,
			image_failures INT NOT NULL DEFAULT 0,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
	`)
}

func (r *M20261211000002CreateImportBatchesTable) Down() error {
	return facades.Schema().DropIfExists("import_batches")
}
