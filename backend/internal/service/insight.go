package service

import (
	"context"
	"time"

	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/repository"
)

type InsightService struct {
	repo *repository.Repository
}

func (s *InsightService) Monthly(ctx context.Context, userID, month string) (*model.MonthlyInsight, error) {
	currentMonth := month
	if currentMonth == "" {
		currentMonth = time.Now().UTC().Format("2006-01")
	}

	from := currentMonth + "-01"
	to := currentMonth + "-31"

	result, err := s.repo.Transaction.List(ctx, userID, model.TransactionListParams{
		From:  from,
		To:    to,
		Limit: 10000,
	})
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Гүйлгээ авахад алдаа гарлаа.", err)
	}

	totalIncome := 0
	totalExpense := 0
	categoryTotals := make(map[string]int)

	for _, tx := range result.Transactions {
		if tx.Direction == "income" {
			totalIncome += tx.Amount
		} else if tx.Direction == "expense" {
			totalExpense += tx.Amount
			cat := tx.Category
			if cat == "" {
				cat = "Бусад"
			}
			categoryTotals[cat] += tx.Amount
		}
	}

	budgets, err := s.repo.Budget.List(ctx, userID, currentMonth)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Төсөв авахад алдаа гарлаа.", err)
	}

	budgetUsed := make(map[string]model.BudgetUsage)
	for _, b := range budgets {
		spent := 0
		for _, tx := range result.Transactions {
			if tx.Direction == "expense" && tx.Category == b.Category {
				spent += tx.Amount
			}
		}
		percent := 0
		if b.LimitAmount > 0 {
			percent = (spent * 100) / b.LimitAmount
		}
		budgetUsed[b.Category] = model.BudgetUsage{
			Limit:   b.LimitAmount,
			Spent:   spent,
			Percent: percent,
		}
	}

	return &model.MonthlyInsight{
		Month:          currentMonth,
		TotalIncome:    totalIncome,
		TotalExpense:   totalExpense,
		NetBalance:     totalIncome - totalExpense,
		CategoryTotals: categoryTotals,
		BudgetUsed:     budgetUsed,
	}, nil
}
