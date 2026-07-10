package repository

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
)

type TransactionRepository interface {
	List(ctx context.Context, userID string, params model.TransactionListParams) (*model.TransactionListResult, error)
	GetByID(ctx context.Context, id, userID string) (*model.Transaction, error)
	Create(ctx context.Context, tx *model.Transaction) error
	Update(ctx context.Context, id, userID string, updates map[string]any) error
	Delete(ctx context.Context, id, userID string) (bool, error)
	GetHashes(ctx context.Context, userID string) (map[string]bool, error)
	CreateBatch(ctx context.Context, txs []model.Transaction) error
}

type transactionRepo struct {
	pool *pgxpool.Pool
}

func (r *transactionRepo) List(ctx context.Context, userID string, params model.TransactionListParams) (*model.TransactionListResult, error) {
	pageNum := max(1, params.Page)
	pageSize := min(100, max(1, params.Limit))
	if pageSize == 0 {
		pageSize = 50
	}

	where := "WHERE user_id = $1"
	args := []any{userID}
	argIdx := 2

	if params.From != "" {
		where += fmt.Sprintf(" AND occurred_at >= $%d", argIdx)
		args = append(args, params.From)
		argIdx++
	}
	if params.To != "" {
		where += fmt.Sprintf(" AND occurred_at <= $%d", argIdx)
		args = append(args, params.To)
		argIdx++
	}

	var total int
	err := r.pool.QueryRow(ctx, "SELECT COUNT(*) FROM transactions "+where, args...).Scan(&total)
	if err != nil {
		return nil, err
	}

	totalPages := (total + pageSize - 1) / pageSize
	offset := (pageNum - 1) * pageSize

	query := fmt.Sprintf(`SELECT id, user_id, description, normalized_description, amount,
		direction, category, occurred_at, account, note, external_hash, created_at
		FROM transactions %s ORDER BY occurred_at DESC, created_at DESC
		LIMIT $%d OFFSET $%d`, where, argIdx, argIdx+1)
	args = append(args, pageSize, offset)

	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var txs []model.Transaction
	for rows.Next() {
		var t model.Transaction
		if err := rows.Scan(&t.ID, &t.UserID, &t.Description, &t.NormalizedDesc,
			&t.Amount, &t.Direction, &t.Category, &t.OccurredAt,
			&t.Account, &t.Note, &t.ExternalHash, &t.CreatedAt); err != nil {
			return nil, err
		}
		txs = append(txs, t)
	}

	return &model.TransactionListResult{
		Transactions: txs,
		Pagination: model.Pagination{
			Page:       pageNum,
			Limit:      pageSize,
			Total:      total,
			TotalPages: totalPages,
		},
	}, nil
}

func (r *transactionRepo) GetByID(ctx context.Context, id, userID string) (*model.Transaction, error) {
	row := r.pool.QueryRow(ctx,
		`SELECT id, user_id, description, normalized_description, amount,
		 direction, category, occurred_at, account, note, external_hash, created_at
		 FROM transactions WHERE id = $1 AND user_id = $2`,
		id, userID,
	)
	var t model.Transaction
	err := row.Scan(&t.ID, &t.UserID, &t.Description, &t.NormalizedDesc,
		&t.Amount, &t.Direction, &t.Category, &t.OccurredAt,
		&t.Account, &t.Note, &t.ExternalHash, &t.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &t, nil
}

func (r *transactionRepo) Create(ctx context.Context, tx *model.Transaction) error {
	_, err := r.pool.Exec(ctx,
		`INSERT INTO transactions (id, user_id, description, normalized_description, amount,
		 direction, category, occurred_at, account, note, external_hash, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
		tx.ID, tx.UserID, tx.Description, tx.NormalizedDesc, tx.Amount,
		tx.Direction, tx.Category, tx.OccurredAt, tx.Account,
		tx.Note, tx.ExternalHash, time.Now().UTC(),
	)
	return err
}

func (r *transactionRepo) Update(ctx context.Context, id, userID string, updates map[string]any) error {
	if len(updates) == 0 {
		return nil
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
		"UPDATE transactions SET "+setClause+" WHERE id = $"+fmt.Sprintf("%d", i)+" AND user_id = $"+fmt.Sprintf("%d", i+1),
		args...,
	)
	return err
}

func (r *transactionRepo) Delete(ctx context.Context, id, userID string) (bool, error) {
	res := r.pool.QueryRow(ctx,
		"DELETE FROM transactions WHERE id = $1 AND user_id = $2 RETURNING id",
		id, userID,
	)
	var deletedID string
	err := res.Scan(&deletedID)
	if err != nil {
		return false, err
	}
	return true, nil
}

func (r *transactionRepo) GetHashes(ctx context.Context, userID string) (map[string]bool, error) {
	rows, err := r.pool.Query(ctx,
		"SELECT external_hash FROM transactions WHERE user_id = $1 AND external_hash != ''",
		userID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	hashes := make(map[string]bool)
	for rows.Next() {
		var h string
		if err := rows.Scan(&h); err != nil {
			return nil, err
		}
		hashes[h] = true
	}
	return hashes, nil
}

func (r *transactionRepo) CreateBatch(ctx context.Context, txs []model.Transaction) error {
	if len(txs) == 0 {
		return nil
	}
	batch := &pgx.Batch{}
	for _, tx := range txs {
		batch.Queue(
			`INSERT INTO transactions (id, user_id, description, normalized_description, amount,
			 direction, category, occurred_at, account, note, external_hash, created_at)
			 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
			tx.ID, tx.UserID, tx.Description, tx.NormalizedDesc, tx.Amount,
			tx.Direction, tx.Category, tx.OccurredAt, tx.Account,
			tx.Note, tx.ExternalHash, time.Now().UTC(),
		)
	}
	br := r.pool.SendBatch(ctx, batch)
	defer br.Close()
	for range txs {
		if _, err := br.Exec(); err != nil {
			return err
		}
	}
	return nil
}
