package model

import "time"

type Budget struct {
	ID          string    `json:"id" db:"id"`
	UserID      string    `json:"userId" db:"user_id"`
	Category    string    `json:"category" db:"category"`
	CategoryID  *string   `json:"categoryId,omitempty" db:"category_id"`
	Month       string    `json:"month" db:"month"`
	LimitAmount int       `json:"limitAmount" db:"limit_amount"`
	CreatedAt   *time.Time `json:"createdAt,omitempty" db:"created_at"`
}

type UpsertBudgetRequest struct {
	Category    string `json:"category,omitempty"`
	CategoryID  string `json:"categoryId,omitempty"`
	LimitAmount int    `json:"limitAmount" validate:"required,min=0"`
	Month       string `json:"month,omitempty"`
}
