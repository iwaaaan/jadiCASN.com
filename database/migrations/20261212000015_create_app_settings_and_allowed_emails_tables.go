package migrations

import (
	"goravel/app/facades"
)

type M20261212000015CreateAppSettingsAndAllowedEmailsTables struct{}

func (r *M20261212000015CreateAppSettingsAndAllowedEmailsTables) Signature() string {
	return "20261212000015_create_app_settings_and_allowed_emails_tables"
}

func (r *M20261212000015CreateAppSettingsAndAllowedEmailsTables) Up() error {
	if err := facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS app_settings (
			key VARCHAR(100) PRIMARY KEY,
			value TEXT NOT NULL DEFAULT '',
			updated_at TIMESTAMP NULL
		);
	`); err != nil {
		return err
	}

	if err := facades.Schema().Sql(`
		INSERT INTO app_settings (key, value, updated_at)
		VALUES ('registration_mode', 'open', NOW())
		ON CONFLICT (key) DO NOTHING;
	`); err != nil {
		return err
	}

	return facades.Schema().Sql(`
		CREATE TABLE IF NOT EXISTS allowed_emails (
			id BIGSERIAL PRIMARY KEY,
			email VARCHAR(190) NOT NULL UNIQUE,
			note VARCHAR(255) NOT NULL DEFAULT '',
			created_by BIGINT NULL,
			created_at TIMESTAMP NOT NULL DEFAULT NOW()
		);
	`)
}

func (r *M20261212000015CreateAppSettingsAndAllowedEmailsTables) Down() error {
	if err := facades.Schema().Sql(`DROP TABLE IF EXISTS allowed_emails;`); err != nil {
		return err
	}
	return facades.Schema().Sql(`DROP TABLE IF EXISTS app_settings;`)
}
