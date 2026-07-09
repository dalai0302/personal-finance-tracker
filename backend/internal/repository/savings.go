package repository

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
)

type SavingsGoalRepository interface {
	List(ctx context.Context, userID string) ([]model.SavingsGoal, error)
	Create(ctx context.Context, goal *model.SavingsGoal) error
	Update(ctx context.Context, id, userID string, updates map[string]any) (*model.SavingsGoal, error)
	Delete(ctx context.Context, id, userID string) (bool, error)
	GetByID(ctx context.Context, id, userID string) (*model.SavingsGoal, error)
}

type savingsGoalRepo struct {
	pool *pgxpool.Pool
}

func (r *savingsGoalRepo) List(ctx context.Context, userID string) ([]model.SavingsGoal, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, user_id, title, target_amount, current_amount, deadline, created_at
		 FROM savings_goals WHERE user_id = $1 ORDER BY created_at DESC`,
		userID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var goals []model.SavingsGoal
	for rows.Next() {
		var g model.SavingsGoal
		if err := rows.Scan(&g.ID, &g.UserID, &g.Title, &g.TargetAmount, &g.CurrentAmount, &g.Deadline, &g.CreatedAt); err != nil {
			return nil, err
		}
		goals = append(goals, g)
	}
	return goals, nil
}

func (r *savingsGoalRepo) Create(ctx context.Context, goal *model.SavingsGoal) error {
	_, err := r.pool.Exec(ctx,
		`INSERT INTO savings_goals (id, user_id, title, target_amount, current_amount, deadline, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		goal.ID, goal.UserID, goal.Title, goal.TargetAmount, goal.CurrentAmount, goal.Deadline, goal.CreatedAt,
	)
	return err
}

func (r *savingsGoalRepo) Update(ctx context.Context, id, userID string, updates map[string]any) (*model.SavingsGoal, error) {
	if len(updates) == 0 {
		return r.GetByID(ctx, id, userID)
	}
	setClause := ""
	args := []any{}
	i := 1
	for k, v := range updates {
		if i > 1 {
			setClause += ", "
		}
		setClause += k + " = $" + fmt.Sprintf("%d", i)
		args = append(args, v)
		i++
	}
	args = append(args, id, userID)
	_, err := r.pool.Exec(ctx,
		"UPDATE savings_goals SET "+setClause+" WHERE id = $"+fmt.Sprintf("%d", i)+" AND user_id = $"+fmt.Sprintf("%d", i+1),
		args...,
	)
	if err != nil {
		return nil, err
	}
	return r.GetByID(ctx, id, userID)
}

func (r *savingsGoalRepo) Delete(ctx context.Context, id, userID string) (bool, error) {
	res := r.pool.QueryRow(ctx,
		"DELETE FROM savings_goals WHERE id = $1 AND user_id = $2 RETURNING id",
		id, userID,
	)
	var deletedID string
	err := res.Scan(&deletedID)
	if err != nil {
		return false, err
	}
	return true, nil
}

func (r *savingsGoalRepo) GetByID(ctx context.Context, id, userID string) (*model.SavingsGoal, error) {
	row := r.pool.QueryRow(ctx,
		`SELECT id, user_id, title, target_amount, current_amount, deadline, created_at
		 FROM savings_goals WHERE id = $1 AND user_id = $2`,
		id, userID,
	)
	var g model.SavingsGoal
	err := row.Scan(&g.ID, &g.UserID, &g.Title, &g.TargetAmount, &g.CurrentAmount, &g.Deadline, &g.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &g, nil
}
