package repository

import (
	"github.com/jackc/pgx/v5/pgxpool"
)

type Repository struct {
	User        UserRepository
	Session     SessionRepository
	Category    CategoryRepository
	Budget      BudgetRepository
	Transaction TransactionRepository
	SavingsGoal SavingsGoalRepository
	Account     AccountRepository
	Recurring   RecurringRepository
	AuditLog    AuditLogRepository
}

func New(pool *pgxpool.Pool) *Repository {
	return &Repository{
		User:        &userRepo{pool},
		Session:     &sessionRepo{pool},
		Category:    &categoryRepo{pool},
		Budget:      &budgetRepo{pool},
		Transaction: &transactionRepo{pool},
		SavingsGoal: &savingsGoalRepo{pool},
		Account:     &accountRepo{pool},
		Recurring:   &recurringRepo{pool},
		AuditLog:    &auditLogRepo{pool},
	}
}
