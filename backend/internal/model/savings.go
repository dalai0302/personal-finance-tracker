package model

import "time"

type SavingsGoal struct {
	ID            string     `json:"id" db:"id"`
	UserID        string     `json:"userId" db:"user_id"`
	Title         string     `json:"title" db:"title"`
	TargetAmount  int        `json:"targetAmount" db:"target_amount"`
	CurrentAmount int        `json:"currentAmount" db:"current_amount"`
	Deadline      *time.Time `json:"deadline,omitempty" db:"deadline"`
	CreatedAt     time.Time  `json:"createdAt" db:"created_at"`
}

type CreateSavingsGoalRequest struct {
	Title         string `json:"title" validate:"required,max=255"`
	TargetAmount  int    `json:"targetAmount" validate:"required,gt=0"`
	CurrentAmount int    `json:"currentAmount,omitempty"`
	Deadline      string `json:"deadline,omitempty"`
}

type UpdateSavingsGoalRequest struct {
	Title         *string `json:"title,omitempty" validate:"omitempty,max=255"`
	TargetAmount  *int    `json:"targetAmount,omitempty" validate:"omitempty,gt=0"`
	CurrentAmount *int    `json:"currentAmount,omitempty" validate:"omitempty,min=0"`
	Deadline      *string `json:"deadline,omitempty"`
}
