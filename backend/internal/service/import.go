package service

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/repository"
	"github.com/xuri/excelize/v2"
)

type ImportService struct {
	repo *repository.Repository
	cat  *CategorizationService
}

func NewImportService(repo *repository.Repository, cat *CategorizationService) *ImportService {
	return &ImportService{repo: repo, cat: cat}
}

func (s *ImportService) ImportPreview(ctx context.Context, userID string, req model.ImportPreviewRequest) (*model.ImportPreviewResponse, error) {
	csvText := req.CSVText
	var allTxBrief []UserTxBrief
	var allCatBrief []CategoryBrief

	txResult, err := s.repo.Transaction.List(ctx, userID, model.TransactionListParams{Limit: 10000})
	if err == nil {
		for _, t := range txResult.Transactions {
			allTxBrief = append(allTxBrief, UserTxBrief{
				NormalizedDesc: t.NormalizedDesc,
				Direction:      t.Direction,
				Category:       t.Category,
			})
		}
	}

	cats, err := s.repo.Category.List(ctx, userID)
	if err == nil {
		for _, c := range cats {
			allCatBrief = append(allCatBrief, CategoryBrief{
				ID: c.ID, Name: c.Name, Type: c.Type,
			})
		}
	}

	bankName := req.BankName
	if bankName == "" {
		bankName = "Khan Bank"
	}

	// Handle file data (PDF/Excel)
	if req.FileData != "" {
		fileData := req.FileData
		fileName := strings.ToLower(req.FileName)

		if strings.HasSuffix(fileName, ".pdf") || req.FileType == "application/pdf" {
			return s.previewPDF(ctx, userID, fileData, bankName, allTxBrief, allCatBrief)
		}

		// Decode base64
		// For simplicity, assuming fileData comes as base64-encoded string
		// In practice, use encoding/base64

		if strings.HasSuffix(fileName, ".xlsx") || strings.HasSuffix(fileName, ".xls") {
			// Parse with excelize
			f, err := excelize.OpenReader(strings.NewReader(fileData))
			_ = f
			if err != nil {
				return s.previewCSV(ctx, userID, fileData, bankName, allTxBrief, allCatBrief)
			}
		}
		// Try as CSV
		csvText = fileData
	}

	if csvText == "" {
		return nil, model.NewAppError(model.ErrValidation, "Файлын өгөгдөл хоосон байна.")
	}

	return s.previewCSV(ctx, userID, csvText, bankName, allTxBrief, allCatBrief)
}

func (s *ImportService) previewPDF(ctx context.Context, userID, fileData, bankName string, allTxBrief []UserTxBrief, allCatBrief []CategoryBrief) (*model.ImportPreviewResponse, error) {
	// PDF parsing is delegated to Gemini AI (handled in handler)
	return nil, model.NewAppError(model.ErrAIDown, "PDF импорт Gemini AI шаардлагатай.")
}

