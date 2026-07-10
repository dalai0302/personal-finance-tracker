package repository

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
)

type RecurringRepository interface {
	List(ctx context.Context, userID string) ([]model.RecurringTransaction, error)
	Create(ctx context.Context, rt *model.RecurringTransaction) error
	Update(ctx context.Context, id, userID string, updates map[string]any) (*model.RecurringTransaction, error)
	Delete(ctx context.Context, id, userID string) (bool, error)
	GetByID(ctx context.Context, id, userID string) (*model.RecurringTransaction, error)
	GetDue(ctx context.Context) ([]model.RecurringTransaction, error)
	AdvanceDate(ctx context.Context, id string, nextDate time.Time) error
	Deactivate(ctx context.Context, id string) error
}

type recurringRepo struct {
	pool *pgxpool.Pool
}

func (r *recurringRepo) List(ctx context.Context, userID string) ([]model.RecurringTransaction, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, user_id, description, amount, direction, category, account,
		 interval_value, interval_type, next_date, end_date, active, created_at
		 FROM recurring_transactions WHERE user_id = $1 ORDER BY next_date ASC`,
		userID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var rts []model.RecurringTransaction
	for rows.Next() {
		var rt model.RecurringTransaction
		if err := rows.Scan(&rt.ID, &rt.UserID, &rt.Description, &rt.Amount,
			&rt.Direction, &rt.Category, &rt.Account,
			&rt.IntervalValue, &rt.IntervalType, &rt.NextDate, &rt.EndDate,
			&rt.Active, &rt.CreatedAt); err != nil {
			return nil, err
		}
		rts = append(rts, rt)
	}
	return rts, nil
}

func (r *recurringRepo) Create(ctx context.Context, rt *model.RecurringTransaction) error {
	_, err := r.pool.Exec(ctx,
		`INSERT INTO recurring_transactions (id, user_id, description, amount, direction,
		 category, account, interval_value, interval_type, next_date, end_date, active, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
		rt.ID, rt.UserID, rt.Description, rt.Amount, rt.Direction,
		rt.Category, rt.Account, rt.IntervalValue, rt.IntervalType,
		rt.NextDate, rt.EndDate, rt.Active, time.Now().UTC(),
	)
	return err
}

func (r *recurringRepo) Update(ctx context.Context, id, userID string, updates map[string]any) (*model.RecurringTransaction, error) {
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
		"UPDATE recurring_transactions SET "+setClause+" WHERE id = $"+fmt.Sprintf("%d", i)+" AND user_id = $"+fmt.Sprintf("%d", i+1),
		args...,
	)
	if err != nil {
		return nil, err
	}
	return r.GetByID(ctx, id, userID)
}

func (r *recurringRepo) Delete(ctx context.Context, id, userID string) (bool, error) {
	res := r.pool.QueryRow(ctx,
		"DELETE FROM recurring_transactions WHERE id = $1 AND user_id = $2 RETURNING id",
		id, userID,
	)
	var deletedID string
	err := res.Scan(&deletedID)
	if err != nil {
		return false, err
	}
	return true, nil
}

func (r *recurringRepo) GetByID(ctx context.Context, id, userID string) (*model.RecurringTransaction, error) {
	row := r.pool.QueryRow(ctx,
		`SELECT id, user_id, description, amount, direction, category, account,
		 interval_value, interval_type, next_date, end_date, active, created_at
		 FROM recurring_transactions WHERE id = $1 AND user_id = $2`,
		id, userID,
	)
	var rt model.RecurringTransaction
	err := row.Scan(&rt.ID, &rt.UserID, &rt.Description, &rt.Amount,
		&rt.Direction, &rt.Category, &rt.Account,
		&rt.IntervalValue, &rt.IntervalType, &rt.NextDate, &rt.EndDate,
		&rt.Active, &rt.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &rt, nil
}

func (r *recurringRepo) GetDue(ctx context.Context) ([]model.RecurringTransaction, error) {
	today := time.Now().UTC().Truncate(24 * time.Hour)
	rows, err := r.pool.Query(ctx,
		`SELECT id, user_id, description, amount, direction, category, account,
		 interval_value, interval_type, next_date, end_date, active, created_at
		 FROM recurring_transactions
		 WHERE active = true AND next_date <= $1 AND (end_date IS NULL OR end_date >= $1)`,
		today,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var rts []model.RecurringTransaction
	for rows.Next() {
		var rt model.RecurringTransaction
		if err := rows.Scan(&rt.ID, &rt.UserID, &rt.Description, &rt.Amount,
			&rt.Direction, &rt.Category, &rt.Account,
			&rt.IntervalValue, &rt.IntervalType, &rt.NextDate, &rt.EndDate,
			&rt.Active, &rt.CreatedAt); err != nil {
			return nil, err
		}
		rts = append(rts, rt)
	}
	return rts, nil
}

func (r *recurringRepo) AdvanceDate(ctx context.Context, id string, nextDate time.Time) error {
	_, err := r.pool.Exec(ctx,
		"UPDATE recurring_transactions SET next_date = $1 WHERE id = $2",
		nextDate, id,
	)
	return err
}

func (r *recurringRepo) Deactivate(ctx context.Context, id string) error {
	_, err := r.pool.Exec(ctx,
		"UPDATE recurring_transactions SET active = false WHERE id = $1",
		id,
	)
	return err
}
