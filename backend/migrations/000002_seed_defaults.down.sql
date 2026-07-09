DROP INDEX IF EXISTS idx_transactions_user_date;
DROP INDEX IF EXISTS idx_transactions_user_hash;
DROP INDEX IF EXISTS idx_budgets_user_month;
DROP INDEX IF EXISTS idx_categories_user;
DROP INDEX IF EXISTS idx_accounts_user;
DROP INDEX IF EXISTS idx_recurring_next;
DROP INDEX IF EXISTS idx_sessions_user;
DROP INDEX IF EXISTS idx_sessions_expires;
DROP INDEX IF EXISTS idx_audit_user;

DELETE FROM categories WHERE is_custom = false;
