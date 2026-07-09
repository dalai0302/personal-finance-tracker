package handler

import (
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/go-playground/validator/v10"
	"github.com/oceanmnn/personal-finance-tracker/internal/middleware"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/service"
)

type TransactionHandler struct {
	svc      *service.TransactionService
	importSvc *service.ImportService
	validate *validator.Validate
}

func (h *TransactionHandler) List(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	params := model.TransactionListParams{
		From:  r.URL.Query().Get("from"),
		To:    r.URL.Query().Get("to"),
		Page:  parseInt(r.URL.Query().Get("page"), 1),
		Limit: parseInt(r.URL.Query().Get("limit"), 50),
	}

	result, err := h.svc.List(r.Context(), userID, params)
	if err != nil {
		respondError(w, err)
		return
	}
	respondWithMeta(w, http.StatusOK, result.Transactions, &model.APIMeta{
		Page:       result.Pagination.Page,
		Limit:      result.Pagination.Limit,
		Total:      result.Pagination.Total,
		TotalPages: result.Pagination.TotalPages,
	})
}

func (h *TransactionHandler) Create(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	var req model.CreateTransactionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, "Буруу хүсэлт."))
		return
	}
	if err := h.validate.Struct(req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, err.Error()))
		return
	}
	if (req.Direction == "income" || req.Direction == "expense") && req.Category == "" {
		respondError(w, model.NewAppError(model.ErrValidation, "Уг чиглэлд ангилал заавал шаардлагатай."))
		return
	}

	tx, err := h.svc.Create(r.Context(), userID, req)
	if err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, tx)
}

func (h *TransactionHandler) Update(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	id := chi.URLParam(r, "id")

	var req model.UpdateTransactionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, "Буруу хүсэлт."))
		return
	}

	tx, err := h.svc.Update(r.Context(), id, userID, req)
	if err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, tx)
}

func (h *TransactionHandler) Delete(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	id := chi.URLParam(r, "id")

	if err := h.svc.Delete(r.Context(), id, userID); err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, map[string]bool{"success": true})
}

func (h *TransactionHandler) ImportPreview(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	var req model.ImportPreviewRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, "Буруу хүсэлт."))
		return
	}

	// If PDF, delegate to Gemini
	if req.FileType == "application/pdf" || (req.FileName != "" && isPDF(req.FileName)) {
		if req.FileData == "" {
			respondError(w, model.NewAppError(model.ErrValidation, "PDF файлын өгөгдөл шаардлагатай."))
			return
		}
		// PDF parsing is handled in the import service with Gemini fallback
	}

	result, err := h.importSvc.ImportPreview(r.Context(), userID, req)
	if err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, result)
}

func (h *TransactionHandler) ImportConfirm(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	var req model.ImportConfirmRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, model.NewAppError(model.ErrValidation, "Буруу хүсэлт."))
		return
	}

	result, err := h.importSvc.Confirm(r.Context(), userID, req)
	if err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, result)
}

func parseInt(s string, def int) int {
	if s == "" {
		return def
	}
	n, err := strconv.Atoi(s)
	if err != nil {
		return def
	}
	return n
}

func isPDF(filename string) bool {
	return len(filename) >= 4 && filename[len(filename)-4:] == ".pdf"
}
