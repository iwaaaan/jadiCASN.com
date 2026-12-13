package migrations

import (
	"goravel/app/facades"
)

type M20261212000013AddActiveTokenHashToUsersTable struct{}

func (r *M20261212000013AddActiveTokenHashToUsersTable) Signature() string {
	return "20261212000013_add_active_token_hash_to_users_table"
}

func (r *M20261212000013AddActiveTokenHashToUsersTable) Up() error {
	return facades.Schema().Sql(`
		ALTER TABLE users
		ADD COLUMN IF NOT EXISTS active_token_hash VARCHAR(64) NOT NULL DEFAULT '';
	`)
}

func (r *M20261212000013AddActiveTokenHashToUsersTable) Down() error {
	return facades.Schema().Sql(`
		ALTER TABLE users
		DROP COLUMN IF EXISTS active_token_hash;
	`)
}