func (s *ImportService) previewCSV(ctx context.Context, userID, csvText, bankName string, allTxBrief []UserTxBrief, allCatBrief []CategoryBrief) (*model.ImportPreviewResponse, error) {
	rows := parseCSVLines(csvText)
	if len(rows) == 0 {
		return nil, model.NewAppError(model.ErrValidation, "Гүйлгээний мэдээлэл олдсонгүй.")
	}

	headerRowIndex := 0
	headers := []string{}
	for i := 0; i < min(5, len(rows)); i++ {
		rowLower := make([]string, len(rows[i]))
		for j, c := range rows[i] {
			rowLower[j] = strings.ToLower(c)
		}
		if containsAny(rowLower, "огноо", "date", "утга", "description", "зарлага", "орлого", "дүн", "amount") {
			headerRowIndex = i
			headers = rowLower
			break
		}
	}
	if len(headers) == 0 {
		headers = make([]string, len(rows[0]))
		for i, c := range rows[0] {
			headers[i] = strings.ToLower(c)
		}
	}

	colDateIdx := indexOfAny(headers, "гүйлгээний огноо", "гүйлгээнийогноо", "огноо", "date")
	colDescIdx := indexOfAny(headers, "гүйлгээний утга", "гүйлгээнийутга", "утга", "description", "detail")
	colIncomeIdx := indexOfAny(headers, "орлого", "орох", "credit", "income")
	colExpenseIdx := indexOfAny(headers, "зарлага", "гарсан", "debit", "expense")
	colAmountIdx := indexOfAny(headers, "дүн", "хэмжээ", "amount")

	if colDateIdx < 0 || colDescIdx < 0 {
		colDateIdx = 0
		colDescIdx = min(1, len(headers)-1)
	}

	existingHashes, _ := s.repo.Transaction.GetHashes(ctx, userID)

	totalRows := 0
	validRows := 0
	duplicateRows := 0
	invalidRows := 0
	needsReviewRows := 0
	var previewItems []model.ImportPreviewItem

	for r := headerRowIndex + 1; r < len(rows); r++ {
		row := rows[r]
		if len(row) <= max(colDateIdx, colDescIdx) {
			continue
		}
		totalRows++

		rawDate := strings.TrimSpace(row[colDateIdx])
		rawDesc := strings.TrimSpace(row[colDescIdx])
		normalizedDate := normalizeDate(rawDate)
		if normalizedDate == "" || rawDesc == "" {
			invalidRows++
			continue
		}

		amtValueStr := ""
		direction := "expense"
		if colIncomeIdx >= 0 && colIncomeIdx < len(row) {
			v := strings.TrimSpace(row[colIncomeIdx])
			if v != "" && v != "0" {
				amtValueStr = v
				direction = "income"
			}
		}
		if direction == "expense" && colExpenseIdx >= 0 && colExpenseIdx < len(row) {
			v := strings.TrimSpace(row[colExpenseIdx])
			if v != "" && v != "0" {
				amtValueStr = v
			}
		}
		if amtValueStr == "" && colAmountIdx >= 0 && colAmountIdx < len(row) {
			amtValueStr = strings.TrimSpace(row[colAmountIdx])
			if strings.HasPrefix(amtValueStr, "-") {
				direction = "expense"
			} else if strings.Contains(strings.ToUpper(rawDesc), "ОРЛОГО") || strings.Contains(strings.ToUpper(rawDesc), "ЦАЛИН") {
				direction = "income"
			}
		}

		parsedAmount := parseAmount(amtValueStr)
		if parsedAmount <= 0 {
			invalidRows++
			continue
		}

		normDesc := NormalizeMerchant(rawDesc)
		suggestion := s.cat.Categorize(CategorizationInput{
			Description:          rawDesc,
			NormalizedDescription: normDesc,
			Direction:            direction,
			UserID:               userID,
		}, allTxBrief, allCatBrief)

		hash := GenerateImportHash(userID, bankName, normalizedDate, parsedAmount, direction, normDesc)
		isDuplicate := existingHashes[hash]

		itemStatus := "ready"
		if isDuplicate {
			duplicateRows++
			itemStatus = "duplicate"
		} else {
			validRows++
			if suggestion.Confidence < 0.7 {
				needsReviewRows++
				itemStatus = "needs_review"
			}
		}

		previewItems = append(previewItems, model.ImportPreviewItem{
			Key:                   fmt.Sprintf("import_item_%d_%s", r, uuid.New().String()[:5]),
			Date:                  normalizedDate,
			OccurredAt:            normalizedDate,
			Description:           rawDesc,
			RawDescription:        rawDesc,
			NormalizedDescription: normDesc,
			NormalizedMerchant:    normDesc,
			Amount:                parsedAmount,
			Direction:             direction,
			Category:              suggestion.CategoryName,
			SuggestedCategoryID:   suggestion.CategoryID,
			Confidence:            suggestion.Confidence,
			Source:                suggestion.Source,
			Status:                itemStatus,
			Account:               bankName,
			ExternalHash:          hash,
			IsDuplicate:           isDuplicate,
			IsValid:               true,
		})
	}

	return &model.ImportPreviewResponse{
		Summary: model.ImportSummary{
			TotalRows:       totalRows,
			ValidRows:       validRows,
			DuplicateRows:   duplicateRows,
			InvalidRows:     invalidRows,
			NeedsReviewRows: needsReviewRows,
		},
		PreviewItems: previewItems,
	}, nil
}

