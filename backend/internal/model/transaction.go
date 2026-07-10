package model

import "time"

type Transaction struct {
	ID                   string    `json:"id" db:"id"`
	UserID               string    `json:"userId" db:"user_id"`
	Description          string    `json:"description" db:"description"`
	NormalizedDesc       string    `json:"normalizedDescription" db:"normalized_description"`
	Amount               int       `json:"amount" db:"amount"`
	Direction            string    `json:"direction" db:"direction"`
	Category             string    `json:"category" db:"category"`
	OccurredAt           time.Time `json:"occurredAt" db:"occurred_at"`
	Account              string    `json:"account" db:"account"`
	Note                 *string   `json:"note,omitempty" db:"note"`
	ExternalHash         string    `json:"externalHash" db:"external_hash"`
	CreatedAt            time.Time `json:"createdAt" db:"created_at"`
}

type CreateTransactionRequest struct {
	Amount      int    `json:"amount" validate:"required,min=1"`
	Direction   string `json:"direction" validate:"required,oneof=income expense transfer"`
	Category    string `json:"category,omitempty"`
	Description string `json:"description" validate:"required,max=500"`
	OccurredAt  string `json:"occurredAt" validate:"required"`
	Account     string `json:"account,omitempty"`
	Note        string `json:"note,omitempty" validate:"omitempty,max=1000"`
}

type UpdateTransactionRequest struct {
	Amount      *int    `json:"amount,omitempty" validate:"omitempty,min=1"`
	Direction   *string `json:"direction,omitempty" validate:"omitempty,oneof=income expense transfer"`
	Category    *string `json:"category,omitempty"`
	Description *string `json:"description,omitempty" validate:"omitempty,max=500"`
	OccurredAt  *string `json:"occurredAt,omitempty"`
	Account     *string `json:"account,omitempty"`
	Note        *string `json:"note,omitempty" validate:"omitempty,max=1000"`
}

type TransactionListParams struct {
	From  string `json:"from,omitempty"`
	To    string `json:"to,omitempty"`
	Page  int    `json:"page,omitempty"`
	Limit int    `json:"limit,omitempty"`
}

type TransactionListResult struct {
	Transactions []Transaction `json:"transactions"`
	Pagination   Pagination    `json:"pagination"`
}

type Pagination struct {
	Page       int `json:"page"`
	Limit      int `json:"limit"`
	Total      int `json:"total"`
	TotalPages int `json:"totalPages"`
}
