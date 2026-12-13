package migrations

import (
	"goravel/app/facades"
)

type M20261211000001CreateUsersTable struct{}

func (r *M20261211000001CreateUsersTable) Signature() string {
	return "20261211000001_create_users_table"
}

func (r *M20261211000001CreateUsersTable) Up() error {
	return facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS users (
			id BIGSERIAL PRIMARY KEY,
			uuid UUID NOT NULL UNIQUE,
			name VARCHAR(150) NOT NULL,
			email VARCHAR(191) NOT NULL UNIQUE,
			password_hash VARCHAR(255) NOT NULL,
			role VARCHAR(20) NOT NULL DEFAULT 'user',
			is_name_masked BOOLEAN NOT NULL DEFAULT FALSE,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
	`)
}

func (r *M20261211000001CreateUsersTable) Down() error {
	return facades.Schema().DropIfExists("users")
}
