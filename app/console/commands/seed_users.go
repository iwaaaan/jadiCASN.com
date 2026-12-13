package commands

import (
	"github.com/goravel/framework/contracts/console"
	"github.com/goravel/framework/contracts/console/command"

	"goravel/database/seeders"
)

type SeedUsers struct{}

func (r *SeedUsers) Signature() string {
	return "users:seed"
}

func (r *SeedUsers) Description() string {
	return "Semai akun admin dan akun peserta contoh beserta sampel peringkat Tryout CAT"
}

func (r *SeedUsers) Extend() command.Extend {
	return command.Extend{
		Category: "maucasn",
	}
}

func (r *SeedUsers) Handle(ctx console.Context) error {
	seeder := &seeders.UserSeeder{}
	if err := seeder.Run(); err != nil {
		ctx.Error("Gagal menyemai akun: " + err.Error())
		return err
	}
	ctx.Info("Akun admin dan akun peserta contoh berhasil disemai.")
	return nil
}
