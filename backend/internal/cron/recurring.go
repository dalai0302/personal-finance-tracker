package cron

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/robfig/cron/v3"

	"github.com/oceanmnn/personal-finance-tracker/internal/service"
)

func StartRecurringProcessor(ctx context.Context, svc *service.RecurringService, intervalMinutes int) {
	if intervalMinutes <= 0 {
		intervalMinutes = 60
	}

	c := cron.New(cron.WithSeconds())

	// Run every N minutes
	spec := fmt.Sprintf("@every %dm", intervalMinutes)
	c.AddFunc(spec, func() {
		count, err := svc.ProcessDue(context.Background())
		if err != nil {
			slog.Error("recurring processing error", "error", err)
			return
		}
		if count > 0 {
			slog.Info("processed recurring transactions", "count", count)
		}
	})

	c.Start()

	<-ctx.Done()
	c.Stop()
}
