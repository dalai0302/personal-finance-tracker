package handler

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/go-playground/validator/v10"
	"github.com/oceanmnn/personal-finance-tracker/internal/middleware"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/service"
)

type CategoryHandler struct {
	svc      *service.CategoryService
	validate *validator.Validate
}

func (h *CategoryHandler) List(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	cats, err := h.svc.List(r.Context(), userID)
	if err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, cats)
}

func (h *CategoryHandler) Create(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	var req model.CreateCategoryRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, "Буруу хүсэлт."))
		return
	}
	if err := h.validate.Struct(req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, err.Error()))
		return
	}

	cat, err := h.svc.Create(r.Context(), userID, req)
	if err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, cat)
}

func (h *CategoryHandler) Update(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	id := chi.URLParam(r, "id")

	var req model.UpdateCategoryRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, "Буруу хүсэлт."))
		return
	}
	if err := h.validate.Struct(req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, err.Error()))
		return
	}

	if err := h.svc.Update(r.Context(), id, userID, req.Name); err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, map[string]any{"id": id, "name": req.Name})
}

func (h *CategoryHandler) Delete(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	id := chi.URLParam(r, "id")

	if err := h.svc.Delete(r.Context(), id, userID); err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, map[string]bool{"success": true})
}
