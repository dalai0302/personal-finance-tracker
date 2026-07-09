package middleware

import (
	"net/http"
	"sync"
	"time"

	"github.com/oceanmnn/personal-finance-tracker/internal/model"
)

type visitor struct {
	count    int
	lastSeen time.Time
}

type rateLimiter struct {
	mu       sync.Mutex
	visitors map[string]*visitor
	limit    int
	window   time.Duration
}

var (
	limitersMu sync.Mutex
	limiters   = make(map[string]*rateLimiter)
	cleanup    sync.Once
)

func getRateLimiter(name string, limit int, windowMin int) *rateLimiter {
	limitersMu.Lock()
	defer limitersMu.Unlock()

	key := name
	if rl, ok := limiters[key]; ok {
		return rl
	}

	rl := &rateLimiter{
		visitors: make(map[string]*visitor),
		limit:    limit,
		window:   time.Duration(windowMin) * time.Minute,
	}
	limiters[key] = rl

	cleanup.Do(func() {
		go func() {
			for {
				time.Sleep(5 * time.Minute)
				limitersMu.Lock()
				for _, l := range limiters {
					l.mu.Lock()
					for ip, v := range l.visitors {
						if time.Since(v.lastSeen) > l.window*2 {
							delete(l.visitors, ip)
						}
					}
					l.mu.Unlock()
				}
				limitersMu.Unlock()
			}
		}()
	})

	return rl
}

func RateLimit(limit int, windowMin int) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			rl := getRateLimiter(r.URL.Path, limit, windowMin)
			ip := r.RemoteAddr

			rl.mu.Lock()
			v, exists := rl.visitors[ip]
			if !exists {
				rl.visitors[ip] = &visitor{count: 1, lastSeen: time.Now()}
				rl.mu.Unlock()
				next.ServeHTTP(w, r)
				return
			}

			if time.Since(v.lastSeen) > rl.window {
				v.count = 1
				v.lastSeen = time.Now()
				rl.mu.Unlock()
				next.ServeHTTP(w, r)
				return
			}

			v.count++
			v.lastSeen = time.Now()
			if v.count > rl.limit {
				rl.mu.Unlock()
				writeError(w, http.StatusTooManyRequests, model.ErrRateLimited, "Хэт олон хүсэлт илгээсэн байна. Түр хүлээнэ үү.")
				return
			}
			rl.mu.Unlock()
			next.ServeHTTP(w, r)
		})
	}
}
