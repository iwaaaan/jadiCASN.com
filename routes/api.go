package routes

import (
	"fmt"
	"net/http"

	contractshttp "github.com/goravel/framework/contracts/http"
	"github.com/goravel/framework/contracts/route"
	"github.com/goravel/framework/http/limit"
	httpmiddleware "github.com/goravel/framework/http/middleware"

	"goravel/app/facades"
	v1 "goravel/app/http/controllers/api/v1"
	"goravel/app/http/middleware"
	"goravel/app/http/responses"
)

func registerRateLimiters() {
	facades.RateLimiter().For("auth", func(ctx contractshttp.Context) contractshttp.Limit {
		return limit.PerMinute(20).By(ctx.Request().Ip()).Response(func(c contractshttp.Context) {
			_ = c.Response().Json(http.StatusTooManyRequests, map[string]any{
				"error": responses.ErrorBody{
					Code:    "RATE_LIMITED",
					Message: "Terlalu banyak permintaan autentikasi, silakan coba lagi sebentar lagi",
				},
				"meta": responses.MetaPayload{RequestID: responses.GetRequestID(c)},
			}).Abort()
		})
	})

	facades.RateLimiter().For("api", func(ctx contractshttp.Context) contractshttp.Limit {
		key := ctx.Request().Ip()
		if u := middleware.CurrentUser(ctx); u != nil {
			key = fmt.Sprintf("user:%d", u.ID)
		}
		return limit.PerMinute(180).By(key).Response(func(c contractshttp.Context) {
			_ = c.Response().Json(http.StatusTooManyRequests, map[string]any{
				"error": responses.ErrorBody{
					Code:    "RATE_LIMITED",
					Message: "Batas laju permintaan terlampaui, mohon tunggu sebentar",
				},
				"meta": responses.MetaPayload{RequestID: responses.GetRequestID(c)},
			}).Abort()
		})
	})
}

func Api() {
	registerRateLimiters()

	authCtrl := v1.NewAuthController()
	dashboardCtrl := v1.NewDashboardController()
	assessmentCtrl := v1.NewAssessmentController()
	leaderboardCtrl := v1.NewLeaderboardController()
	materialCtrl := v1.NewMaterialController()
	reportCtrl := v1.NewQuestionReportController()
	adminUserCtrl := v1.NewAdminUserController()
	adminReportCtrl := v1.NewAdminQuestionReportController()
	drillingCtrl := v1.NewDrillingController()
	analyticsCtrl := v1.NewAnalyticsController()
	supportCtrl := v1.NewSupportController()
	formationCtrl := v1.NewFormationController()

	facades.Route().Prefix("api/v1").Group(func(router route.Router) {
		router.Get("/health", func(ctx contractshttp.Context) contractshttp.Response {
			return responses.Success(ctx, http.StatusOK, map[string]any{
				"status":  "ok",
				"service": "jadicasn.com API v1",
			})
		})

		// Public Auth Endpoints
		router.Prefix("auth").Middleware(httpmiddleware.Throttle("auth")).Group(func(authRouter route.Router) {
			authRouter.Post("/register", authCtrl.Register)
			authRouter.Post("/login", authCtrl.Login)
			authRouter.Get("/providers", authCtrl.Providers)
			authRouter.Get("/google", authCtrl.GoogleRedirect)
			authRouter.Get("/google/callback", authCtrl.GoogleCallback)
		})

		// Token Refresh Endpoint (accepts expired token within refresh_ttl window)
		router.Middleware(middleware.JwtRefreshAuth(), httpmiddleware.Throttle("auth")).Post("/auth/refresh", authCtrl.Refresh)

		// Protected API v1 Endpoints
		router.Middleware(middleware.JwtAuth(), httpmiddleware.Throttle("api")).Group(func(protected route.Router) {
			protected.Post("/auth/logout", authCtrl.Logout)
			protected.Get("/me", authCtrl.Me)
			protected.Patch("/me", authCtrl.UpdateMe)
			protected.Post("/me/avatar", authCtrl.UploadAvatar)
			protected.Delete("/me/avatar", authCtrl.DeleteAvatar)

			protected.Get("/dashboard", dashboardCtrl.Index)
			protected.Get("/analytics", analyticsCtrl.Show)
			protected.Get("/support", supportCtrl.List)
			protected.Post("/support", supportCtrl.Create)

			protected.Get("/daily-quiz/today", assessmentCtrl.TodayDailyQuiz)
			protected.Get("/daily-quizzes/today", assessmentCtrl.TodayDailyQuizzes)
			protected.Get("/tryouts", assessmentCtrl.ListTryouts)
			protected.Get("/tryouts/{slug}", assessmentCtrl.GetTryoutDetail)

			protected.Post("/assessments/{slug}/attempts", assessmentCtrl.StartAttempt)
			protected.Get("/assessments/{slug}/leaderboard", leaderboardCtrl.Show)

			protected.Get("/attempts/{uuid}", assessmentCtrl.GetAttempt)
			protected.Patch("/attempts/{uuid}/answers", assessmentCtrl.BatchSaveAnswers)
			protected.Post("/attempts/{uuid}/submit", assessmentCtrl.SubmitAttempt)

			protected.Get("/drilling/topics", drillingCtrl.Topics)
			protected.Post("/drilling/sessions", drillingCtrl.CreateSession)
			protected.Get("/drilling/sessions/{uuid}", drillingCtrl.GetSession)
			protected.Patch("/drilling/sessions/{uuid}/answers", drillingCtrl.SaveAnswers)
			protected.Post("/drilling/sessions/{uuid}/submit", drillingCtrl.SubmitSession)
			protected.Get("/drilling/sessions/{uuid}/review", drillingCtrl.ReviewSession)
			protected.Get("/attempts/{uuid}/review", assessmentCtrl.GetAttemptReview)

			protected.Get("/history", assessmentCtrl.ListHistory)

			protected.Get("/materials", materialCtrl.Index)
			protected.Get("/materials/{slug}", materialCtrl.Show)
			protected.Post("/materials/{slug}/toggle-complete", materialCtrl.ToggleComplete)

			protected.Get("/formasi", formationCtrl.Index)
			protected.Get("/formasi/{id}", formationCtrl.Show)

			protected.Post("/questions/{id}/report", reportCtrl.Store)

			protected.Prefix("admin").Middleware(middleware.AdminOnly()).Group(func(adminRouter route.Router) {
				adminRouter.Get("/users", adminUserCtrl.ListUsers)
				adminRouter.Patch("/users/{id}/status", adminUserCtrl.UpdateUserStatus)
				adminRouter.Patch("/users/{id}/role", adminUserCtrl.UpdateUserRole)
				adminRouter.Get("/registration-settings", adminUserCtrl.GetRegistrationSettings)
				adminRouter.Patch("/registration-settings", adminUserCtrl.UpdateRegistrationMode)
				adminRouter.Post("/allowed-emails", adminUserCtrl.AddAllowedEmails)
				adminRouter.Delete("/allowed-emails/{id}", adminUserCtrl.DeleteAllowedEmail)
				adminRouter.Get("/question-reports", adminReportCtrl.ListReports)
				adminRouter.Patch("/question-reports/{id}", adminReportCtrl.UpdateReportStatus)
				adminRouter.Patch("/questions/{id}", adminReportCtrl.UpdateQuestion)
			})
		})
	})
}
