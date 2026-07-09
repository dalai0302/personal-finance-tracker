package service

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/oceanmnn/personal-finance-tracker/internal/config"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
)

type GeminiService struct {
	apiKey string
	client *http.Client
}

func NewGeminiService(cfg *config.Config) *GeminiService {
	return &GeminiService{
		apiKey: cfg.GeminiAPIKey,
		client: &http.Client{Timeout: 30 * time.Second},
	}
}

func (s *GeminiService) Analyze(ctx context.Context, userID string, req model.GeminiAnalyzeRequest) (*model.GeminiAnalyzeResponse, error) {
	if s.apiKey == "" {
		return nil, model.NewAppError(model.ErrAIDown, "GEMINI_API_KEY тохируулаагүй байна.")
	}

	prompt := s.buildPrompt(req)

	payload := map[string]any{
		"contents": []map[string]any{
			{
				"parts": []map[string]any{
					{"text": prompt},
				},
			},
		},
		"generationConfig": map[string]any{
			"responseMimeType": "application/json",
		},
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Prompt үүсгэхэд алдаа гарлаа.", err)
	}

	url := fmt.Sprintf("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=%s", s.apiKey)

	httpReq, err := http.NewRequestWithContext(ctx, "POST", url, bytes.NewReader(body))
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Gemini хүсэлт үүсгэхэд алдаа гарлаа.", err)
	}
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := s.client.Do(httpReq)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrAIDown, "Gemini API дуудахад алдаа гарлаа.", err)
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Gemini хариу уншихад алдаа гарлаа.", err)
	}

	var geminiResp struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
		} `json:"candidates"`
	}

	if err := json.Unmarshal(respBody, &geminiResp); err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Gemini хариу задлахад алдаа гарлаа.", err)
	}

	if len(geminiResp.Candidates) == 0 || len(geminiResp.Candidates[0].Content.Parts) == 0 {
		return nil, model.NewAppError(model.ErrAIDown, "Gemini хоосон хариу буцаалаа.")
	}

	return &model.GeminiAnalyzeResponse{
		Text: geminiResp.Candidates[0].Content.Parts[0].Text,
	}, nil
}

func (s *GeminiService) ExtractPDFTransactions(ctx context.Context, fileData string) ([]map[string]any, error) {
	if s.apiKey == "" {
		return nil, model.NewAppError(model.ErrAIDown, "GEMINI_API_KEY тохируулаагүй байна.")
	}

	prompt := `You are an expert Mongolian bank statement parser. Extract ALL transaction records from this statement.
Respond with a strict JSON format matching this schema:
{"transactions": [{"date": "YYYY-MM-DD", "description": "...", "amount": 12500, "direction": "income" or "expense"}]}
Return ONLY the raw JSON string.`

	payload := map[string]any{
		"contents": []map[string]any{
			{
				"parts": []map[string]any{
					{"inlineData": map[string]any{"data": fileData, "mimeType": "application/pdf"}},
					{"text": prompt},
				},
			},
		},
		"generationConfig": map[string]any{
			"responseMimeType": "application/json",
		},
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	url := fmt.Sprintf("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=%s", s.apiKey)

	httpReq, err := http.NewRequestWithContext(ctx, "POST", url, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := s.client.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	var geminiResp struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
		} `json:"candidates"`
	}

	if err := json.Unmarshal(respBody, &geminiResp); err != nil {
		return nil, err
	}

	if len(geminiResp.Candidates) == 0 || len(geminiResp.Candidates[0].Content.Parts) == 0 {
		return nil, fmt.Errorf("Gemini returned empty response")
	}

	text := geminiResp.Candidates[0].Content.Parts[0].Text
	var result struct {
		Transactions []map[string]any `json:"transactions"`
	}
	if err := json.Unmarshal([]byte(text), &result); err != nil {
		return nil, fmt.Errorf("failed to parse Gemini response: %w", err)
	}

	return result.Transactions, nil
}

func (s *GeminiService) buildPrompt(req model.GeminiAnalyzeRequest) string {
	budgetsJSON, _ := json.Marshal(req.Budgets)
	transactionsJSON, _ := json.Marshal(req.Transactions)

	prompt := fmt.Sprintf(`You are a certified professional financial coach specialized in Mongolian economics.
Analyze the following personal finance metrics:

Budgets (₮): %s
Transactions (₮): %s
`, string(budgetsJSON), string(transactionsJSON))

	switch req.ActionType {
	case "overall":
		prompt += `Analyze monthly expenditures. Provide encouraging evaluation, budget compliance, categories near/exceeding limits, and 3 actionable Mongolian-specific saving tips.`
	case "saving":
		prompt += `Suggest cash-saving hacks for Mongolians: reduce CU/GS25, UBCab, mobile packages. List 3 specific points.`
	case "custom":
		prompt += fmt.Sprintf(`User query: "%s". Address using their Mongolian budget context.`, req.CustomMessage)
	}

	prompt += `\nRespond in MONGOLIAN. Use Markdown. 150-300 words. Use ₮ symbol, format numbers (e.g., 200 000₮).`

	return prompt
}
