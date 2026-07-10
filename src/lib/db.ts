import crypto from "crypto";
import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const DB_PATH = process.env.VERCEL
  ? path.join("/tmp", "app.db")
  : path.join(process.cwd(), "app.db");

let db: Database.Database;

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  created_at: string;
}

export interface CategoryRow {
  id: string;
  name: string;
  type: "income" | "expense";
  is_custom: number;
  user_id: string | null;
}

export interface BudgetRow {
  id: string;
  user_id: string;
  category: string;
  category_id: string | null;
  month: string | null;
  limit_amount: number;
  created_at: string | null;
}

export interface TransactionRow {
  id: string;
  user_id: string;
  description: string;
  normalized_description: string;
  amount: number;
  direction: "income" | "expense" | "transfer";
  category: string;
  occurred_at: string;
  account: string;
  note: string | null;
  external_hash: string;
  created_at: string;
}

export interface SavingsGoalRow {
  id: string;
  user_id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  deadline: string | null;
  created_at: string;
}

export interface AccountRow {
  id: string;
  user_id: string;
  name: string;
  type: string;
  balance: number;
  currency: string;
  created_at: string;
}

export interface RecurringTransactionRow {
  id: string;
  user_id: string;
  description: string;
  amount: number;
  direction: "income" | "expense" | "transfer";
  category: string;
  account: string;
  interval_value: number;
  interval_type: string;
  next_date: string;
  end_date: string | null;
  active: number;
  created_at: string;
}

export interface AuditLogRow {
  id: string;
  user_id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: string | null;
  created_at: string;
}

