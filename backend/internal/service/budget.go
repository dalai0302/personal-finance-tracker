package service

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/repository"
)

type BudgetService struct {
	repo *repository.Repository
}

func (s *BudgetService) List(ctx context.Context, userID, month string) ([]model.Budget, error) {
	currentMonth := month
	if currentMonth == "" {
		currentMonth = time.Now().UTC().Format("2006-01")
	}

	budgets, err := s.repo.Budget.List(ctx, userID, currentMonth)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Төсөв авахад алдаа гарлаа.", err)
	}

	cats, err := s.repo.Category.List(ctx, userID)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Ангилал авахад алдаа гарлаа.", err)
	}

	budgetMap := make(map[string]model.Budget)
	for _, b := range budgets {
		budgetMap[b.Category] = b
	}

	var complete []model.Budget
	for _, cat := range cats {
		if cat.Type != "expense" {
			continue
		}
		if b, ok := budgetMap[cat.Name]; ok {
			complete = append(complete, b)
		} else {
			now := time.Now().UTC()
			complete = append(complete, model.Budget{
				ID:          "budget_auto_" + cat.ID,
				UserID:      userID,
				Category:    cat.Name,
				CategoryID:  &cat.ID,
				Month:       currentMonth,
				LimitAmount: 300000,
				CreatedAt:   &now,
			})
		}
	}

	return complete, nil
}

func (s *BudgetService) Upsert(ctx context.Context, userID string, req model.UpsertBudgetRequest) (*model.Budget, error) {
	targetMonth := req.Month
	if targetMonth == "" {
		targetMonth = time.Now().UTC().Format("2006-01")
	}
	cleanLimit := req.LimitAmount
	if cleanLimit < 0 {
		cleanLimit = 0
	}

	cats, err := s.repo.Category.List(ctx, userID)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Алдаа гарлаа.", err)
	}

	targetCategoryName := req.Category
	targetCategoryID := req.CategoryID

	if targetCategoryID != "" {
		for _, c := range cats {
			if c.ID == targetCategoryID {
				targetCategoryName = c.Name
				break
			}
		}
	} else if targetCategoryName != "" {
		for _, c := range cats {
			if c.Name == targetCategoryName {
				targetCategoryID = c.ID
				break
			}
		}
	}

	if targetCategoryName == "" {
		return nil, model.NewAppError(model.ErrValidation, "Буруу ангилал байна.")
	}

	budget := &model.Budget{
		ID:          uuid.New().String(),
		UserID:      userID,
		Category:    targetCategoryName,
		CategoryID:  &targetCategoryID,
		Month:       targetMonth,
		LimitAmount: cleanLimit,
	}

	return s.repo.Budget.Upsert(ctx, budget)
}
