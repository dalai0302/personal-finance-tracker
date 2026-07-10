package handler

import (
	"encoding/json"
	"net/http"

	"github.com/go-playground/validator/v10"
	"github.com/oceanmnn/personal-finance-tracker/internal/config"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/service"
)

type Handler struct {
	Auth        *AuthHandler
	Category    *CategoryHandler
	Budget      *BudgetHandler
	Transaction *TransactionHandler
	SavingsGoal *SavingsGoalHandler
	Account     *AccountHandler
	Recurring   *RecurringHandler
	Insight     *InsightHandler
	Export      *ExportHandler
	Gemini      *GeminiHandler
	validate    *validator.Validate
}

func New(svc *service.Service, cfg *config.Config) *Handler {
	v := validator.New()
	registerCustomValidations(v)

	return &Handler{
		Auth:        &AuthHandler{svc: svc.Auth, validate: v},
		Category:    &CategoryHandler{svc: svc.Category, validate: v},
		Budget:      &BudgetHandler{svc: svc.Budget, validate: v},
		Transaction: &TransactionHandler{svc: svc.Transaction, importSvc: svc.Import, validate: v},
		SavingsGoal: &SavingsGoalHandler{svc: svc.SavingsGoal, validate: v},
		Account:     &AccountHandler{svc: svc.Account, validate: v},
		Recurring:   &RecurringHandler{svc: svc.Recurring, validate: v},
		Insight:     &InsightHandler{svc: svc.Insight},
		Export:      &ExportHandler{svc: svc.Export},
		Gemini:      &GeminiHandler{svc: svc.Gemini},
		validate:    v,
	}
}

func respondJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(model.APIResponse{Data: data})
}

func respondWithMeta(w http.ResponseWriter, status int, data interface{}, meta *model.APIMeta) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(model.APIResponse{Data: data, Meta: meta})
}

func respondError(w http.ResponseWriter, err error) {
	w.Header().Set("Content-Type", "application/json")

	var status int
	code := model.ErrInternal
	message := "Серверийн алдаа гарлаа."

	if appErr, ok := err.(*model.AppError); ok {
		code = appErr.Code
		message = appErr.Message
		switch appErr.Code {
		case model.ErrValidation:
			status = http.StatusBadRequest
		case model.ErrNotFound:
			status = http.StatusNotFound
		case model.ErrUnauthorized:
			status = http.StatusUnauthorized
		case model.ErrForbidden:
			status = http.StatusForbidden
		case model.ErrConflict:
			status = http.StatusConflict
		case model.ErrRateLimited:
			status = http.StatusTooManyRequests
		case model.ErrAIDown:
			status = http.StatusServiceUnavailable
		default:
			status = http.StatusInternalServerError
		}
	} else {
		status = http.StatusInternalServerError
	}

	w.WriteHeader(status)
	json.NewEncoder(w).Encode(model.APIResponse{
		Error: &model.APIError{Code: code, Message: message},
	})
}

func registerCustomValidations(v *validator.Validate) {
	v.RegisterValidation("direction", func(fl validator.FieldLevel) bool {
		val := fl.Field().String()
		return val == "income" || val == "expense" || val == "transfer"
	})
}
