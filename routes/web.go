package routes

import (
	contractshttp "github.com/goravel/framework/contracts/http"

	"goravel/app/facades"
)

func Web() {
	facades.Route().Get("/", func(ctx contractshttp.Context) contractshttp.Response {
		ctx.Response().Header("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet, noai, noimageai")
		return ctx.Response().File("./public/index.html")
	})

	facades.Route().Get("/robots.txt", func(ctx contractshttp.Context) contractshttp.Response {
		ctx.Response().Header("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet, noai, noimageai")
		return ctx.Response().File("./public/robots.txt")
	})

	facades.Route().Get("/favicon.ico", func(ctx contractshttp.Context) contractshttp.Response {
		return ctx.Response().File("./public/favicon.ico")
	})

	facades.Route().Get("/favicon.svg", func(ctx contractshttp.Context) contractshttp.Response {
		ctx.Response().Header("Content-Type", "image/svg+xml; charset=utf-8")
		return ctx.Response().File("./public/favicon.svg")
	})

	facades.Route().Get("/manifest.webmanifest", func(ctx contractshttp.Context) contractshttp.Response {
		ctx.Response().Header("Content-Type", "application/manifest+json; charset=utf-8")
		return ctx.Response().File("./public/manifest.webmanifest")
	})

	facades.Route().Get("/sw.js", func(ctx contractshttp.Context) contractshttp.Response {
		ctx.Response().Header("Content-Type", "application/javascript; charset=utf-8")
		ctx.Response().Header("Cache-Control", "no-cache, no-store, must-revalidate")
		ctx.Response().Header("Service-Worker-Allowed", "/")
		return ctx.Response().File("./public/sw.js")
	})

	facades.Route().Static("assets", "./public/assets")
	facades.Route().Static("data", "./public/data")
	facades.Route().Static("storage", "./storage/app/public")
}
