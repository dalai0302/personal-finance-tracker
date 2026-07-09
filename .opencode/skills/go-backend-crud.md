# Go Backend CRUD Implementation Workflow

This skill defines the standard workflow for implementing a CRUD resource in the Go backend.

## Steps

### 1. Model (`internal/model/`)

Create a Go struct with json and db struct tags:

```go
package model

type Widget struct {
    ID        string    `json:"id" db:"id"`
    UserID    string    `json:"userId" db:"user_id"`
    Name      string    `json:"name" db:"name" validate:"required,max=50"`
    CreatedAt time.Time `json:"createdAt" db:"created_at"`
}
```

### 2. Repository (`internal/repository/`)

Create interface + implementation:

```go
package repository

type WidgetRepository interface {
    List(ctx context.Context, userID string) ([]model.Widget, error)
    GetByID(ctx context.Context, id, userID string) (*model.Widget, error)
    Create(ctx context.Context, w *model.Widget) error
    Update(ctx context.Context, id, userID string, updates map[string]any) error
    Delete(ctx context.Context, id, userID string) error
}
```

Implementation uses pgxpool, always scoped to user_id.

### 3. Service (`internal/service/`)

Business logic layer:

```go
package service

type WidgetService struct {
    repo repository.WidgetRepository
}

func (s *WidgetService) List(ctx context.Context, userID string) ([]model.Widget, error) {
    return s.repo.List(ctx, userID)
}

func (s *WidgetService) Create(ctx context.Context, userID string, req CreateWidgetRequest) (*model.Widget, error) {
    // Validation
    // Generate ID
    // Set timestamps
    // Call repo
}
```

### 4. Handler (`internal/handler/`)

HTTP layer:

```go
package handler

type WidgetHandler struct {
    service *service.WidgetService
}

func (h *WidgetHandler) List(w http.ResponseWriter, r *http.Request) {
    userID := middleware.GetUserID(r.Context())
    widgets, err := h.service.List(r.Context(), userID)
    if err != nil { respondError(w, err); return }
    respondJSON(w, http.StatusOK, widgets)
}
```

### 5. Router (`internal/server/router.go`)

Register routes:

```go
r.Route("/widgets", func(r chi.Router) {
    r.Get("/", h.Widget.List)
    r.Post("/", h.Widget.Create)
    r.Patch("/{id}", h.Widget.Update)
    r.Delete("/{id}", h.Widget.Delete)
})
```

## Validation Rules

- String fields: `validate:"required,max=255"`
- Numeric fields: `validate:"required,min=1"`
- Enum fields: `validate:"oneof=income expense transfer"`
- Date fields: `validate:"datetime=2006-01-02"`

## Common Patterns

### UUID Generation
Use `github.com/google/uuid`:
```go
id := uuid.New().String()
```

### Timestamps
```go
createdAt := time.Now().UTC()
```

### Error Handling
```go
// Service returns apperror
return nil, apperror.New(apperror.ErrNotFound, "widget not found")

// Handler checks apperror type
if apperror.Is(err, apperror.ErrNotFound) {
    respondError(w, err)
    return
}
```

### Audit Logging
For destructive operations (delete, update), call audit log:
```go
s.auditLog.Create(ctx, userID, "delete", "widget", id, nil)
```

## Files to Create/Modify per Resource

| File | Action |
|------|--------|
| `internal/model/widget.go` | Create |
| `internal/repository/widget.go` | Create (interface + impl) |
| `internal/service/widget.go` | Create |
| `internal/handler/widget.go` | Create |
| `internal/server/router.go` | Modify (add routes) |

## Testing

```go
// Repository test with testcontainers
func TestWidgetRepository_Create(t *testing.T) {
    // Setup test DB
    // Create repo
    // Call method
    // Assert result
}

// Service test with mock
func TestWidgetService_Create(t *testing.T) {
    mockRepo := new(mock.WidgetRepository)
    svc := service.NewWidgetService(mockRepo)
    // ...
}

// Handler test with httptest
func TestWidgetHandler_List(t *testing.T) {
    // Setup
    // Send request
    // Assert response
}
```
