# Go Backend Architecture

This skill provides the complete Go backend architecture plan for the Personal Finance Tracker (Төгрөг) project.

## Когда использовать

Используй этот skill когда нужно:
- Понять архитектуру Go backend
- Создать новый файл/пакет в backend
- Понять структуру проекта
- Выполнить миграцию с TypeScript на Go

## Project Structure

```
backend/
├── cmd/server/main.go              # Entry point
├── internal/
│   ├── config/config.go            # Env-based config
│   ├── server/server.go            # HTTP server, graceful shutdown
│   ├── server/router.go            # Route definitions
│   ├── handler/                    # HTTP handlers (parse → validate → call service → respond)
│   ├── service/                    # Business logic layer
│   ├── repository/                 # PostgreSQL data access
│   ├── model/                      # Domain models + DTOs
│   ├── middleware/                 # Auth, CORS, ratelimit, logger
│   ├── ai/gemini.go                # Gemini API client
│   └── cron/recurring.go           # Recurring transactions scheduler
├── migrations/                     # golang-migrate SQL files
├── Dockerfile
├── docker-compose.yml
└── Makefile
```

## Key Libraries

- **Router**: go-chi/chi/v5
- **DB**: jackc/pgx/v5 (pgxpool)
- **Migrations**: golang-migrate/migrate
- **Auth**: golang-jwt/jwt/v5 (access 15min + refresh 7d)
- **Validation**: go-playground/validator/v10
- **Config**: caarlos0/env
- **Cron**: robfig/cron/v3
- **Logging**: log/slog (stdlib)
- **Testing**: stretchr/testify
- **Excel**: xuri/excelize/v2

## Layered Architecture Rules

1. **Handler**: Parse HTTP request → Validate → Call service → Write HTTP response. NO business logic.
2. **Service**: Business logic, orchestration, cross-cutting concerns. NO SQL queries.
3. **Repository**: Pure SQL via pgx. NO business logic.
4. **Model**: Shared across all layers. JSON + DB struct tags.

## Dependency Flow

```
Request → Router → Middleware(auth, CORS, rate-limit)
  → Handler → Service → Repository → pgx → PostgreSQL
                Service → AI → Gemini API
Cron → Service → Repository
```

## API Pattern

All responses use envelope:
```json
{
  "data": { ... },
  "error": { "code": "VALIDATION_ERROR", "message": "..." },
  "meta": { "page": 1, "limit": 50, "total": 200 }
}
```

## Auth Flow

- Register/Login → bcrypt → JWT access_token (15min) + refresh_token (7d)
- refresh_token hash stored in `sessions` table
- Middleware validates Bearer token, injects user_id into context
- Logout revokes refresh_token

## Error Codes

- `VALIDATION_ERROR` (400)
- `NOT_FOUND` (404)
- `UNAUTHORIZED` (401)
- `FORBIDDEN` (403)
- `CONFLICT` (409)
- `RATE_LIMITED` (429)
- `INTERNAL_ERROR` (500)
- `AI_UNAVAILABLE` (503)

## Database

PostgreSQL 16, 8 tables: users, categories, budgets, transactions, savings_goals, accounts, recurring_transactions, audit_logs, sessions.

UUID PKs, JSONB for metadata, DATE/TIMESTAMPTZ for temporal data.

See `docs/ARCHITECTURE.md` for full schema.

## Testing Strategy

- Repository: testcontainers-go with real PostgreSQL
- Service: testify/mock interfaces
- Handler: httptest.ResponseRecorder
- Integration: httptest + testcontainers

## Service Interface Pattern (for mockability)

```go
type TransactionRepository interface {
    List(ctx context.Context, userID string, opts ListOpts) ([]model.Transaction, *Pagination, error)
    GetByID(ctx context.Context, id, userID string) (*model.Transaction, error)
    Create(ctx context.Context, tx *model.Transaction) error
    Update(ctx context.Context, id, userID string, updates map[string]any) error
    Delete(ctx context.Context, id, userID string) error
    GetHashes(ctx context.Context, userID string) (map[string]bool, error)
}
```
