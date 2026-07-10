package repository

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
)

type CategoryRepository interface {
	List(ctx context.Context, userID string) ([]model.Category, error)
	Create(ctx context.Context, cat *model.Category) error
	UpdateName(ctx context.Context, id, name string) error
	Delete(ctx context.Context, id string) error
	Exists(ctx context.Context, name, type_, userID string) (bool, error)
	InUseByUser(ctx context.Context, name, userID string) (bool, error)
	FindByName(ctx context.Context, name, type_, userID string) (*model.Category, error)
}

type categoryRepo struct {
	pool *pgxpool.Pool
}

func (r *categoryRepo) List(ctx context.Context, userID string) ([]model.Category, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, name, type, is_custom, user_id, created_at
		 FROM categories WHERE user_id IS NULL OR user_id = $1
		 ORDER BY type, name`,
		userID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var cats []model.Category
	for rows.Next() {
		var c model.Category
		if err := rows.Scan(&c.ID, &c.Name, &c.Type, &c.IsCustom, &c.UserID, &c.CreateAt); err != nil {
			return nil, err
		}
		cats = append(cats, c)
	}
	return cats, nil
}

func (r *categoryRepo) Create(ctx context.Context, cat *model.Category) error {
	_, err := r.pool.Exec(ctx,
		`INSERT INTO categories (id, name, type, is_custom, user_id, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6)`,
		cat.ID, cat.Name, cat.Type, cat.IsCustom, cat.UserID, cat.CreateAt,
	)
	return err
}

func (r *categoryRepo) UpdateName(ctx context.Context, id, name string) error {
	_, err := r.pool.Exec(ctx, "UPDATE categories SET name = $1 WHERE id = $2", name, id)
	return err
}

func (r *categoryRepo) Delete(ctx context.Context, id string) error {
	_, err := r.pool.Exec(ctx, "DELETE FROM categories WHERE id = $1 AND is_custom = true", id)
	return err
}

func (r *categoryRepo) Exists(ctx context.Context, name, type_, userID string) (bool, error) {
	var exists bool
	err := r.pool.QueryRow(ctx,
		`SELECT EXISTS(SELECT 1 FROM categories WHERE LOWER(name) = LOWER($1) AND type = $2 AND (user_id IS NULL OR user_id = $3))`,
		name, type_, userID,
	).Scan(&exists)
	return exists, err
}

func (r *categoryRepo) InUseByUser(ctx context.Context, name, userID string) (bool, error) {
	var exists bool
	err := r.pool.QueryRow(ctx,
		"SELECT EXISTS(SELECT 1 FROM transactions WHERE user_id = $1 AND category = $2 LIMIT 1)",
		userID, name,
	).Scan(&exists)
	return exists, err
}

func (r *categoryRepo) FindByName(ctx context.Context, name, type_, userID string) (*model.Category, error) {
	row := r.pool.QueryRow(ctx,
		`SELECT id, name, type, is_custom, user_id, created_at
		 FROM categories WHERE LOWER(name) = LOWER($1) AND type = $2 AND (user_id IS NULL OR user_id = $3)
		 LIMIT 1`,
		name, type_, userID,
	)
	var c model.Category
	err := row.Scan(&c.ID, &c.Name, &c.Type, &c.IsCustom, &c.UserID, &c.CreateAt)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, nil
		}
		return nil, err
	}
	return &c, nil
}
