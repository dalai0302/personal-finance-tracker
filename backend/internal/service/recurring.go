package service

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/repository"
)

type RecurringService struct {
	repo *repository.Repository
}

func NewRecurringService(repo *repository.Repository) *RecurringService {
	return &RecurringService{repo: repo}
}

func (s *RecurringService) List(ctx context.Context, userID string) ([]model.RecurringTransaction, error) {
	rts, err := s.repo.Recurring.List(ctx, userID)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Давтагдах гүйлгээ авахад алдаа гарлаа.", err)
	}
	return rts, nil
}

func (s *RecurringService) Create(ctx context.Context, userID string, req model.CreateRecurringTransactionRequest) (*model.RecurringTransaction, error) {
	nextDate, err := time.Parse("2006-01-02", req.NextDate)
	if err != nil {
		return nil, model.NewAppError(model.ErrValidation, "Буруу огноо формат.")
	}

	var endDate *time.Time
	if req.EndDate != "" {
		t, err := time.Parse("2006-01-02", req.EndDate)
		if err == nil {
			endDate = &t
		}
	}

	rt := &model.RecurringTransaction{
		ID:            uuid.New().String(),
		UserID:        userID,
		Description:   req.Description,
		Amount:        req.Amount,
		Direction:     ifEmpty(req.Direction, "expense"),
		Category:      req.Category,
		Account:       req.Account,
		IntervalValue: ifZero(req.IntervalValue, 1),
		IntervalType:  req.IntervalType,
		NextDate:      nextDate,
		EndDate:       endDate,
		Active:        true,
		CreatedAt:     time.Now().UTC(),
	}

	if err := s.repo.Recurring.Create(ctx, rt); err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Давтагдах гүйлгээ үүсгэхэд алдаа гарлаа.", err)
	}
	return rt, nil
}

func (s *RecurringService) Update(ctx context.Context, id, userID string, req model.UpdateRecurringTransactionRequest) (*model.RecurringTransaction, error) {
	updates := make(map[string]any)
	if req.Description != nil {
		updates["description"] = *req.Description
	}
	if req.Amount != nil {
		updates["amount"] = *req.Amount
	}
	if req.Direction != nil {
		updates["direction"] = *req.Direction
	}
	if req.Category != nil {
		updates["category"] = *req.Category
	}
	if req.Account != nil {
		updates["account"] = *req.Account
	}
	if req.IntervalValue != nil {
		updates["interval_value"] = *req.IntervalValue
	}
	if req.IntervalType != nil {
		updates["interval_type"] = *req.IntervalType
	}
	if req.NextDate != nil {
		t, err := time.Parse("2006-01-02", *req.NextDate)
		if err == nil {
			updates["next_date"] = t
		}
	}
	if req.EndDate != nil {
		if *req.EndDate == "" {
			updates["end_date"] = nil
		} else {
			t, err := time.Parse("2006-01-02", *req.EndDate)
			if err == nil {
				updates["end_date"] = t
			}
		}
	}
	if req.Active != nil {
		updates["active"] = *req.Active
	}

	updated, err := s.repo.Recurring.Update(ctx, id, userID, updates)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Давтагдах гүйлгээ шинэчлэхэд алдаа гарлаа.", err)
	}
	if updated == nil || updated.ID == "" {
		return nil, model.NewAppError(model.ErrNotFound, "Давтагдах гүйлгээ олдсонгүй.")
	}
	return updated, nil
}

func (s *RecurringService) Delete(ctx context.Context, id, userID string) error {
	deleted, err := s.repo.Recurring.Delete(ctx, id, userID)
	if err != nil {
		return model.NewAppErrorWrapped(model.ErrInternal, "Давтагдах гүйлгээ устгахад алдаа гарлаа.", err)
	}
	if !deleted {
		return model.NewAppError(model.ErrNotFound, "Давтагдах гүйлгээ олдсонгүй.")
	}
	return nil
}

// ProcessDue handles recurring transactions that are due.
func (s *RecurringService) ProcessDue(ctx context.Context) (int, error) {
	due, err := s.repo.Recurring.GetDue(ctx)
	if err != nil {
		return 0, err
	}

	count := 0
	for _, rt := range due {
		if rt.EndDate != nil && !rt.NextDate.Before(*rt.EndDate) {
			if err := s.repo.Recurring.Deactivate(ctx, rt.ID); err != nil {
				return count, err
			}
			count++
			continue
		}

		tx := &model.Transaction{
			ID:             uuid.New().String(),
			UserID:         rt.UserID,
			Description:    rt.Description,
			NormalizedDesc: stringsToUpper(rt.Description),
			Amount:         rt.Amount,
			Direction:      rt.Direction,
			Category:       rt.Category,
			OccurredAt:     rt.NextDate,
			Account:        ifEmpty(rt.Account, "Автомат"),
			Note:           nil,
			ExternalHash:   "recurring_" + rt.ID + "_" + rt.NextDate.Format("2006-01-02"),
			CreatedAt:      time.Now().UTC(),
		}

		if err := s.repo.Transaction.Create(ctx, tx); err != nil {
			return count, err
		}

		nextDate := calculateNextDate(rt.NextDate, rt.IntervalValue, rt.IntervalType)
		if err := s.repo.Recurring.AdvanceDate(ctx, rt.ID, nextDate); err != nil {
			return count, err
		}

		count++
	}

	return count, nil
}

func calculateNextDate(current time.Time, intervalValue int, intervalType string) time.Time {
	switch intervalType {
	case "daily":
		return current.AddDate(0, 0, intervalValue)
	case "weekly":
		return current.AddDate(0, 0, 7*intervalValue)
	case "biweekly":
		return current.AddDate(0, 0, 14*intervalValue)
	case "monthly":
		return current.AddDate(0, intervalValue, 0)
	case "quarterly":
		return current.AddDate(0, 3*intervalValue, 0)
	case "yearly":
		return current.AddDate(intervalValue, 0, 0)
	default:
		return current.AddDate(0, intervalValue, 0)
	}
}

func ifZero(val, def int) int {
	if val == 0 {
		return def
	}
	return val
}

func stringsToUpper(s string) string {
	return strings.ToUpper(s)
}
