package handler

import (
	"encoding/json"
	"net/http"

	"github.com/go-playground/validator/v10"
	"github.com/oceanmnn/personal-finance-tracker/internal/middleware"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/service"
)

type BudgetHandler struct {
	svc      *service.BudgetService
	validate *validator.Validate
}

func (h *BudgetHandler) List(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	month := r.URL.Query().Get("month")

	budgets, err := h.svc.List(r.Context(), userID, month)
	if err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, budgets)
}

func (h *BudgetHandler) Upsert(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	var req model.UpsertBudgetRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, "Буруу хүсэлт."))
		return
	}

	budget, err := h.svc.Upsert(r.Context(), userID, req)
	if err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, budget)
}
