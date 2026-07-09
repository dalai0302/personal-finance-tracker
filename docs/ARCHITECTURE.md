# Төгрөг — Backend Architecture Plan

## Go Backend Руу Шилжих Төлөвлөгөө

### 1. Зорилго

Одоогийн Express/TypeScript/SQLite монолит backend-ийг Go хэл дээрх production-ready, layered architecture-тай backend болгон шилжүүлэх. PostgreSQL руу migrate хийж, Docker/VPS болон Vercel serverless аль аланд ажиллах чадвартай байх.

---

### 2. Project Layout

```
backend/
├── cmd/
│   └── server/
│       └── main.go                 # Entry point, server start
├── internal/
│   ├── config/
│   │   └── config.go               # Env-based configuration (caarlos0/env)
│   ├── server/
│   │   ├── server.go               # HTTP server setup, graceful shutdown
│   │   └── router.go               # Route definitions, middleware wiring
│   ├── handler/
│   │   ├── auth.go                 # Register, login, refresh, logout, profile
│   │   ├── category.go             # CRUD
│   │   ├── budget.go               # List, upsert
│   │   ├── transaction.go          # CRUD, list with pagination/filtering
│   │   ├── savings_goal.go         # CRUD
│   │   ├── account.go              # CRUD
│   │   ├── recurring.go            # CRUD
│   │   ├── insight.go              # Monthly insights
│   │   ├── export.go               # CSV export
│   │   └── gemini.go               # AI coach analysis
│   ├── middleware/
│   │   ├── auth.go                 # JWT bearer token validation
│   │   ├── ratelimit.go            # Per-endpoint rate limiting
│   │   ├── cors.go                 # CORS headers
│   │   └── logger.go               # Structured request logging
│   ├── service/
│   │   ├── auth.go                 # Registration, login, JWT issuance, refresh rotation
│   │   ├── category.go             # Business logic, ownership checks
│   │   ├── budget.go               # Monthly budget logic, auto-defaults
│   │   ├── transaction.go          # Create/update with normalization
│   │   ├── insight.go              # Monthly aggregation, category totals
│   │   ├── categorization.go       # Merchant normalization + auto-categorization engine
│   │   ├── import.go               # CSV/Excel/PDF parsing, duplicate detection
│   │   ├── export.go               # CSV generation
│   │   ├── recurring.go            # CRUD + due processing
│   │   └── gemini.go               # Prompt construction, AI call
│   ├── repository/
│   │   ├── user.go                 # Users table queries
│   │   ├── category.go             # Categories table
│   │   ├── budget.go               # Budgets table
│   │   ├── transaction.go          # Transactions table (hashed, paginated)
│   │   ├── savings_goal.go         # Savings goals table
│   │   ├── account.go              # Accounts table
│   │   ├── recurring.go            # Recurring transactions table
│   │   └── audit_log.go            # Audit logs table
│   ├── model/
│   │   ├── user.go                 # Domain models (json + db tags)
│   │   ├── transaction.go
│   │   ├── category.go
│   │   ├── budget.go
│   │   ├── savings_goal.go
│   │   ├── account.go
│   │   ├── recurring.go
│   │   ├── import.go              # Import preview DTOs
│   │   └── api.go                 # Standard response envelope: { data, error, meta }
│   ├── ai/
│   │   └── gemini.go               # Gemini API client wrapper
│   └── cron/
│       └── recurring.go            # robfig/cron job for recurring transactions
├── migrations/
│   ├── 000001_init.up.sql          # Initial schema
│   ├── 000001_init.down.sql
│   ├── 000002_seed_defaults.up.sql # Default categories + indexes
│   └── 000002_seed_defaults.down.sql
├── Dockerfile                      # Multi-stage build
├── docker-compose.yml              # Go app + PostgreSQL + optional Redis
├── go.mod
├── go.sum
├── Makefile
└── .env.example
```

---

### 3. Key Library Choices

