package migrations

import (
	"goravel/app/facades"
)

type M20261212000011AddAvatarUrlToUsersTable struct{}

func (r *M20261212000011AddAvatarUrlToUsersTable) Signature() string {
	return "20261212000011_add_avatar_url_to_users_table"
}

func (r *M20261212000011AddAvatarUrlToUsersTable) Up() error {
	return facades.Schema().Sql(`
		ALTER TABLE users
		ADD COLUMN IF NOT EXISTS avatar_url VARCHAR(255) NOT NULL DEFAULT '';
	`)
}

func (r *M20261212000011AddAvatarUrlToUsersTable) Down() error {
	return facades.Schema().Sql(`
		ALTER TABLE users
		DROP COLUMN IF EXISTS avatar_url;
	`)
}
