package repository

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
)

type AccountRepository interface {
	List(ctx context.Context, userID string) ([]model.Account, error)
	Create(ctx context.Context, account *model.Account) error
	Update(ctx context.Context, id, userID string, updates map[string]any) (*model.Account, error)
	Delete(ctx context.Context, id, userID string) (bool, error)
	GetByID(ctx context.Context, id, userID string) (*model.Account, error)
}

type accountRepo struct {
	pool *pgxpool.Pool
}

func (r *accountRepo) List(ctx context.Context, userID string) ([]model.Account, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, user_id, name, type, balance, currency, created_at
		 FROM accounts WHERE user_id = $1 ORDER BY created_at ASC`,
		userID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var accounts []model.Account
	for rows.Next() {
		var a model.Account
		if err := rows.Scan(&a.ID, &a.UserID, &a.Name, &a.Type, &a.Balance, &a.Currency, &a.CreatedAt); err != nil {
			return nil, err
		}
		accounts = append(accounts, a)
	}
	return accounts, nil
}

func (r *accountRepo) Create(ctx context.Context, account *model.Account) error {
	_, err := r.pool.Exec(ctx,
		`INSERT INTO accounts (id, user_id, name, type, balance, currency, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		account.ID, account.UserID, account.Name, account.Type, account.Balance, account.Currency, account.CreatedAt,
	)
	return err
}

func (r *accountRepo) Update(ctx context.Context, id, userID string, updates map[string]any) (*model.Account, error) {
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
		"UPDATE accounts SET "+setClause+" WHERE id = $"+fmt.Sprintf("%d", i)+" AND user_id = $"+fmt.Sprintf("%d", i+1),
		args...,
	)
	if err != nil {
		return nil, err
	}
	return r.GetByID(ctx, id, userID)
}

func (r *accountRepo) Delete(ctx context.Context, id, userID string) (bool, error) {
	res := r.pool.QueryRow(ctx,
		"DELETE FROM accounts WHERE id = $1 AND user_id = $2 RETURNING id",
		id, userID,
	)
	var deletedID string
	err := res.Scan(&deletedID)
	if err != nil {
		return false, err
	}
	return true, nil
}

func (r *accountRepo) GetByID(ctx context.Context, id, userID string) (*model.Account, error) {
	row := r.pool.QueryRow(ctx,
		`SELECT id, user_id, name, type, balance, currency, created_at
		 FROM accounts WHERE id = $1 AND user_id = $2`,
		id, userID,
	)
	var a model.Account
	err := row.Scan(&a.ID, &a.UserID, &a.Name, &a.Type, &a.Balance, &a.Currency, &a.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &a, nil
}