export function initDB(): void {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
      is_custom INTEGER NOT NULL DEFAULT 0,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      category_id TEXT,
      month TEXT,
      limit_amount INTEGER NOT NULL DEFAULT 0,
      created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      normalized_description TEXT DEFAULT '',
      amount INTEGER NOT NULL,
      direction TEXT NOT NULL CHECK(direction IN ('income', 'expense', 'transfer')),
      category TEXT DEFAULT '',
      occurred_at TEXT NOT NULL,
      account TEXT DEFAULT '',
      note TEXT,
      external_hash TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS savings_goals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      target_amount INTEGER NOT NULL,
      current_amount INTEGER NOT NULL DEFAULT 0,
      deadline TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'checking',
      balance INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'MNT',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recurring_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      amount INTEGER NOT NULL,
      direction TEXT NOT NULL CHECK(direction IN ('income', 'expense', 'transfer')),
      category TEXT DEFAULT '',
      account TEXT DEFAULT '',
      interval_value INTEGER NOT NULL DEFAULT 1,
      interval_type TEXT NOT NULL DEFAULT 'monthly',
      next_date TEXT NOT NULL,
      end_date TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      metadata TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON transactions(user_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_occurred_at ON transactions(occurred_at);
    CREATE INDEX IF NOT EXISTS idx_transactions_external_hash ON transactions(external_hash);
    CREATE INDEX IF NOT EXISTS idx_budgets_user_month ON budgets(user_id, month);
    CREATE INDEX IF NOT EXISTS idx_categories_user_id ON categories(user_id);
    CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);
    CREATE INDEX IF NOT EXISTS idx_recurring_next_date ON recurring_transactions(next_date);
  `);
}

export function getDB(): Database.Database {
  return db;
}

// ── Users ──

export function findUserByEmail(email: string): UserRow | undefined {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(email.toLowerCase().trim()) as UserRow | undefined;
}

export function findUserById(id: string): UserRow | undefined {
  return db.prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow | undefined;
}

export function createUser(id: string, email: string, passwordHash: string): void {
  db.prepare("INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)").run(
    id, email.toLowerCase().trim(), passwordHash, new Date().toISOString()
  );
}

export function deleteUserAndData(userId: string): void {
  db.transaction(() => {
    db.prepare("DELETE FROM audit_logs WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM recurring_transactions WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM accounts WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM savings_goals WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM transactions WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM budgets WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM categories WHERE user_id = ? AND is_custom = 1").run(userId);
    db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  })();
}

// ── Categories ──

const DEFAULT_CATEGORIES = [
  { id: "def_exp_1", name: "Хоол", type: "expense" },
  { id: "def_exp_2", name: "Хүнс", type: "expense" },
  { id: "def_exp_3", name: "Тээвэр", type: "expense" },
  { id: "def_exp_4", name: "Утас / Интернэт", type: "expense" },
  { id: "def_exp_5", name: "Түрээс", type: "expense" },
  { id: "def_exp_6", name: "Зээл", type: "expense" },
  { id: "def_exp_7", name: "Энтертайнмент", type: "expense" },
  { id: "def_exp_8", name: "Эрүүл мэнд", type: "expense" },
  { id: "def_exp_9", name: "Хувцас", type: "expense" },
  { id: "def_exp_10", name: "Боловсрол", type: "expense" },
  { id: "def_exp_11", name: "Бусад", type: "expense" },
  { id: "def_inc_1", name: "Цалин", type: "income" },
  { id: "def_inc_2", name: "Бонус", type: "income" },
  { id: "def_inc_3", name: "Бэлэг", type: "income" },
  { id: "def_inc_4", name: "НӨАТ буцаалт", type: "income" },
  { id: "def_inc_5", name: "Бусад орлого", type: "income" },
];

export function ensureDefaultCategories(): void {
  const insert = db.prepare(
    "INSERT OR IGNORE INTO categories (id, name, type, is_custom, user_id) VALUES (?, ?, ?, 0, NULL)"
  );
  for (const cat of DEFAULT_CATEGORIES) {
    insert.run(cat.id, cat.name, cat.type);
  }
}

export function getCategories(userId: string): CategoryRow[] {
  return db.prepare(
    "SELECT * FROM categories WHERE user_id IS NULL OR user_id = ? ORDER BY type, name"
  ).all(userId) as CategoryRow[];
}

export function createCategory(id: string, name: string, type: "income" | "expense", userId: string): void {
  db.prepare(
    "INSERT INTO categories (id, name, type, is_custom, user_id) VALUES (?, ?, ?, 1, ?)"
  ).run(id, name.trim(), type, userId);
}

export function updateCategoryName(id: string, name: string): void {
  db.prepare("UPDATE categories SET name = ? WHERE id = ?").run(name.trim(), id);
}

export function deleteCategoryById(id: string): void {
  db.prepare("DELETE FROM categories WHERE id = ? AND is_custom = 1").run(id);
}

export function categoryExists(name: string, type: string, userId: string): boolean {
  const row = db.prepare(
    "SELECT 1 FROM categories WHERE LOWER(name) = LOWER(?) AND type = ? AND (user_id IS NULL OR user_id = ?) LIMIT 1"
  ).get(name.trim(), type, userId);
  return !!row;
}

export function categoryInUse(name: string, userId: string): boolean {
  const row = db.prepare(
    "SELECT 1 FROM transactions WHERE user_id = ? AND category = ? LIMIT 1"
  ).get(userId, name);
  return !!row;
}

// ── Budgets ──

export function getBudgets(userId: string, month?: string): BudgetRow[] {
  const currentMonth = month || new Date().toISOString().slice(0, 7);
  return db.prepare(
    "SELECT * FROM budgets WHERE user_id = ? AND month = ?"
  ).all(userId, currentMonth) as BudgetRow[];
}

export function upsertBudget(budget: {
  id: string;
  userId: string;
  category: string;
  categoryId: string;
  month: string;
  limitAmount: number;
}): BudgetRow {
  const existing = db.prepare(
    "SELECT * FROM budgets WHERE user_id = ? AND category_id = ? AND month = ?"
  ).get(budget.userId, budget.categoryId, budget.month) as BudgetRow | undefined;

  if (existing) {
    db.prepare("UPDATE budgets SET limit_amount = ?, category = ? WHERE id = ?").run(
      budget.limitAmount, budget.category, existing.id
    );
    return { ...existing, limit_amount: budget.limitAmount, category: budget.category };
  }

  db.prepare(
    "INSERT INTO budgets (id, user_id, category, category_id, month, limit_amount, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(budget.id, budget.userId, budget.category, budget.categoryId, budget.month, budget.limitAmount, new Date().toISOString());

  return {
    id: budget.id,
    user_id: budget.userId,
    category: budget.category,
    category_id: budget.categoryId,
    month: budget.month,
    limit_amount: budget.limitAmount,
    created_at: new Date().toISOString(),
  };
}

export function deleteBudgetsByCategory(userId: string, category: string): void {
  db.prepare("DELETE FROM budgets WHERE user_id = ? AND category = ?").run(userId, category);
}

// ── Transactions ──

export function getTransactions(
  userId: string,
  opts: { from?: string; to?: string; page?: number; limit?: number } = {}
): { transactions: TransactionRow[]; pagination: { page: number; limit: number; total: number; totalPages: number } } {
  const pageNum = Math.max(1, opts.page || 1);
  const pageSize = Math.min(100, Math.max(1, opts.limit || 50));

  let where = "WHERE user_id = ?";
  const params: any[] = [userId];

  if (opts.from) {
    where += " AND occurred_at >= ?";
    params.push(opts.from);
  }
  if (opts.to) {
    where += " AND occurred_at <= ?";
    params.push(opts.to);
  }

  const total = (db.prepare(`SELECT COUNT(*) as count FROM transactions ${where}`).get(...params) as any).count;
  const totalPages = Math.ceil(total / pageSize);
  const offset = (pageNum - 1) * pageSize;

  const transactions = db.prepare(
    `SELECT * FROM transactions ${where} ORDER BY occurred_at DESC, created_at DESC LIMIT ? OFFSET ?`
  ).all(...params, pageSize, offset) as TransactionRow[];

  return { transactions, pagination: { page: pageNum, limit: pageSize, total, totalPages } };
}

export function getTransaction(id: string, userId: string): TransactionRow | undefined {
  return db.prepare("SELECT * FROM transactions WHERE id = ? AND user_id = ?").get(id, userId) as TransactionRow | undefined;
}

export function createTransaction(tx: TransactionRow): void {
  db.prepare(
    `INSERT INTO transactions (id, user_id, description, normalized_description, amount, direction, category, occurred_at, account, note, external_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(tx.id, tx.user_id, tx.description, tx.normalized_description, tx.amount, tx.direction, tx.category, tx.occurred_at, tx.account, tx.note, tx.external_hash, tx.created_at);
}

export function updateTransactionById(id: string, userId: string, updates: Partial<TransactionRow>): void {
  const fields: string[] = [];
  const params: any[] = [];

  for (const [key, value] of Object.entries(updates)) {
    if (value !== undefined && key !== "id" && key !== "user_id") {
      fields.push(`${key} = ?`);
      params.push(value);
    }
  }

  if (fields.length === 0) return;
  params.push(id, userId);
  db.prepare(`UPDATE transactions SET ${fields.join(", ")} WHERE id = ? AND user_id = ?`).run(...params);
}

export function deleteTransactionById(id: string, userId: string): boolean {
  const result = db.prepare("DELETE FROM transactions WHERE id = ? AND user_id = ?").run(id, userId);
  return result.changes > 0;
}

export function getTransactionHashes(userId: string): Set<string> {
  const rows = db.prepare("SELECT external_hash FROM transactions WHERE user_id = ?").all(userId) as Pick<TransactionRow, "external_hash">[];
  return new Set(rows.map(r => r.external_hash));
}

// ── Savings Goals ──

export function getSavingsGoals(userId: string): SavingsGoalRow[] {
  return db.prepare("SELECT * FROM savings_goals WHERE user_id = ? ORDER BY created_at DESC").all(userId) as SavingsGoalRow[];
}

export function createSavingsGoal(goal: SavingsGoalRow): void {
  db.prepare(
    "INSERT INTO savings_goals (id, user_id, title, target_amount, current_amount, deadline, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(goal.id, goal.user_id, goal.title, goal.target_amount, goal.current_amount, goal.deadline, goal.created_at);
}

export function updateSavingsGoalById(id: string, userId: string, updates: Partial<SavingsGoalRow>): SavingsGoalRow | undefined {
  const fields: string[] = [];
  const params: any[] = [];

  for (const [key, value] of Object.entries(updates)) {
    if (value !== undefined && key !== "id" && key !== "user_id") {
      fields.push(`${key} = ?`);
      params.push(value);
    }
  }

  if (fields.length === 0) return undefined;
  params.push(id, userId);
  db.prepare(`UPDATE savings_goals SET ${fields.join(", ")} WHERE id = ? AND user_id = ?`).run(...params);
  return getSavingsGoalById(id, userId);
}

export function getSavingsGoalById(id: string, userId: string): SavingsGoalRow | undefined {
  return db.prepare("SELECT * FROM savings_goals WHERE id = ? AND user_id = ?").get(id, userId) as SavingsGoalRow | undefined;
}

export function deleteSavingsGoalById(id: string, userId: string): boolean {
  const result = db.prepare("DELETE FROM savings_goals WHERE id = ? AND user_id = ?").run(id, userId);
  return result.changes > 0;
}

// ── Accounts ──

export function getAccounts(userId: string): AccountRow[] {
  return db.prepare("SELECT * FROM accounts WHERE user_id = ? ORDER BY created_at ASC").all(userId) as AccountRow[];
}

export function createAccount(account: AccountRow): void {
  db.prepare(
    "INSERT INTO accounts (id, user_id, name, type, balance, currency, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(account.id, account.user_id, account.name, account.type, account.balance, account.currency, account.created_at);
}

export function updateAccountById(id: string, userId: string, updates: Partial<AccountRow>): AccountRow | undefined {
  const fields: string[] = [];
  const params: any[] = [];

  for (const [key, value] of Object.entries(updates)) {
    if (value !== undefined && key !== "id" && key !== "user_id") {
      fields.push(`${key} = ?`);
      params.push(value);
    }
  }

  if (fields.length === 0) return undefined;
  params.push(id, userId);
  db.prepare(`UPDATE accounts SET ${fields.join(", ")} WHERE id = ? AND user_id = ?`).run(...params);
  return getAccountById(id, userId);
}

export function getAccountById(id: string, userId: string): AccountRow | undefined {
  return db.prepare("SELECT * FROM accounts WHERE id = ? AND user_id = ?").get(id, userId) as AccountRow | undefined;
}

export function deleteAccountById(id: string, userId: string): boolean {
  const result = db.prepare("DELETE FROM accounts WHERE id = ? AND user_id = ?").run(id, userId);
  return result.changes > 0;
}

// ── Recurring Transactions ──

export function getRecurringTransactions(userId: string): RecurringTransactionRow[] {
  return db.prepare(
    "SELECT * FROM recurring_transactions WHERE user_id = ? ORDER BY next_date ASC"
  ).all(userId) as RecurringTransactionRow[];
}

export function createRecurringTransaction(rt: RecurringTransactionRow): void {
  db.prepare(
    "INSERT INTO recurring_transactions (id, user_id, description, amount, direction, category, account, interval_value, interval_type, next_date, end_date, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).run(rt.id, rt.user_id, rt.description, rt.amount, rt.direction, rt.category, rt.account, rt.interval_value, rt.interval_type, rt.next_date, rt.end_date, rt.active, rt.created_at);
}

export function updateRecurringTransactionById(id: string, userId: string, updates: Partial<RecurringTransactionRow>): RecurringTransactionRow | undefined {
  const fields: string[] = [];
  const params: any[] = [];

  for (const [key, value] of Object.entries(updates)) {
    if (value !== undefined && key !== "id" && key !== "user_id") {
      fields.push(`${key} = ?`);
      params.push(value);
    }
  }

  if (fields.length === 0) return undefined;
  params.push(id, userId);
  db.prepare(`UPDATE recurring_transactions SET ${fields.join(", ")} WHERE id = ? AND user_id = ?`).run(...params);
  return getRecurringTransactionById(id, userId);
}

export function getRecurringTransactionById(id: string, userId: string): RecurringTransactionRow | undefined {
  return db.prepare("SELECT * FROM recurring_transactions WHERE id = ? AND user_id = ?").get(id, userId) as RecurringTransactionRow | undefined;
}

export function deleteRecurringTransactionById(id: string, userId: string): boolean {
  const result = db.prepare("DELETE FROM recurring_transactions WHERE id = ? AND user_id = ?").run(id, userId);
  return result.changes > 0;
}

export function getDueRecurringTransactions(): RecurringTransactionRow[] {
  const today = new Date().toISOString().slice(0, 10);
  return db.prepare(
    "SELECT * FROM recurring_transactions WHERE active = 1 AND next_date <= ? AND (end_date IS NULL OR end_date >= ?)"
  ).all(today, today) as RecurringTransactionRow[];
}

export function advanceRecurringDate(id: string, nextDate: string): void {
  db.prepare("UPDATE recurring_transactions SET next_date = ? WHERE id = ?").run(nextDate, id);
}

export function calculateNextDate(currentDate: string, intervalValue: number, intervalType: string): string {
  const date = new Date(currentDate + "T00:00:00");
  switch (intervalType) {
    case "daily": date.setDate(date.getDate() + intervalValue); break;
    case "weekly": date.setDate(date.getDate() + 7 * intervalValue); break;
    case "biweekly": date.setDate(date.getDate() + 14 * intervalValue); break;
    case "monthly": date.setMonth(date.getMonth() + intervalValue); break;
    case "quarterly": date.setMonth(date.getMonth() + 3 * intervalValue); break;
    case "yearly": date.setFullYear(date.getFullYear() + intervalValue); break;
  }
  return date.toISOString().slice(0, 10);
}

export function processRecurringTransactions(): number {
  const due = getDueRecurringTransactions();
  let count = 0;

  for (const rt of due) {
    if (rt.end_date && rt.next_date > rt.end_date) {
      db.prepare("UPDATE recurring_transactions SET active = 0 WHERE id = ?").run(rt.id);
      continue;
    }

    db.transaction(() => {
      const tx: TransactionRow = {
        id: "tx_" + crypto.randomUUID(),
        user_id: rt.user_id,
        description: rt.description,
        normalized_description: rt.description.toUpperCase(),
        amount: rt.amount,
        direction: rt.direction,
        category: rt.category || "",
        occurred_at: rt.next_date,
        account: rt.account || "Автомат",
        note: null,
        external_hash: `recurring_${rt.id}_${rt.next_date}`,
        created_at: new Date().toISOString(),
      };

      createTransaction(tx);
      const nextDate = calculateNextDate(rt.next_date, rt.interval_value, rt.interval_type);
      advanceRecurringDate(rt.id, nextDate);
    })();

    count++;
  }

  return count;
}

// ── Audit Logs ──

export function createAuditLog(userId: string, action: string, entityType: string, entityId?: string, metadata?: any): void {
  db.prepare(
    "INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, metadata, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(
    "audit_" + crypto.randomUUID(),
    userId,
    action,
    entityType,
    entityId || null,
    metadata ? JSON.stringify(metadata) : null,
    new Date().toISOString()
  );
}