| Concern | Library | Учир |
|---------|---------|------|
| Router | `go-chi/chi/v5` | Stdlib-compatible, lightweight, middleware chaining |
| DB driver | `jackc/pgx/v5` | Хамгийн сайн PostgreSQL driver, pgxpool |
| Migrations | `golang-migrate/migrate` | File-based SQL migrations |
| Auth | `golang-jwt/jwt/v5` | JWT access (15min) + refresh (7d) tokens |
| Validation | `go-playground/validator/v10` | Struct tag-based input validation |
| Config | `caarlos0/env` | 12-factor app env config |
| Cron | `robfig/cron/v3` | Recurring transaction scheduler |
| Logging | `log/slog` (stdlib) | Structured JSON logging |
| Testing | `stretchr/testify` | Assertions + mocks |
| Excel | `xuri/excelize/v2` | .xlsx/.xls file parsing |
| Rate limit | Self-managed (in-memory or Redis) | Token bucket / sliding window |

---

### 4. Dependency Flow

```
Client → chi Router → Middleware (auth, CORS, rate-limit, logger)
                         → Handler (parse request → validate → call service → write response)
                              → Service (business logic, orchestration)
                                   → Repository (SQL queries via pgx)
                                   → AI (Gemini API calls)
Cron → Service → Repository
```

**Заавар:**
- Handler-д **бизнес логик байхгүй**. Handler зөвхөн: parse request → validate → call service → write response
- Service-д **SQL query байхгүй**. Service зөвхөн: бизнес логик → repository дуудах
- Repository-д **бизнес логик байхгүй**. Repository зөвхөн: SQL query-ууд
- Model-үүд handler/service/repository хооронд shared байна. Handler-д тусдаа DTO байхгүй (энгийн бол)

---

### 5. Database Schema (PostgreSQL)

```sql
-- Users
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Categories
CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
    is_custom BOOLEAN NOT NULL DEFAULT false,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Budgets
CREATE TABLE budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    category_id UUID,
    month TEXT NOT NULL,        -- 'YYYY-MM'
    limit_amount INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ
);

-- Transactions
CREATE TABLE transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    normalized_description TEXT DEFAULT '',
    amount INTEGER NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('income', 'expense', 'transfer')),
    category TEXT DEFAULT '',
    occurred_at DATE NOT NULL,
    account TEXT DEFAULT '',
    note TEXT,
    external_hash TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Savings Goals
CREATE TABLE savings_goals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    target_amount INTEGER NOT NULL,
    current_amount INTEGER NOT NULL DEFAULT 0,
    deadline DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Accounts
CREATE TABLE accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'checking',
    balance INTEGER NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'MNT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Recurring Transactions
CREATE TABLE recurring_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    amount INTEGER NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('income', 'expense', 'transfer')),
    category TEXT DEFAULT '',
    account TEXT DEFAULT '',
    interval_value INTEGER NOT NULL DEFAULT 1,
    interval_type TEXT NOT NULL DEFAULT 'monthly',
    next_date DATE NOT NULL,
    end_date DATE,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Audit Logs
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_transactions_user_date ON transactions(user_id, occurred_at DESC);
CREATE INDEX idx_transactions_user_hash ON transactions(user_id, external_hash);
CREATE INDEX idx_budgets_user_month ON budgets(user_id, month);
CREATE INDEX idx_categories_user ON categories(user_id);
CREATE INDEX idx_accounts_user ON accounts(user_id);
CREATE INDEX idx_recurring_next ON recurring_transactions(next_date);
CREATE INDEX idx_audit_user ON audit_logs(user_id);
```

**SQLite-ээс ялгаатай өөрчлөлтүүд:**
- `UUID` primary key (TEXT биш)
- `JSONB` metadata (TEXT биш)
- `BOOLEAN` (INTEGER 0/1 биш)
- `DATE` / `TIMESTAMPTZ` (TEXT биш)
- `gen_random_uuid()` default

---

### 6. API Endpoints

Бүх endpoint `Content-Type: application/json` (export/csv-ээс бусад).

Standard response envelope:
```json
{
  "data": { ... },
  "error": { "code": "VALIDATION_ERROR", "message": "..." },
  "meta": { "page": 1, "limit": 50, "total": 200 }
}
```

#### Auth (`/api/auth`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/auth/register` | No | Бүртгүүлэх (email, password) → { access_token, refresh_token, user } |
| POST | `/api/auth/login` | No | Нэвтрэх (email, password) → { access_token, refresh_token, user } |
| POST | `/api/auth/refresh` | No | Access token refresh (refresh_token) → { access_token, refresh_token } |
| POST | `/api/auth/logout` | Yes | Refresh token-ийг revoke хийх |
| GET | `/api/auth/me` | No | Bearer token-оос user мэдээлэл авах |
| DELETE | `/api/auth/profile` | Yes | Бүх өгөгдлийг устгах |

