package service

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/repository"
)

type TransactionService struct {
	repo *repository.Repository
	cat  *CategorizationService
}

func NewTransactionService(repo *repository.Repository, cat *CategorizationService) *TransactionService {
	return &TransactionService{repo: repo, cat: cat}
}

func (s *TransactionService) List(ctx context.Context, userID string, params model.TransactionListParams) (*model.TransactionListResult, error) {
	result, err := s.repo.Transaction.List(ctx, userID, params)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Гүйлгээ авахад алдаа гарлаа.", err)
	}
	return result, nil
}

func (s *TransactionService) Create(ctx context.Context, userID string, req model.CreateTransactionRequest) (*model.Transaction, error) {
	normDesc := NormalizeMerchant(req.Description)

	hashInput := fmt.Sprintf("%s|%s|%s|%d|%s|%s",
		userID, "manual_"+uuid.New().String()[:8], req.OccurredAt, req.Amount, req.Direction, strings.ToUpper(normDesc))
	hash := sha256Hex(hashInput)

	category := req.Category
	if req.Direction == "transfer" {
		category = "Шилжүүлэг/Transfer"
	}
	if category == "" {
		category = "Бусад"
	}

	occurredAt, _ := time.Parse("2006-01-02", req.OccurredAt)

	tx := &model.Transaction{
		ID:             uuid.New().String(),
		UserID:         userID,
		Description:    strings.TrimSpace(req.Description),
		NormalizedDesc: normDesc,
		Amount:         req.Amount,
		Direction:      req.Direction,
		Category:       category,
		OccurredAt:     occurredAt,
		Account:        ifEmpty(req.Account, "Карт / Бэлэн"),
		Note:           strPtr(strings.TrimSpace(req.Note)),
		ExternalHash:   hash,
		CreatedAt:      time.Now().UTC(),
	}

	if err := s.repo.Transaction.Create(ctx, tx); err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Гүйлгээ үүсгэхэд алдаа гарлаа.", err)
	}
	return tx, nil
}

func (s *TransactionService) Update(ctx context.Context, id, userID string, req model.UpdateTransactionRequest) (*model.Transaction, error) {
	_, err := s.repo.Transaction.GetByID(ctx, id, userID)
	if err != nil {
		return nil, model.NewAppError(model.ErrNotFound, "Гүйлгээ олдсонгүй.")
	}

	updates := make(map[string]any)

	if req.Description != nil {
		desc := strings.TrimSpace(*req.Description)
		updates["description"] = desc
		updates["normalized_description"] = NormalizeMerchant(desc)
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
	if req.OccurredAt != nil {
		occurredAt, _ := time.Parse("2006-01-02", *req.OccurredAt)
		updates["occurred_at"] = occurredAt
	}
	if req.Account != nil {
		updates["account"] = strings.TrimSpace(*req.Account)
	}
	if req.Note != nil {
		updates["note"] = strings.TrimSpace(*req.Note)
	}

	if err := s.repo.Transaction.Update(ctx, id, userID, updates); err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Гүйлгээ засахад алдаа гарлаа.", err)
	}

	return s.repo.Transaction.GetByID(ctx, id, userID)
}

func (s *TransactionService) Delete(ctx context.Context, id, userID string) error {
	deleted, err := s.repo.Transaction.Delete(ctx, id, userID)
	if err != nil {
		return model.NewAppErrorWrapped(model.ErrInternal, "Гүйлгээ устгахад алдаа гарлаа.", err)
	}
	if !deleted {
		return model.NewAppError(model.ErrNotFound, "Гүйлгээ олдсонгүй.")
	}
	return nil
}

func NormalizeMerchant(desc string) string {
	normUpper := strings.ToUpper(strings.TrimSpace(desc))

	rules := [][][]string{
		{{"CU MONGOLIA", "CU "}, {"CU"}},
		{{"GS25", "GS 25"}, {"GS25"}},
		{{"UBCAB", "UB CAB"}, {"UBCAB"}},
		{{"UNITEL", "ЮНИТЕЛ"}, {"UNITEL"}},
		{{"MOBICOM", "МОБИКОМ"}, {"MOBICOM"}},
		{{"SKYTEL", "SKITEL", "СКАЙТЕЛ"}, {"SKYTEL"}},
		{{"EMART", "ИМАРТ"}, {"EMART"}},
		{{"NOMIN", "НОМИН"}, {"NOMIN"}},
		{{"ORGIL", "ОРГИЛ"}, {"ORGIL"}},
		{{"KFC"}, {"KFC"}},
		{{"BURGER KING", "BURGERKING"}, {"BURGER KING"}},
		{{"QPAY", "КЬЮПЕЙ"}, {"QPAY"}},
		{{"EBARIMT", "ЭБАРИМТ"}, {"EBARIMT"}},
	}

	for _, rule := range rules {
		for _, pattern := range rule[0] {
			if strings.Contains(normUpper, pattern) {
				return rule[1][0]
			}
		}
	}

	result := desc
	removePatterns := []string{"POS PURCHASE", "ГҮЙЛГЭЭ", "ШИЛЖҮҮЛЭГ", "CARD", "IN", "OUT", "MNT"}
	for _, p := range removePatterns {
		result = strings.ReplaceAll(result, p, "")
	}
	result = strings.NewReplacer("/", " ", "-", " ", ".", " ").Replace(result)
	result = strings.Join(strings.Fields(result), " ")
	if result == "" {
		return desc
	}
	return result
}

func sha256Hex(input string) string {
	h := sha256.Sum256([]byte(input))
	return hex.EncodeToString(h[:])
}

func ifEmpty(s, fallback string) string {
	if strings.TrimSpace(s) == "" {
		return fallback
	}
	return strings.TrimSpace(s)
}

func strPtr(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}
