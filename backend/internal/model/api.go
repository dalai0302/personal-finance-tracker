package model

// APIResponse is the standard envelope for all JSON API responses.
type APIResponse struct {
	Data  interface{} `json:"data,omitempty"`
	Error *APIError   `json:"error,omitempty"`
	Meta  *APIMeta    `json:"meta,omitempty"`
}

type APIError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

type APIMeta struct {
	Page       int `json:"page,omitempty"`
	Limit      int `json:"limit,omitempty"`
	Total      int `json:"total,omitempty"`
	TotalPages int `json:"totalPages,omitempty"`
}

// PaginationParams for list endpoints.
type PaginationParams struct {
	Page  int `json:"page"`
	Limit int `json:"limit"`
}

const (
	ErrValidation    = "VALIDATION_ERROR"
	ErrNotFound      = "NOT_FOUND"
	ErrUnauthorized  = "UNAUTHORIZED"
	ErrForbidden     = "FORBIDDEN"
	ErrConflict      = "CONFLICT"
	ErrRateLimited   = "RATE_LIMITED"
	ErrInternal      = "INTERNAL_ERROR"
	ErrAIDown        = "AI_UNAVAILABLE"
)

type AppError struct {
	Code    string
	Message string
	Err     error
}

func (e *AppError) Error() string {
	if e.Err != nil {
		return e.Message + ": " + e.Err.Error()
	}
	return e.Message
}

func (e *AppError) Unwrap() error {
	return e.Err
}

func NewAppError(code, msg string) *AppError {
	return &AppError{Code: code, Message: msg}
}

func NewAppErrorWrapped(code, msg string, err error) *AppError {
	return &AppError{Code: code, Message: msg, Err: err}
}
