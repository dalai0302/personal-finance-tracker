package service

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/repository"
)

type SavingsGoalService struct {
	repo *repository.Repository
}

func (s *SavingsGoalService) List(ctx context.Context, userID string) ([]model.SavingsGoal, error) {
	goals, err := s.repo.SavingsGoal.List(ctx, userID)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Хуримтлалын зорилго авахад алдаа гарлаа.", err)
	}
	return goals, nil
}

func (s *SavingsGoalService) Create(ctx context.Context, userID string, req model.CreateSavingsGoalRequest) (*model.SavingsGoal, error) {
	var deadline *time.Time
	if req.Deadline != "" {
		t, err := time.Parse("2006-01-02", req.Deadline)
		if err == nil {
			deadline = &t
		}
	}

	goal := &model.SavingsGoal{
		ID:            uuid.New().String(),
		UserID:        userID,
		Title:         req.Title,
		TargetAmount:  req.TargetAmount,
		CurrentAmount: req.CurrentAmount,
		Deadline:      deadline,
		CreatedAt:     time.Now().UTC(),
	}

	if err := s.repo.SavingsGoal.Create(ctx, goal); err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Зорилго үүсгэхэд алдаа гарлаа.", err)
	}
	return goal, nil
}

func (s *SavingsGoalService) Update(ctx context.Context, id, userID string, req model.UpdateSavingsGoalRequest) (*model.SavingsGoal, error) {
	updates := make(map[string]any)
	if req.Title != nil {
		updates["title"] = *req.Title
	}
	if req.TargetAmount != nil {
		updates["target_amount"] = *req.TargetAmount
	}
	if req.CurrentAmount != nil {
		updates["current_amount"] = *req.CurrentAmount
	}
	if req.Deadline != nil {
		if *req.Deadline == "" {
			updates["deadline"] = nil
		} else {
			t, err := time.Parse("2006-01-02", *req.Deadline)
			if err == nil {
				updates["deadline"] = t
			}
		}
	}

	updated, err := s.repo.SavingsGoal.Update(ctx, id, userID, updates)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Зорилго шинэчлэхэд алдаа гарлаа.", err)
	}
	if updated == nil {
		return nil, model.NewAppError(model.ErrNotFound, "Хуримтлалын зорилго олдсонгүй.")
	}
	return updated, nil
}

func (s *SavingsGoalService) Delete(ctx context.Context, id, userID string) error {
	deleted, err := s.repo.SavingsGoal.Delete(ctx, id, userID)
	if err != nil {
		return model.NewAppErrorWrapped(model.ErrInternal, "Зорилго устгахад алдаа гарлаа.", err)
	}
	if !deleted {
		return model.NewAppError(model.ErrNotFound, "Хуримтлалын зорилго олдсонгүй.")
	}
	return nil
}