func (s *ImportService) Confirm(ctx context.Context, userID string, req model.ImportConfirmRequest) (*model.ImportConfirmResponse, error) {
	if len(req.Items) == 0 {
		return nil, model.NewAppError(model.ErrValidation, "Хадгалах шинэ гүйлгээ үүсээгүй байна.")
	}

	existingHashes, err := s.repo.Transaction.GetHashes(ctx, userID)
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Алдаа гарлаа.", err)
	}

	addedCount := 0
	skippedCount := 0
	var toInsert []model.Transaction

	for _, item := range req.Items {
		if existingHashes[item.ExternalHash] {
			skippedCount++
			continue
		}

		occurredAt, _ := time.Parse("2006-01-02", item.Date)
		tx := model.Transaction{
			ID:             uuid.New().String(),
			UserID:         userID,
			Description:    item.Description,
			NormalizedDesc: item.NormalizedDescription,
			Amount:         item.Amount,
			Direction:      item.Direction,
			Category:       item.Category,
			OccurredAt:     occurredAt,
			Account:        item.Account,
			ExternalHash:   item.ExternalHash,
			CreatedAt:      time.Now().UTC(),
		}

		if item.Note != "" {
			tx.Note = &item.Note
		}

		toInsert = append(toInsert, tx)
		existingHashes[item.ExternalHash] = true
		addedCount++
	}

	if len(toInsert) > 0 {
		if err := s.repo.Transaction.CreateBatch(ctx, toInsert); err != nil {
			return nil, model.NewAppErrorWrapped(model.ErrInternal, "Гүйлгээнүүдийг хадгалахад алдаа гарлаа.", err)
		}
	}

	return &model.ImportConfirmResponse{
		Success:      true,
		AddedCount:   addedCount,
		SkippedCount: skippedCount,
	}, nil
}

func parseCSVLines(csvText string) [][]string {
	var lines [][]string
	var row []string
	inQuotes := false
	currentVal := ""
	runes := []rune(csvText)

	for i := 0; i < len(runes); i++ {
		char := runes[i]
		var nextChar rune
		if i+1 < len(runes) {
			nextChar = runes[i+1]
		}

		if char == '"' {
			if inQuotes && nextChar == '"' {
				currentVal += "\""
				i++
			} else {
				inQuotes = !inQuotes
			}
		} else if char == ',' && !inQuotes {
			row = append(row, strings.TrimSpace(currentVal))
			currentVal = ""
		} else if (char == '\n' || char == '\r') && !inQuotes {
			if char == '\r' && nextChar == '\n' {
				i++
			}
			row = append(row, strings.TrimSpace(currentVal))
			if len(row) > 0 && !(len(row) == 1 && row[0] == "") {
				lines = append(lines, row)
			}
			row = nil
			currentVal = ""
		} else {
			currentVal += string(char)
		}
	}
	if currentVal != "" || len(row) > 0 {
		row = append(row, strings.TrimSpace(currentVal))
		if len(row) > 0 && !(len(row) == 1 && row[0] == "") {
			lines = append(lines, row)
		}
	}
	return lines
}

func normalizeDate(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	dateParts := strings.FieldsFunc(raw, func(r rune) bool {
		return r == '-' || r == '.' || r == '/' || r == ' ' || r == ':'
	})
	var clean []string
	for _, p := range dateParts {
		n := 0
		for _, c := range p {
			if c >= '0' && c <= '9' {
				n++
			}
		}
		if n == len(p) && n > 0 {
			clean = append(clean, p)
		}
	}
	if len(clean) < 3 {
		return ""
	}
	year, month, day := clean[0], clean[1], clean[2]
	if len(year) == 2 {
		year = "20" + year
	}
	if len(year) < len(day) {
		year, day = day, year
	}
	if len(month) == 1 {
		month = "0" + month
	}
	if len(day) == 1 {
		day = "0" + day
	}
	return fmt.Sprintf("%s-%s-%s", year, month, day)
}

func parseAmount(s string) int {
	cleaned := strings.TrimLeft(s, "+-")
	cleaned = strings.Map(func(r rune) rune {
		if r >= '0' && r <= '9' || r == '.' {
			return r
		}
		return -1
	}, cleaned)

	var f float64
	fmt.Sscanf(cleaned, "%f", &f)
	return int(math.Round(math.Abs(f)))
}

func GenerateImportHash(userID, bankName, date string, amount int, direction, normDesc string) string {
	input := fmt.Sprintf("%s|%s|%s|%d|%s|%s",
		userID, strings.ToUpper(strings.TrimSpace(bankName)),
		date, amount, direction, strings.ToUpper(strings.TrimSpace(normDesc)))
	h := sha256.Sum256([]byte(input))
	return hex.EncodeToString(h[:])
}

func containsAny(s []string, substrs ...string) bool {
	for _, v := range s {
		for _, sub := range substrs {
			if strings.Contains(v, sub) {
				return true
			}
		}
	}
	return false
}

func indexOfAny(s []string, substrs ...string) int {
	for i, v := range s {
		for _, sub := range substrs {
			if strings.Contains(v, sub) {
				return i
			}
		}
	}
	return -1
}
