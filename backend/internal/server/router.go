package server

import (
	"github.com/go-chi/chi/v5"
	"github.com/oceanmnn/personal-finance-tracker/internal/config"
	"github.com/oceanmnn/personal-finance-tracker/internal/handler"
	"github.com/oceanmnn/personal-finance-tracker/internal/middleware"
)

func setupRoutes(r chi.Router, h *handler.Handler, cfg *config.Config) {
	authMw := middleware.Auth(cfg.JWTSecret)
	authOptMw := middleware.OptionalAuth(cfg.JWTSecret)

	// Auth routes
	r.Route("/api/auth", func(r chi.Router) {
		r.With(middleware.RateLimit(cfg.RateLimitAuth, cfg.RateLimitAuthWin)).Post("/register", h.Auth.Register)
		r.With(middleware.RateLimit(cfg.RateLimitAuth, cfg.RateLimitAuthWin)).Post("/login", h.Auth.Login)
		r.Post("/refresh", h.Auth.Refresh)
		r.With(authMw).Post("/logout", h.Auth.Logout)
		r.With(authOptMw).Get("/me", h.Auth.Me)
		r.With(authMw).Delete("/profile", h.Auth.DeleteProfile)
	})

	// Protected API v1
	r.Route("/api/v1", func(r chi.Router) {
		r.Use(authMw)
		r.Use(middleware.RateLimit(cfg.RateLimitGeneral, cfg.RateLimitGenWin))

		r.Route("/categories", func(r chi.Router) {
			r.Get("/", h.Category.List)
			r.Post("/", h.Category.Create)
			r.Put("/{id}", h.Category.Update)
			r.Delete("/{id}", h.Category.Delete)
		})

		r.Route("/budgets", func(r chi.Router) {
			r.Get("/", h.Budget.List)
			r.Post("/", h.Budget.Upsert)
		})

		r.Route("/transactions", func(r chi.Router) {
			r.Get("/", h.Transaction.List)
			r.Post("/", h.Transaction.Create)
			r.Patch("/{id}", h.Transaction.Update)
			r.Delete("/{id}", h.Transaction.Delete)
			r.Post("/import-preview", h.Transaction.ImportPreview)
			r.Post("/import-confirm", h.Transaction.ImportConfirm)
		})

		r.Route("/savings-goals", func(r chi.Router) {
			r.Get("/", h.SavingsGoal.List)
			r.Post("/", h.SavingsGoal.Create)
			r.Patch("/{id}", h.SavingsGoal.Update)
			r.Delete("/{id}", h.SavingsGoal.Delete)
		})

		r.Route("/accounts", func(r chi.Router) {
			r.Get("/", h.Account.List)
			r.Post("/", h.Account.Create)
			r.Patch("/{id}", h.Account.Update)
			r.Delete("/{id}", h.Account.Delete)
		})

		r.Route("/recurring-transactions", func(r chi.Router) {
			r.Get("/", h.Recurring.List)
			r.Post("/", h.Recurring.Create)
			r.Patch("/{id}", h.Recurring.Update)
			r.Delete("/{id}", h.Recurring.Delete)
		})

		r.Get("/insights/monthly", h.Insight.Monthly)
		r.Get("/export/csv", h.Export.CSV)
		r.Post("/gemini/analyze", h.Gemini.Analyze)
	})
}
