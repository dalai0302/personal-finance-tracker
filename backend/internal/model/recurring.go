package model

import "time"

type RecurringTransaction struct {
	ID            string    `json:"id" db:"id"`
	UserID        string    `json:"userId" db:"user_id"`
	Description   string    `json:"description" db:"description"`
	Amount        int       `json:"amount" db:"amount"`
	Direction     string    `json:"direction" db:"direction"`
	Category      string    `json:"category" db:"category"`
	Account       string    `json:"account" db:"account"`
	IntervalValue int       `json:"intervalValue" db:"interval_value"`
	IntervalType  string    `json:"intervalType" db:"interval_type"`
	NextDate      time.Time `json:"nextDate" db:"next_date"`
	EndDate       *time.Time `json:"endDate,omitempty" db:"end_date"`
	Active        bool      `json:"active" db:"active"`
	CreatedAt     time.Time `json:"createdAt" db:"created_at"`
}

type CreateRecurringTransactionRequest struct {
	Description   string `json:"description" validate:"required,max=500"`
	Amount        int    `json:"amount" validate:"required,min=1"`
	Direction     string `json:"direction,omitempty"`
	Category      string `json:"category,omitempty"`
	Account       string `json:"account,omitempty"`
	IntervalValue int    `json:"intervalValue,omitempty"`
	IntervalType  string `json:"intervalType" validate:"required,oneof=daily weekly biweekly monthly quarterly yearly"`
	NextDate      string `json:"nextDate" validate:"required"`
	EndDate       string `json:"endDate,omitempty"`
}

type UpdateRecurringTransactionRequest struct {
	Description   *string `json:"description,omitempty" validate:"omitempty,max=500"`
	Amount        *int    `json:"amount,omitempty" validate:"omitempty,min=1"`
	Direction     *string `json:"direction,omitempty"`
	Category      *string `json:"category,omitempty"`
	Account       *string `json:"account,omitempty"`
	IntervalValue *int    `json:"intervalValue,omitempty"`
	IntervalType  *string `json:"intervalType,omitempty" validate:"omitempty,oneof=daily weekly biweekly monthly quarterly yearly"`
	NextDate      *string `json:"nextDate,omitempty"`
	EndDate       *string `json:"endDate,omitempty"`
	Active        *bool   `json:"active,omitempty"`
}
