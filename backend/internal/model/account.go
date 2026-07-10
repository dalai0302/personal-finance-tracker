package model

import "time"

type Account struct {
	ID        string    `json:"id" db:"id"`
	UserID    string    `json:"userId" db:"user_id"`
	Name      string    `json:"name" db:"name"`
	Type      string    `json:"type" db:"type"`
	Balance   int       `json:"balance" db:"balance"`
	Currency  string    `json:"currency" db:"currency"`
	CreatedAt time.Time `json:"createdAt" db:"created_at"`
}

type CreateAccountRequest struct {
	Name     string `json:"name" validate:"required,max=255"`
	Type     string `json:"type,omitempty"`
	Balance  int    `json:"balance,omitempty"`
	Currency string `json:"currency,omitempty"`
}

type UpdateAccountRequest struct {
	Name     *string `json:"name,omitempty" validate:"omitempty,max=255"`
	Type     *string `json:"type,omitempty"`
	Balance  *int    `json:"balance,omitempty"`
	Currency *string `json:"currency,omitempty"`
}
