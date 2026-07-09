package service

import (
	"bytes"
	"context"
	"fmt"

	"github.com/oceanmnn/personal-finance-tracker/internal/model"
	"github.com/oceanmnn/personal-finance-tracker/internal/repository"
)

type ExportService struct {
	repo *repository.Repository
}

func (s *ExportService) CSV(ctx context.Context, userID string) ([]byte, error) {
	result, err := s.repo.Transaction.List(ctx, userID, model.TransactionListParams{
		Limit: 10000,
	})
	if err != nil {
		return nil, model.NewAppErrorWrapped(model.ErrInternal, "Гүйлгээ авахад алдаа гарлаа.", err)
	}

	var buf bytes.Buffer
	buf.WriteString("\xEF\xBB\xBF") // BOM for UTF-8
	buf.WriteString("Огноо,Утга,Ангилал,Чиглэл,Дүн,Данс,Тэмдэглэл\n")

	for _, tx := range result.Transactions {
		note := ""
		if tx.Note != nil {
			note = *tx.Note
		}
		line := fmt.Sprintf(`"%s","%s","%s","%s",%d,"%s","%s"`+"\n",
			tx.OccurredAt.Format("2006-01-02"),
			tx.Description,
			tx.Category,
			tx.Direction,
			tx.Amount,
			tx.Account,
			note,
		)
		buf.WriteString(line)
	}

	return buf.Bytes(), nil
}
