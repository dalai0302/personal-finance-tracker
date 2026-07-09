package service

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/repository"
)

type AccountService struct {
	repo *repository.Repository
}

func (s *AccountService) List(ctx context.Context, userID string) ([]model.Account, error) {
	accounts, err := s.repo.Account.List(ctx, userID)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Данс авахад алдаа гарлаа.", err)
	}
	return accounts, nil
}

func (s *AccountService) Create(ctx context.Context, userID string, req model.CreateAccountRequest) (*model.Account, error) {
	account := &model.Account{
		ID:        uuid.New().String(),
		UserID:    userID,
		Name:      req.Name,
		Type:      ifEmpty(req.Type, "checking"),
		Balance:   req.Balance,
		Currency:  ifEmpty(req.Currency, "MNT"),
		CreatedAt: time.Now().UTC(),
	}

	if err := s.repo.Account.Create(ctx, account); err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Данс үүсгэхэд алдаа гарлаа.", err)
	}
	return account, nil
}

func (s *AccountService) Update(ctx context.Context, id, userID string, req model.UpdateAccountRequest) (*model.Account, error) {
	updates := make(map[string]any)
	if req.Name != nil {
		updates["name"] = *req.Name
	}
	if req.Type != nil {
		updates["type"] = *req.Type
	}
	if req.Balance != nil {
		updates["balance"] = *req.Balance
	}
	if req.Currency != nil {
		updates["currency"] = *req.Currency
	}

	updated, err := s.repo.Account.Update(ctx, id, userID, updates)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Данс шинэчлэхэд алдаа гарлаа.", err)
	}
	if updated == nil {
		return nil, model.NewAppError(model.ErrNotFound, "Данс олдсонгүй.")
	}
	return updated, nil
}

func (s *AccountService) Delete(ctx context.Context, id, userID string) error {
	deleted, err := s.repo.Account.Delete(ctx, id, userID)
	if err != nil {
		return model.NewAppErrorWrapped(model.ErrInternal, "Данс устгахад алдаа гарлаа.", err)
	}
	if !deleted {
		return model.NewAppError(model.ErrNotFound, "Данс олдсонгүй.")
	}
	return nil
}
