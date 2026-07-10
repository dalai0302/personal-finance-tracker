package model

type ImportPreviewRequest struct {
	CSVText  string `json:"csvText,omitempty"`
	FileData string `json:"fileData,omitempty"`
	FileName string `json:"fileName,omitempty"`
	FileType string `json:"fileType,omitempty"`
	BankName string `json:"bankName,omitempty"`
}

type ImportPreviewItem struct {
	Key                   string  `json:"key"`
	Date                  string  `json:"date"`
	OccurredAt            string  `json:"occurredAt"`
	Description           string  `json:"description"`
	RawDescription        string  `json:"rawDescription"`
	NormalizedDescription string  `json:"normalizedDescription"`
	NormalizedMerchant    string  `json:"normalizedMerchant"`
	Amount                int     `json:"amount"`
	Direction             string  `json:"direction"`
	Category              string  `json:"category"`
	SuggestedCategoryID   string  `json:"suggestedCategoryId"`
	Confidence            float64 `json:"confidence"`
	Source                string  `json:"source"`
	Status                string  `json:"status"`
	Account               string  `json:"account"`
	ExternalHash          string  `json:"externalHash"`
	IsDuplicate           bool    `json:"isDuplicate"`
	IsValid               bool    `json:"isValid"`
}

type ImportSummary struct {
	TotalRows      int `json:"totalRows"`
	ValidRows      int `json:"validRows"`
	DuplicateRows  int `json:"duplicateRows"`
	InvalidRows    int `json:"invalidRows"`
	NeedsReviewRows int `json:"needsReviewRows"`
}

type ImportPreviewResponse struct {
	Summary      ImportSummary       `json:"summary"`
	PreviewItems []ImportPreviewItem `json:"previewItems"`
}

type ImportConfirmRequest struct {
	Items []ImportConfirmItem `json:"items"`
}

type ImportConfirmItem struct {
	Description           string `json:"description"`
	NormalizedDescription string `json:"normalizedDescription"`
	Amount                int    `json:"amount"`
	Direction             string `json:"direction"`
	Category              string `json:"category"`
	Date                  string `json:"date"`
	Account               string `json:"account"`
	ExternalHash          string `json:"externalHash"`
	Note                  string `json:"note,omitempty"`
}

type ImportConfirmResponse struct {
	Success      bool `json:"success"`
	AddedCount   int  `json:"addedCount"`
	SkippedCount int  `json:"skippedCount"`
}