#### Resources (`/api/v1/`)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/categories` | Ангиллын жагсаалт (default + user custom) |
| POST | `/api/v1/categories` | Custom ангилал үүсгэх |
| PUT | `/api/v1/categories/:id` | Ангиллын нэр өөрчлөх |
| DELETE | `/api/v1/categories/:id` | Custom ангилал устгах |
| GET | `/api/v1/budgets?month=YYYY-MM` | Төсвийн жагсаалт |
| POST | `/api/v1/budgets` | Төсөв үүсгэх/шинэчлэх |
| GET | `/api/v1/transactions?from=&to=&page=&limit=` | Гүйлгээний жагсаалт (paginated) |
| POST | `/api/v1/transactions` | Гүйлгээ үүсгэх |
| PATCH | `/api/v1/transactions/:id` | Гүйлгээ засах |
| DELETE | `/api/v1/transactions/:id` | Гүйлгээ устгах |
| GET | `/api/v1/savings-goals` | Хуримтлалын зорилгын жагсаалт |
| POST | `/api/v1/savings-goals` | Зорилго үүсгэх |
| PATCH | `/api/v1/savings-goals/:id` | Зорилго шинэчлэх |
| DELETE | `/api/v1/savings-goals/:id` | Зорилго устгах |
| GET | `/api/v1/accounts` | Дансны жагсаалт |
| POST | `/api/v1/accounts` | Данс үүсгэх |
| PATCH | `/api/v1/accounts/:id` | Данс засах |
| DELETE | `/api/v1/accounts/:id` | Данс устгах |
| GET | `/api/v1/recurring-transactions` | Давтагдах гүйлгээний жагсаалт |
| POST | `/api/v1/recurring-transactions` | Давтагдах гүйлгээ үүсгэх |
| PATCH | `/api/v1/recurring-transactions/:id` | Засах |
| DELETE | `/api/v1/recurring-transactions/:id` | Устгах |

#### Special

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/v1/transactions/import-preview` | CSV/Excel/PDF preview + auto-categorize |
| POST | `/api/v1/transactions/import-confirm` | Preview-г баталгаажуулж хадгалах |
| GET | `/api/v1/export/csv` | CSV экспорт |
| GET | `/api/v1/insights/monthly?month=YYYY-MM` | Сарын орлого/зарлага/төсвийн дүн шинжилгээ |
| POST | `/api/v1/gemini/analyze` | AI financial coach |

---

### 7. Authentication Flow (JWT)

```
Registration / Login
  → bcrypt hash password (cost 12)
  → Generate access_token (JWT, 15min, sub=user_id, email=email)
  → Generate refresh_token (random 32 bytes, hex)
  → Store refresh_token hash in DB (sessions table)
  → Return { access_token, refresh_token, user }

Request with Bearer token
  → middleware/auth.go
     → Extract "Authorization: Bearer <token>"
     → Parse & validate JWT (signature, expiry)
     → Inject user_id into context
     → next handler

Token Refresh
  → Validate refresh_token exists in DB (not revoked)
  → Delete old refresh_token
  → Issue new access_token + new refresh_token
  → Store new refresh_token hash

Logout
  → Delete refresh_token from DB
```

**Sessions table:**
```sql
CREATE TABLE sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

### 8. Categorization Engine

`internal/service/categorization.go` — дараах дарааллаар ажиллана:

1. **Transfer check** → "Шилжүүлэг/Transfer"
2. **Rule-based matching** → merchant name → category (одоогийн ruleMap-ыг port хийх)
3. **History-based matching** → normalized description → user-ийн history-д байгаа эсэх
4. **AI fallback** → "needs_review" статустай, хэрэглэгч баталгаажуулах

