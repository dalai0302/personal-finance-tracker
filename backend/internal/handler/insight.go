package handler

import (
	"net/http"

	"github.com/oceanmnn/personal-finance-tracker/internal/middleware"
	"github.com/oceanmnn/personal-finance-tracker/internal/service"
)

type InsightHandler struct {
	svc *service.InsightService
}

func (h *InsightHandler) Monthly(w http.ResponseWriter, r *http.Request) {
	userID := middleware.GetUserID(r.Context())
	month := r.URL.Query().Get("month")

	insight, err := h.svc.Monthly(r.Context(), userID, month)
	if err != nil {
		respondError(w, err)
		return
	}
	respondJSON(w, http.StatusOK, insight)
}
