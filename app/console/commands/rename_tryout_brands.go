package commands

import (
	"fmt"
	"strings"

	"github.com/goravel/framework/contracts/console"
	"github.com/goravel/framework/contracts/console/command"

	"goravel/app/facades"
	"goravel/app/models"
)

type RenameTryoutBrands struct{}

func (r *RenameTryoutBrands) Signature() string {
	return "tryout:rename-brands"
}

func (r *RenameTryoutBrands) Description() string {
	return "Ganti nama Viracun menjadi vr dan Privat Alfaiz menjadi pa pada judul paket tryout"
}

func (r *RenameTryoutBrands) Extend() command.Extend {
	return command.Extend{
		Category: "maucasn",
	}
}

func (r *RenameTryoutBrands) Handle(ctx console.Context) error {
	var assessments []models.Assessment
	if err := facades.Orm().Query().Find(&assessments); err != nil {
		return err
	}

	replacer := strings.NewReplacer(
		"Viracun", "vr",
		"viracun", "vr",
		"Privat Alfaiz", "pa",
		"privat alfaiz", "pa",
		"Alfaiz", "pa",
		"alfaiz", "pa",
	)

	updated := 0
	for _, a := range assessments {
		nextTitle := replacer.Replace(a.Title)
		if nextTitle != a.Title {
			if _, err := facades.Orm().Query().
				Model(&models.Assessment{}).
				Where("id = ?", a.ID).
				Update("title", nextTitle); err != nil {
				return err
			}
			ctx.Info(fmt.Sprintf("Updated #%d: %q -> %q", a.ID, a.Title, nextTitle))
			updated++
		}
	}

	ctx.Info(fmt.Sprintf("Selesai. Total %d paket diperbarui.", updated))
	return nil
}