```
normalizeMerchant(description string) string
  → Upper case, strip POS/GÜİLGEE/SHİLJÜÜLEG/CARD/IN/OUT/MNT
  → Match against known merchants (CU, GS25, UBCAB, UNITEL, etc.)
  → Return normalized name or stripped original

categorize(input, userTx, categories) → { categoryName, categoryId, source, confidence, status }
  → Rule-based → "rule", confidence 1.0
  → History-based → "history", confidence 0.85
  → Fallback → "ai", confidence 0.4, status "needs_review"
```

---

### 9. Import Pipeline

`internal/service/import.go`:

```
POST /api/v1/transactions/import-preview
  → Detect format (CSV | Excel | PDF)
  → Parse rows
     - CSV: Custom parser (port from server.ts:716-732)
     - Excel: excelize library
     - PDF: Gemini AI (similar prompt as current)
  → For each row:
     - Normalize date
     - normalizeMerchant()
     - categorize()
     - generateHash()
     - Check duplicate against existing hashes
  → Return previewItems[] with status: ready | needs_review | duplicate

POST /api/v1/transactions/import-confirm
  → Filter out duplicates (check hash again)
  → Batch INSERT valid items
  → Return { addedCount, skippedCount }
```

---

### 10. Recurring Transactions

`internal/cron/recurring.go` (robfig/cron):

```
Every hour (configurable):
  → Query: SELECT * FROM recurring_transactions 
     WHERE active = true AND next_date <= TODAY 
     AND (end_date IS NULL OR end_date >= TODAY)
  → For each:
     - BEGIN transaction
     - INSERT into transactions
     - calculateNextDate()
     - UPDATE next_date
     - If past end_date → UPDATE active = false
     - COMMIT
```

`calculateNextDate(currentDate, intervalValue, intervalType)` — яг одоогийн логикоор:
- daily → +intervalValue days
- weekly → +7 * intervalValue days
- biweekly → +14 * intervalValue days
- monthly → +intervalValue months (date math)
- quarterly → +3 * intervalValue months
- yearly → +intervalValue years

---

### 11. Configuration (12-factor)

```go
type Config struct {
    DatabaseURL       string `env:"DATABASE_URL"`           // postgres://user:pass@localhost:5432/tugrug
    JWTSecret         string `env:"JWT_SECRET"`             //至少 32 chars
    GeminiAPIKey      string `env:"GEMINI_API_KEY"`
    CORSOrigins       string `env:"CORS_ORIGINS"`           // comma-separated
    Port              int    `env:"PORT" envDefault:"8080"`
    AppURL            string `env:"APP_URL"`
    Environment       string `env:"ENV" envDefault:"development"`
    RecurringInterval int    `env:"RECURRING_INTERVAL_MIN" envDefault:"60"`
}
```

`.env.example`:
```
DATABASE_URL=postgres://postgres:password@localhost:5432/tugrug?sslmode=disable
JWT_SECRET=your-256-bit-secret-here-change-in-production
GEMINI_API_KEY=
CORS_ORIGINS=http://localhost:5173,http://localhost:3000
PORT=8080
ENV=development
```

---

### 12. Error Handling Strategy

```go
// Standard API error
type APIError struct {
    Code    string `json:"code"`
    Message string `json:"message"`
}

// Error codes
const (
    ErrValidation    = "VALIDATION_ERROR"
    ErrNotFound      = "NOT_FOUND"
    ErrUnauthorized  = "UNAUTHORIZED"
    ErrForbidden     = "FORBIDDEN"
    ErrConflict      = "CONFLICT"    // duplicate email, etc.
    ErrRateLimited   = "RATE_LIMITED"
    ErrInternal      = "INTERNAL_ERROR"
    ErrAIDown        = "AI_UNAVAILABLE"
)
```

Handler pattern:
```go
func (h *CategoryHandler) List(w http.ResponseWriter, r *http.Request) {
    userID := middleware.GetUserID(r.Context())
    categories, err := h.service.List(r.Context(), userID)
    if err != nil {
        respondError(w, err)  // writes appropriate status + JSON
        return
    }
    respondJSON(w, http.StatusOK, categories)
}
```

Service error propagation:
```go
func (s *CategoryService) List(ctx context.Context, userID string) ([]model.Category, error) {
    if userID == "" {
        return nil, apperror.New(ErrValidation, "user_id required")
    }
    return s.repo.List(ctx, userID)
}
```

---

### 13. Testing Strategy

