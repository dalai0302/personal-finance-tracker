package model

import "time"

type Category struct {
	ID       string    `json:"id" db:"id"`
	Name     string    `json:"name" db:"name"`
	Type     string    `json:"type" db:"type"`
	IsCustom bool      `json:"isCustom" db:"is_custom"`
	UserID   *string   `json:"userId,omitempty" db:"user_id"`
	CreateAt time.Time `json:"createdAt" db:"created_at"`
}

type CreateCategoryRequest struct {
	Name string `json:"name" validate:"required,max=50"`
	Type string `json:"type" validate:"required,oneof=income expense"`
}

type UpdateCategoryRequest struct {
	Name string `json:"name" validate:"required,max=50"`
}
