package service

import (
	"strings"

	"github.com/oceanmnn/personal-finance-tracker/internal/repository"
)

type CategorizationInput struct {
	Description          string
	NormalizedDescription string
	Direction            string
	UserID               string
}

type CategorizationResult struct {
	CategoryName string
	CategoryID   string
	Source       string
	Confidence   float64
	Status       string
}

type CategorizationService struct {
	repo *repository.Repository
}

func (s *CategorizationService) Categorize(input CategorizationInput, userTx []UserTxBrief, allCats []CategoryBrief) CategorizationResult {
	if input.Direction == "transfer" {
		cat := findCat("Бусад", "expense", allCats)
		return CategorizationResult{
			CategoryID: cat.ID, CategoryName: cat.Name,
			Source: "rule", Confidence: 1.0, Status: "ready",
		}
	}

	rawUpper := strings.ToUpper(input.Description)

	ruleMap := map[string][]string{
		"Хоол":           {"CU ", "GS25", "GS 25", "KFC", "BURGER KING", "BURGERKING"},
		"Тээвэр":         {"UBCAB", "TAXI", "ТАКСИ", "UB CAB"},
		"Утас / Интернэт": {"UNITEL", "MOBICOM", "SKYTEL", "SKITEL", "ЮНИТЕЛ", "МОБИКОМ", "СКАЙТЕЛ", "ИНТЕРНЭТ"},
		"Хүнс":           {"EMART", "NOMIN", "ORGIL", "НОМИН", "ОРГИЛ", "ИМАРТ", "СҮҮ", "ТАРХ"},
		"Зээл":           {"ЗЭЭЛ", "ХҮҮ", "LOAN"},
		"Түрээс":         {"ТҮРЭЭС", "RENT"},
		"Эрүүл мэнд":     {"ЭМИЙН", "ЭМНЭЛЭГ", "PHARMACY", "HOSPITAL"},
		"Боловсрол":      {"СУРГУУЛЬ", "SCHOOL", "СУРГАЛТ"},
	}

	if input.Direction == "expense" {
		for catName, patterns := range ruleMap {
			for _, p := range patterns {
				if strings.Contains(rawUpper, p) {
					cat := findCat(catName, "expense", allCats)
					return CategorizationResult{
						CategoryID: cat.ID, CategoryName: cat.Name,
						Source: "rule", Confidence: 1.0, Status: "ready",
					}
				}
			}
		}
	}

	incomeRules := map[string][]string{
		"НӨАТ буцаалт": {"НӨАТ", "BUCAALT", "EBARIMT", "ЭБАРИМТ"},
		"Цалин":        {"ЦАЛИН", "SALARY", "WAGES", "ХӨЛС"},
		"Бонус":        {"БОНУС", "BONUS", "ШАГНАЛ"},
		"Бэлэг":        {"БЭЛЭГ", "БЭЛЭГЛЭВ", "GIFT"},
	}

	if input.Direction == "income" {
		for catName, patterns := range incomeRules {
			for _, p := range patterns {
				if strings.Contains(rawUpper, p) {
					cat := findCat(catName, "income", allCats)
					return CategorizationResult{
						CategoryID: cat.ID, CategoryName: cat.Name,
						Source: "rule", Confidence: 1.0, Status: "ready",
					}
				}
			}
		}
	}

	normUpper := strings.ToUpper(input.NormalizedDescription)
	for _, tx := range userTx {
		if strings.ToUpper(tx.NormalizedDesc) == normUpper && tx.Direction == input.Direction {
			cat := findCat(tx.Category, input.Direction, allCats)
			return CategorizationResult{
				CategoryID: cat.ID, CategoryName: cat.Name,
				Source: "history", Confidence: 0.85, Status: "ready",
			}
		}
	}

	fallbackName := "Бусад"
	if input.Direction == "income" {
		fallbackName = "Бусад орлого"
	}
	cat := findCat(fallbackName, input.Direction, allCats)
	return CategorizationResult{
		CategoryID: cat.ID, CategoryName: cat.Name,
		Source: "ai", Confidence: 0.4, Status: "needs_review",
	}
}

type CategoryBrief struct {
	ID   string
	Name string
	Type string
}

type UserTxBrief struct {
	NormalizedDesc string
	Direction      string
	Category       string
}

func findCat(catName string, catType string, allCats []CategoryBrief) CategoryBrief {
	for _, c := range allCats {
		if strings.EqualFold(c.Name, catName) && c.Type == catType {
			return c
		}
	}
	fallbackName := "Бусад"
	if catType == "income" {
		fallbackName = "Бусад орлого"
	}
	for _, c := range allCats {
		if c.Name == fallbackName && c.Type == catType {
			return c
		}
	}
	for _, c := range allCats {
		if c.Type == catType {
			return c
		}
	}
	return CategoryBrief{ID: "def_exp_11", Name: "Бусад", Type: catType}
}
