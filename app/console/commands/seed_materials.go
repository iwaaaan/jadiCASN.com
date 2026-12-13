package commands

import (
	"github.com/goravel/framework/contracts/console"
	"github.com/goravel/framework/contracts/console/command"

	"goravel/database/seeders"
)

type SeedMaterials struct{}

func (r *SeedMaterials) Signature() string {
	return "materials:seed"
}

func (r *SeedMaterials) Description() string {
	return "Semai modul dan topik Materi SKD HOTS ke database secara idempoten"
}

func (r *SeedMaterials) Extend() command.Extend {
	return command.Extend{
		Category: "maucasn",
	}
}

func (r *SeedMaterials) Handle(ctx console.Context) error {
	seeder := &seeders.MaterialSeeder{}
	if err := seeder.Run(); err != nil {
		ctx.Error("Gagal menyemai materi: " + err.Error())
		return err
	}
	ctx.Info("Materi SKD HOTS berhasil disemai.")
	return nil
}
