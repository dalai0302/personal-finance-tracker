package model

type MonthlyInsight struct {
	Month          string             `json:"month"`
	TotalIncome    int                `json:"totalIncome"`
	TotalExpense   int                `json:"totalExpense"`
	NetBalance     int                `json:"netBalance"`
	CategoryTotals map[string]int     `json:"categoryTotals"`
	BudgetUsed     map[string]BudgetUsage `json:"budgetUsed"`
}

type BudgetUsage struct {
	Limit   int `json:"limit"`
	Spent   int `json:"spent"`
	Percent int `json:"percent"`
}

type GeminiAnalyzeRequest struct {
	Transactions  []Transaction `json:"transactions,omitempty"`
	Budgets       []Budget      `json:"budgets,omitempty"`
	CustomMessage string        `json:"customMessage,omitempty"`
	ActionType    string        `json:"actionType,omitempty"`
}

type GeminiAnalyzeResponse struct {
	Text string `json:"text"`
}
