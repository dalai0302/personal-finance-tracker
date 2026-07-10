package handler

import (
	"encoding/json"
	"net/http"

	"github.com/go-playground/validator/v10"
	"github.com/oceanmnn/personal-finance-tracker/internal/middleware"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/service"
)

type AuthHandler struct {
	svc      *service.AuthService
	validate *validator.Validate
}

func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var req model.RegisterRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, "Буруу хүсэлт."))
		return
	}
	if err := h.validate.Struct(req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, err.Error()))
		return
	}

	resp, err := h.svc.Register(r.Context(), req)
	if err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, resp)
}

func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req model.LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, "Буруу хүсэлт."))
		return
	}
	if err := h.validate.Struct(req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, err.Error()))
		return
	}

	resp, err := h.svc.Login(r.Context(), req)
	if err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, resp)
}

func (h *AuthHandler) Refresh(w http.ResponseWriter, r *http.Request) {
	var req model.RefreshRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, "Буруу хүсэлт."))
		return
	}

	resp, err := h.svc.Refresh(r.Context(), req.RefreshToken)
	if err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, resp)
}

func (h *AuthHandler) Logout(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	if err := h.svc.Logout(r.Context(), userID); err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, map[string]bool{"success": true})
}

func (h *AuthHandler) Me(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	if userID == "" {
		respondJSON(w, http.StatusOK, map[string]any{"user": nil})
		return
	}

	user, err := h.svc.Me(r.Context(), userID)
	if err != nil {
		respondJSON(w, http.StatusOK, map[string]any{"user": nil})
		return
	}
	respondJSON(w, http.StatusOK, map[string]any{"user": user})
}

func (h *AuthHandler) DeleteProfile(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	if err := h.svc.DeleteProfile(r.Context(), userID); err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"message": "Бүх өгөгдлийг амжилттай устгалаа.",
	})
}