| Layer | Approach | Tool |
|-------|----------|------|
| Repository | Testcontainers-go with real PostgreSQL | `testing` + `testify/assert` |
| Service | Mock repository interface | `testify/mock` |
| Handler | httptest.ResponseRecorder with mocked service | `net/http/httptest` |
| Integration | Full stack with test DB | `testcontainers-go` + `httptest` |

**Service interface pattern** (for testability):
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

---

### 14. Middleware Stack

```go
r := chi.NewRouter()

// Global middleware
r.Use(middleware.RequestID)
r.Use(middleware.Logger)       // slog structured JSON
r.Use(middleware.Recoverer)     // panic recovery
r.Use(middleware.CORS(config))  // CORS headers
r.Use(middleware.RequestSize(5 << 20)) // 5MB limit

// Auth routes (rate limited)
r.Route("/api/auth", func(r chi.Router) {
    r.With(middleware.RateLimit(10, 15*time.Minute)).Post("/register", h.Register)
    r.With(middleware.RateLimit(10, 15*time.Minute)).Post("/login", h.Login)
    r.Post("/refresh", h.Refresh)
    r.With(middleware.Auth).Post("/logout", h.Logout)
    r.Get("/me", h.Me)
    r.With(middleware.Auth).Delete("/profile", h.DeleteProfile)
})

// Protected API v1 routes
r.Route("/api/v1", func(r chi.Router) {
    r.Use(middleware.Auth)       // JWT required
    
    r.Route("/categories", func(r chi.Router) { ... })
    r.Route("/budgets", func(r chi.Router) { ... })
    r.Route("/transactions", func(r chi.Router) { ... })
    r.Route("/savings-goals", func(r chi.Router) { ... })
    r.Route("/accounts", func(r chi.Router) { ... })
    r.Route("/recurring-transactions", func(r chi.Router) { ... })
    r.Get("/insights/monthly", h.Insight.Monthly)
    r.Get("/export/csv", h.Export.CSV)
    r.Post("/gemini/analyze", h.Gemini.Analyze)
})
```

---

### 15. Deployment

#### Option A: Docker on VPS (recommended)

```yaml
# docker-compose.yml
version: "3.9"
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: tugrug
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
  
  api:
    build: .
    ports:
      - "8080:8080"
    environment:
      DATABASE_URL: postgres://postgres:${DB_PASSWORD}@postgres:5432/tugrug
      JWT_SECRET: ${JWT_SECRET}
      GEMINI_API_KEY: ${GEMINI_API_KEY}
      ENV: production
    depends_on:
      postgres:
        condition: service_healthy

volumes:
  pgdata:
```

```dockerfile
# Dockerfile (multi-stage)
FROM golang:1.23-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o server ./cmd/server

FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata
COPY --from=builder /app/server /server
COPY migrations/ /migrations/
EXPOSE 8080
CMD ["/server"]
```

#### Option B: Frontend (Vercel) + Backend (VPS)

- Frontend нь Vercel дээр deploy хийгдэнэ
- Backend нь Docker/VPS эсвэл Railway/Fly.io дээр
- Frontend-ийн `.env` дотор `VITE_API_URL=https://api.tugrug.mn` гэж тохируулна
- CORS-д Vercel domain-ыг зөвшөөрнө

---

### 16. Implementation Order

| Phase | Duration | Content |
|-------|----------|---------|
| 1. Foundation | 1-2 days | Go module, pgx connection, golang-migrate, config, project skeleton, Makefile |
| 2. Auth | 1-2 days | Users table, register/login/refresh/logout, JWT middleware, bcrypt |
| 3. Core CRUD | 2-3 days | Categories, Transactions, Accounts — handler + service + repo |
| 4. Insights | 0.5 day | Monthly aggregation query, category totals, budget comparison |
| 5. Recurring | 1-2 days | CRUD + cron job + due processing |
| 6. Import/Export | 2-3 days | CSV/Excel parser, PDF via Gemini, preview/confirm pipeline, CSV export |
| 7. Categorization | 1 day | Merchant normalization + rule/history/AI engine port |
| 8. Gemini | 0.5 day | AI coach endpoint, prompt templates |
| 9. Remaining CRUD | 1 day | Savings Goals, Budgets, Audit Logs |
| 10. Polish | 1-2 days | Rate limiting, structured logging, error codes, CORS, testing |
| 11. Dockerize | 1 day | Dockerfile, docker-compose, CI/CD config |

