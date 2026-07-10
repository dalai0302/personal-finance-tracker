package service

import (
	"github.com/oceanmnn/personal-finance-tracker/internal/config"
	"github.com/oceanmnn/personal-finance-tracker/internal/repository"
)

type Service struct {
	Auth        *AuthService
	Category    *CategoryService
	Budget      *BudgetService
	Transaction *TransactionService
	SavingsGoal *SavingsGoalService
	Account     *AccountService
	Recurring   *RecurringService
	Insight     *InsightService
	Export      *ExportService
	Gemini      *GeminiService
	Categorizer *CategorizationService
	Import      *ImportService
}

func New(repo *repository.Repository, cfg *config.Config) *Service {
	cat := &CategorizationService{repo: repo}
	return &Service{
		Auth:        NewAuthService(repo, cfg),
		Category:    &CategoryService{repo: repo},
		Budget:      &BudgetService{repo: repo},
		Transaction: NewTransactionService(repo, cat),
		SavingsGoal: &SavingsGoalService{repo: repo},
		Account:     &AccountService{repo: repo},
		Recurring:   NewRecurringService(repo),
		Insight:     &InsightService{repo: repo},
		Export:      &ExportService{repo: repo},
		Gemini:      NewGeminiService(cfg),
		Categorizer: cat,
		Import:      NewImportService(repo, cat),
	}
}
