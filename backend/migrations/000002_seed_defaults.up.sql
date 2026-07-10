CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions(user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_user_hash ON transactions(user_id, external_hash);
CREATE INDEX IF NOT EXISTS idx_budgets_user_month ON budgets(user_id, month);
CREATE INDEX IF NOT EXISTS idx_categories_user ON categories(user_id);
CREATE INDEX IF NOT EXISTS idx_accounts_user ON accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_recurring_next ON recurring_transactions(next_date);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);

INSERT INTO categories (id, name, type, is_custom, user_id) VALUES
    (gen_random_uuid(), 'Хоол', 'expense', false, NULL),
    (gen_random_uuid(), 'Хүнс', 'expense', false, NULL),
    (gen_random_uuid(), 'Тээвэр', 'expense', false, NULL),
    (gen_random_uuid(), 'Утас / Интернэт', 'expense', false, NULL),
    (gen_random_uuid(), 'Түрээс', 'expense', false, NULL),
    (gen_random_uuid(), 'Зээл', 'expense', false, NULL),
    (gen_random_uuid(), 'Энтертайнмент', 'expense', false, NULL),
    (gen_random_uuid(), 'Эрүүл мэнд', 'expense', false, NULL),
    (gen_random_uuid(), 'Хувцас', 'expense', false, NULL),
    (gen_random_uuid(), 'Боловсрол', 'expense', false, NULL),
    (gen_random_uuid(), 'Бусад', 'expense', false, NULL),
    (gen_random_uuid(), 'Цалин', 'income', false, NULL),
    (gen_random_uuid(), 'Бонус', 'income', false, NULL),
    (gen_random_uuid(), 'Бэлэг', 'income', false, NULL),
    (gen_random_uuid(), 'НӨАТ буцаалт', 'income', false, NULL),
    (gen_random_uuid(), 'Бусад орлого', 'income', false, NULL)
ON CONFLICT DO NOTHING;
