package migrations

import (
	"goravel/app/facades"
)

type M20261212000012AddTargetInstansiToUsersTable struct{}

func (r *M20261212000012AddTargetInstansiToUsersTable) Signature() string {
	return "20261212000012_add_target_instansi_to_users_table"
}

func (r *M20261212000012AddTargetInstansiToUsersTable) Up() error {
	return facades.Schema().Sql(`
		ALTER TABLE users
		ADD COLUMN IF NOT EXISTS target_instansi VARCHAR(150) NOT NULL DEFAULT '';
	`)
}

func (r *M20261212000012AddTargetInstansiToUsersTable) Down() error {
	return facades.Schema().Sql(`
		ALTER TABLE users
		DROP COLUMN IF EXISTS target_instansi;
	`)
}
