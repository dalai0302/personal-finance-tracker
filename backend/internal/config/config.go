package config

import (
	"github.com/caarlos0/env/v11"
)

type Config struct {
	DatabaseURL       string `env:"DATABASE_URL"`           // postgres://user:pass@host:5432/tugrug
	JWTSecret         string `env:"JWT_SECRET"`             // HMAC key for JWT signing
	GeminiAPIKey      string `env:"GEMINI_API_KEY"`         // Google Gemini AI API key
	CORSOrigins       string `env:"CORS_ORIGINS"`           // comma-separated allowed origins
	Port              int    `env:"PORT" envDefault:"8080"`
	AppURL            string `env:"APP_URL"`                // self-referential URL for callbacks
	Environment       string `env:"ENV" envDefault:"development"`
	RecurringInterval int    `env:"RECURRING_INTERVAL_MIN" envDefault:"60"` // minutes between recurring processing
	DatabaseMaxConns  int    `env:"DATABASE_MAX_CONNS" envDefault:"25"`
	DatabaseMinConns  int    `env:"DATABASE_MIN_CONNS" envDefault:"5"`
	RateLimitAuth     int    `env:"RATE_LIMIT_AUTH" envDefault:"10"`       // auth requests per window
	RateLimitAuthWin  int    `env:"RATE_LIMIT_AUTH_WIN_MIN" envDefault:"15"` // window in minutes
	RateLimitGeneral  int    `env:"RATE_LIMIT_GENERAL" envDefault:"100"`   // general requests per window
	RateLimitGenWin   int    `env:"RATE_LIMIT_GEN_WIN_MIN" envDefault:"1"`   // window in minutes
	BCryptCost        int    `env:"BCRYPT_COST" envDefault:"12"`
	AccessTokenTTL    int    `env:"ACCESS_TOKEN_TTL_MIN" envDefault:"15"`      // minutes
	RefreshTokenTTL   int    `env:"REFRESH_TOKEN_TTL_HOURS" envDefault:"168"`  // hours (7 days)
}

func Load() (*Config, error) {
	cfg := &Config{}
	if err := env.Parse(cfg); err != nil {
		return nil, err
	}
	return cfg, nil
}
