package repository

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
)

type BudgetRepository interface {
	List(ctx context.Context, userID, month string) ([]model.Budget, error)
	Upsert(ctx context.Context, budget *model.Budget) (*model.Budget, error)
	DeleteByCategory(ctx context.Context, userID, category string) error
}

type budgetRepo struct {
	pool *pgxpool.Pool
}

func (r *budgetRepo) List(ctx context.Context, userID, month string) ([]model.Budget, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, user_id, category, category_id, month, limit_amount, created_at
		 FROM budgets WHERE user_id = $1 AND month = $2`,
		userID, month,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var budgets []model.Budget
	for rows.Next() {
		var b model.Budget
		if err := rows.Scan(&b.ID, &b.UserID, &b.Category, &b.CategoryID, &b.Month, &b.LimitAmount, &b.CreatedAt); err != nil {
			return nil, err
		}
		budgets = append(budgets, b)
	}
	return budgets, nil
}

func (r *budgetRepo) Upsert(ctx context.Context, budget *model.Budget) (*model.Budget, error) {
	var existing model.Budget
	err := r.pool.QueryRow(ctx,
		`SELECT id, user_id, category, category_id, month, limit_amount, created_at
		 FROM budgets WHERE user_id = $1 AND category_id = $2 AND month = $3`,
		budget.UserID, budget.CategoryID, budget.Month,
	).Scan(&existing.ID, &existing.UserID, &existing.Category, &existing.CategoryID, &existing.Month, &existing.LimitAmount, &existing.CreatedAt)

	if err == nil {
		_, err := r.pool.Exec(ctx,
			"UPDATE budgets SET limit_amount = $1, category = $2 WHERE id = $3",
			budget.LimitAmount, budget.Category, existing.ID,
		)
		if err != nil {
			return nil, err
		}
		existing.LimitAmount = budget.LimitAmount
		existing.Category = budget.Category
		return &existing, nil
	}

	_, err = r.pool.Exec(ctx,
		`INSERT INTO budgets (id, user_id, category, category_id, month, limit_amount, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, now())`,
		budget.ID, budget.UserID, budget.Category, budget.CategoryID, budget.Month, budget.LimitAmount,
	)
	if err != nil {
		return nil, err
	}
	return budget, nil
}

func (r *budgetRepo) DeleteByCategory(ctx context.Context, userID, category string) error {
	_, err := r.pool.Exec(ctx,
		"DELETE FROM budgets WHERE user_id = $1 AND category = $2",
		userID, category,
	)
	return err
}
