package repository

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
)

type SessionRepository interface {
	Create(ctx context.Context, session *model.Session) error
	FindByRefreshHash(ctx context.Context, hash string) (*model.Session, error)
	Delete(ctx context.Context, id string) error
	DeleteByUserID(ctx context.Context, userID string) error
	CleanExpired(ctx context.Context) error
}

type sessionRepo struct {
	pool *pgxpool.Pool
}

func (r *sessionRepo) Create(ctx context.Context, session *model.Session) error {
	_, err := r.pool.Exec(ctx,
		`INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at)
		 VALUES ($1, $2, $3, $4, $5)`,
		session.ID, session.UserID, session.RefreshTokenHash, session.ExpiresAt, session.CreatedAt,
	)
	return err
}

func (r *sessionRepo) FindByRefreshHash(ctx context.Context, hash string) (*model.Session, error) {
	row := r.pool.QueryRow(ctx,
		`SELECT id, user_id, refresh_token_hash, expires_at, created_at
		 FROM sessions WHERE refresh_token_hash = $1 AND expires_at > now()`,
		hash,
	)
	s := &model.Session{}
	err := row.Scan(&s.ID, &s.UserID, &s.RefreshTokenHash, &s.ExpiresAt, &s.CreatedAt)
	if err != nil {
		return nil, err
	}
	return s, nil
}

func (r *sessionRepo) Delete(ctx context.Context, id string) error {
	_, err := r.pool.Exec(ctx, "DELETE FROM sessions WHERE id = $1", id)
	return err
}

func (r *sessionRepo) DeleteByUserID(ctx context.Context, userID string) error {
	_, err := r.pool.Exec(ctx, "DELETE FROM sessions WHERE user_id = $1", userID)
	return err
}

func (r *sessionRepo) CleanExpired(ctx context.Context) error {
	_, err := r.pool.Exec(ctx, "DELETE FROM sessions WHERE expires_at <= now()")
	return err
}

// CleanExpiredSessions runs periodically to remove expired sessions.
func CleanExpiredSessions(ctx context.Context, repo SessionRepository, interval time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		select {
		case <-ticker.C:
			_ = repo.CleanExpired(ctx)
		case <-ctx.Done():
			return
		}
	}
}