**Total: ~12-18 days**

---

### 17. Current → Go Migration Strategy

1. Эхлээд Go backend-ийг одоогийн frontend-тэй зэрэгцүүлэн ажиллуулна
2. Шинэ API endpoint-ууд `http://localhost:8080/api/v1/...` дээр ажиллана
3. Frontend-ийн `src/lib/api.ts` (эсвэл түүнтэй төстэй) файлд `VITE_API_URL`-ийг Go backend руу зааж өгнө
4. Аажмаар endpoint бүрийг шилжүүлж, туршина
5. Бүх endpoint шилжсэний дараа Express backend-ийг устгана

---

### 18. Monitoring & Observability

- `slog` JSON logger → stdout → container logs
- Health check endpoint: `GET /api/healthz` → DB ping
- Readiness check: `GET /api/readyz` → DB ping + migration check
- Optional: OpenTelemetry + Prometheus metrics (`/api/metrics`)
- Error tracking: Sentry (Go SDK)

---

### 19. Security

- Helmet middleware: `unrolled/secure` эсвэл chi-ийн built-in security middleware
- CORS: Зөвхөн зөвшөөрөгдсөн origin-ууд
- Rate limiting: Auth endpoint-ууд (10 req/15min), бусад (100 req/min)
- Input validation: Бүх handler-д validator struct tag
- SQL Injection: pgx prepared statement (автоматаар хамгаалдаг)
- Password: bcrypt cost 12, minimum 6 chars
- JWT: HS256, 15 min access, 7 day refresh, refresh token rotation

---

### 20. Files to Port from Current Codebase

| Current File | Lines | Target |
|-------------|-------|--------|
| `server.ts` | 1-43 | `internal/config/`, `internal/server/server.go` |
| `server.ts` | 44-51 | `internal/middleware/ratelimit.go` |
| `server.ts` | 56-63 | `internal/cron/recurring.go` |
| `server.ts` | 65-78 | `internal/ai/gemini.go` |
| `server.ts` | 80-113 | `internal/middleware/auth.go`, `internal/service/auth.go` |
| `server.ts` | 115-127 | `internal/model/` (Zod schemas → Go structs) |
| `server.ts` | 130-199 | `internal/handler/auth.go`, `internal/service/auth.go` |
| `server.ts` | 201-258 | `internal/handler/category.go`, `internal/service/category.go` |
| `server.ts` | 260-314 | `internal/handler/budget.go`, `internal/service/budget.go` |
| `server.ts` | 316-362 | `internal/handler/savings_goal.go` |
| `server.ts` | 364-407 | `internal/handler/account.go` |
| `server.ts` | 409-463 | `internal/handler/recurring.go` |
| `server.ts` | 465-500 | `internal/handler/insight.go`, `internal/service/insight.go` |
| `server.ts` | 502-597 | `internal/handler/transaction.go` |
| `server.ts` | 599-636 | `internal/service/categorization.go` (normalizeMerchant) |
| `server.ts` | 638-708 | `internal/service/categorization.go` (auto-categorize) |
| `server.ts` | 710-917 | `internal/service/import.go` |
| `server.ts` | 919-931 | `internal/service/export.go` |
| `server.ts` | 933-969 | `internal/handler/gemini.go`, `internal/service/gemini.go` |
| `server.ts` | 971-990 | Part of `internal/server/server.go` |
| `src/lib/db.ts` | 1-203 | `migrations/` SQL files |
| `src/lib/db.ts` | 209-236 | `internal/repository/user.go` |
| `src/lib/db.ts` | 238-300 | `internal/repository/category.go` |
| `src/lib/db.ts` | 302-347 | `internal/repository/budget.go` |
| `src/lib/db.ts` | 349-416 | `internal/repository/transaction.go` |
| `src/lib/db.ts` | 418-454 | `internal/repository/savings_goal.go` |
| `src/lib/db.ts` | 456-492 | `internal/repository/account.go` |
| `src/lib/db.ts` | 494-593 | `internal/repository/recurring.go` |
| `src/lib/db.ts` | 595-609 | `internal/repository/audit_log.go` |
