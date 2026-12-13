package migrations

import (
	"goravel/app/facades"
)

type M20261212000014AddIsActiveToUsersTable struct{}

func (r *M20261212000014AddIsActiveToUsersTable) Signature() string {
	return "20261212000014_add_is_active_to_users_table"
}

func (r *M20261212000014AddIsActiveToUsersTable) Up() error {
	return facades.Schema().Sql(`
		ALTER TABLE users
		ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
	`)
}

func (r *M20261212000014AddIsActiveToUsersTable) Down() error {
	return facades.Schema().Sql(`
		ALTER TABLE users
		DROP COLUMN IF EXISTS is_active;
	`)
}
