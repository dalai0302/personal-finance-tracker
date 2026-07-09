import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import bcrypt from "bcrypt";
import { GoogleGenAI } from "@google/genai";
import * as XLSX from "xlsx";
import dotenv from "dotenv";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import {
  initDB, ensureDefaultCategories,
  findUserByEmail, findUserById, createUser, deleteUserAndData,
  getCategories, createCategory, updateCategoryName, deleteCategoryById,
  categoryExists, categoryInUse, deleteBudgetsByCategory,
  getBudgets, upsertBudget,
  getTransactions, getTransaction, createTransaction, updateTransactionById, deleteTransactionById,
  getTransactionHashes,
  getSavingsGoals, createSavingsGoal, updateSavingsGoalById, deleteSavingsGoalById,
  getAccounts, createAccount, updateAccountById, deleteAccountById,
  getRecurringTransactions, createRecurringTransaction, updateRecurringTransactionById,
  deleteRecurringTransactionById, processRecurringTransactions, calculateNextDate,
  createAuditLog,
} from "./src/lib/db.js";

dotenv.config({ path: ".env.local" });

export const app = express();
const PORT = 3000;

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.CORS_ORIGIN || ["http://localhost:3000", "http://localhost:5173"], credentials: true }));
app.use(express.json({ limit: "5mb" }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 10,
  message: { error: "Хэт олон хүсэлт илгээсэн байна. 15 минут хүлээнэ үү." },
  standardHeaders: true, legacyHeaders: false,
});
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);

initDB();
ensureDefaultCategories();

setInterval(() => {
  try {
    const count = processRecurringTransactions();
    if (count > 0) console.log(`Processed ${count} recurring transaction(s)`);
  } catch (err) {
    console.error("Recurring processing error:", err);
  }
}, 60 * 60 * 1000);

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    })
  : null;

function requireGemini(res: express.Response): GoogleGenAI | null {
  if (!ai) {
    res.status(503).json({ error: "AI feature is unavailable because GEMINI_API_KEY is not configured." });
    return null;
  }
  return ai;
}

const SESSION_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;
interface SessionEntry { userId: string; expiresAt: number; }
const sessions = new Map<string, SessionEntry>();

function cleanExpiredSessions() {
  const now = Date.now();
  for (const [token, entry] of sessions) {
    if (entry.expiresAt < now) sessions.delete(token);
  }
}
setInterval(cleanExpiredSessions, 60 * 60 * 1000);

function createSession(userId: string): string {
  const token = "token_" + crypto.randomBytes(32).toString("hex");
  sessions.set(token, { userId, expiresAt: Date.now() + SESSION_EXPIRY_MS });
  return token;
}

function getSessionUserId(token: string): string | undefined {
  const entry = sessions.get(token);
  if (!entry) return undefined;
  if (entry.expiresAt < Date.now()) { sessions.delete(token); return undefined; }
  return entry.userId;
}

function authenticateToken(req: express.Request, res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) return res.status(401).json({ error: "Эрх байхгүй байна. Нэвтрэнэ үү." });
  const userId = getSessionUserId(token);
  if (!userId) return res.status(403).json({ error: "Хүчин төгөлдөр бус эрх байна. Дахин нэвтрэнэ үү." });
  req.userId = userId;
  next();
}

const authRegisterSchema = z.object({
  email: z.string().email("Зөв и-мэйл хаяг оруулна уу.").max(255),
  password: z.string().min(6, "Нууц үг 6-аас дээш тэмдэгттэй байх ёстой.").max(128),
});
const authLoginSchema = z.object({
  email: z.string().email("Зөв и-мэйл хаяг оруулна уу."),
  password: z.string().min(1, "Нууц үгээ оруулна уу."),
});
const createCategorySchema = z.object({
  name: z.string().min(1, "Ангиллын нэр оруулна уу.").max(50).trim(),
  type: z.enum(["income", "expense"]),
});

// ── Auth ──

app.post("/api/auth/register", async (req, res) => {
  try {
    const parsed = authRegisterSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const { email, password } = parsed.data;

    if (findUserByEmail(email)) return res.status(400).json({ error: "Бүртгэлтэй хэрэглэгч байна." });

    const userId = "user_" + crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 12);
    createUser(userId, email, passwordHash);

    const token = createSession(userId);
    res.json({ token, user: { id: userId, email: email.toLowerCase().trim() } });
  } catch (error: any) {
    res.status(500).json({ error: "Бүртгэх үед алдаа гарлаа. " + error.message });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const parsed = authLoginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const { email, password } = parsed.data;

    const user = findUserByEmail(email);
    if (!user) return res.status(400).json({ error: "Имэйл эсвэл нууц үг буруу байна." });

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) return res.status(400).json({ error: "Имэйл эсвэл нууц үг буруу байна." });

    const token = createSession(user.id);
    res.json({ token, user: { id: user.id, email: user.email } });
  } catch (error: any) {
    res.status(500).json({ error: "Нэвтрэх явцад алдаа гарлаа." });
  }
});

app.post("/api/auth/logout", (req, res) => {
  const token = req.headers["authorization"]?.split(" ")[1];
  if (token) sessions.delete(token);
  res.json({ success: true });
});

app.get("/api/auth/me", (req, res) => {
  try {
    const token = req.headers["authorization"]?.split(" ")[1];
    if (!token) return res.json({ user: null });
    const userId = getSessionUserId(token);
    if (!userId) return res.json({ user: null });
    const user = findUserById(userId);
    res.json({ user: user ? { id: user.id, email: user.email } : null });
  } catch {
    res.json({ user: null });
  }
});

app.delete("/api/auth/profile", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    createAuditLog(userId, "delete_all_data", "user", userId);
    deleteUserAndData(userId);
    for (const [t, entry] of sessions) {
      if (entry.userId === userId) sessions.delete(t);
    }
    res.json({ success: true, message: "Бүх өгөгдлийг амжилттай устгалаа." });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── Categories ──

app.get("/api/categories", authenticateToken, (req, res) => {
  try {
    res.json(getCategories(req.userId!));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/categories", authenticateToken, (req, res) => {
  try {
    const parsed = createCategorySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const { name, type } = parsed.data;
    const userId = req.userId!;

    if (categoryExists(name, type, userId)) {
      return res.status(400).json({ error: "Ийм нэртэй ангилал аль хэдийн бүртгэгдсэн байна." });
    }

    const id = "cat_user_" + crypto.randomUUID();
    createCategory(id, name, type, userId);
    const cat = { id, name, type, isCustom: true, userId };
    res.json(cat);
  } catch (err: any) {
    res.status(500).json({ error: "Алдаа гарлаа: " + err.message });
  }
});

app.put("/api/categories/:id", authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const { name } = req.body;
    if (!name || name.trim() === "") return res.status(400).json({ error: "Ангиллын нэр хэрэгтэй." });
    updateCategoryName(id, name.trim());
    res.json({ id, name: name.trim() });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/categories/:id", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    const { id } = req.params;
    const allCats = getCategories(userId);
    const cat = allCats.find(c => c.id === id);
    if (!cat) return res.status(404).json({ error: "Ангилал олдсонгүй." });
    if (cat.user_id !== userId) return res.status(403).json({ error: "Зөвхөн өөрийн үүсгэсэн дэд ангиллыг устгах боломжтой." });
    if (categoryInUse(cat.name, userId)) return res.status(400).json({ error: "Уг ангиллыг гүйлгээнд ашигласан байгаа тул устгах боломжгүй." });
    deleteCategoryById(id);
    deleteBudgetsByCategory(userId, cat.name);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── Budgets ──

app.get("/api/budgets", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    const { month } = req.query;
    const currentMonth = month ? String(month) : new Date().toISOString().slice(0, 7);
    const budgets = getBudgets(userId, currentMonth);

    const allCats = getCategories(userId).filter(c => c.type === "expense");
    const complete = allCats.map(cat => {
      const existing = budgets.find(b => b.category === cat.name);
      return existing || {
        id: `budget_auto_${cat.id}`, user_id: userId, category: cat.name,
        category_id: cat.id, month: currentMonth, limit_amount: 300000, created_at: null,
      };
    });

    res.json(complete);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/budgets", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    const { category, limit, categoryId, limitAmount, month } = req.body;
    const targetMonth = month || new Date().toISOString().slice(0, 7);
    const cleanLimit = Math.round(Number(limitAmount !== undefined ? limitAmount : limit));
    if (isNaN(cleanLimit) || cleanLimit < 0) return res.status(400).json({ error: "Буруу дүн орсон байна." });

    const allCats = getCategories(userId);
    let targetCategoryName = category || "";
    let targetCategoryId = categoryId || "";
    if (targetCategoryId) {
      const matched = allCats.find(c => c.id === targetCategoryId);
      if (matched) targetCategoryName = matched.name;
    } else if (targetCategoryName) {
      const matched = allCats.find(c => c.name.toLowerCase() === targetCategoryName.toLowerCase());
      targetCategoryId = matched ? matched.id : "def_exp_11";
    }
    if (!targetCategoryName) return res.status(400).json({ error: "Буруу ангилал байна." });

    const result = upsertBudget({
      id: "b_" + crypto.randomUUID(),
      userId, category: targetCategoryName,
      categoryId: targetCategoryId, month: targetMonth,
      limitAmount: cleanLimit,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── Savings Goals ──

app.get("/api/savings-goals", authenticateToken, (req, res) => {
  try { res.json(getSavingsGoals(req.userId!)); } catch (err: any) { res.status(500).json({ error: err.message }); }
});

app.post("/api/savings-goals", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    const { title, targetAmount, currentAmount = 0, deadline } = req.body;
    if (!title || title.trim() === "") return res.status(400).json({ error: "Зорилгын нэрийг оруулна уу." });
    const target = Math.round(Number(targetAmount));
    if (isNaN(target) || target <= 0) return res.status(400).json({ error: "Зорилтот дүн 0-ээс их байх ёстой." });
    const goal = {
      id: "sg_" + crypto.randomUUID(), user_id: userId, title: title.trim(),
      target_amount: target, current_amount: Math.round(Number(currentAmount)) || 0,
      deadline: deadline || null, created_at: new Date().toISOString(),
    };
    createSavingsGoal(goal);
    res.status(201).json(goal);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

app.patch("/api/savings-goals/:id", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    const { id } = req.params;
    const { title, targetAmount, currentAmount, deadline } = req.body;
    const updated = updateSavingsGoalById(id, userId, {
      ...(title !== undefined && { title: title.trim() }),
      ...(targetAmount !== undefined && { target_amount: Math.round(Number(targetAmount)) }),
      ...(currentAmount !== undefined && { current_amount: Math.round(Number(currentAmount)) }),
      ...(deadline !== undefined && { deadline }),
    });
    if (!updated) return res.status(404).json({ error: "Хуримтлалын зорилго олдсонгүй." });
    res.json(updated);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

app.delete("/api/savings-goals/:id", authenticateToken, (req, res) => {
  try {
    if (!deleteSavingsGoalById(req.params.id, req.userId!)) {
      return res.status(404).json({ error: "Хуримтлалын зорилго олдсонгүй." });
    }
    res.json({ success: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── Accounts ──

app.get("/api/accounts", authenticateToken, (req, res) => {
  try { res.json(getAccounts(req.userId!)); } catch (err: any) { res.status(500).json({ error: err.message }); }
});

app.post("/api/accounts", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    const { name, type = "checking", balance = 0, currency = "MNT" } = req.body;
    if (!name || name.trim() === "") return res.status(400).json({ error: "Дансны нэр оруулна уу." });
    const account = {
      id: "acc_" + crypto.randomUUID(), user_id: userId, name: name.trim(),
      type, balance: Math.round(Number(balance)) || 0, currency,
      created_at: new Date().toISOString(),
    };
    createAccount(account);
    res.status(201).json(account);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

app.patch("/api/accounts/:id", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    const { id } = req.params;
    const updates: any = {};
    if (req.body.name !== undefined) updates.name = req.body.name.trim();
    if (req.body.type !== undefined) updates.type = req.body.type;
    if (req.body.balance !== undefined) updates.balance = Math.round(Number(req.body.balance));
    if (req.body.currency !== undefined) updates.currency = req.body.currency;
    const updated = updateAccountById(id, userId, updates);
    if (!updated) return res.status(404).json({ error: "Данс олдсонгүй." });
    res.json(updated);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

app.delete("/api/accounts/:id", authenticateToken, (req, res) => {
  try {
    if (!deleteAccountById(req.params.id, req.userId!)) {
      return res.status(404).json({ error: "Данс олдсонгүй." });
    }
    res.json({ success: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── Recurring Transactions ──

app.get("/api/recurring-transactions", authenticateToken, (req, res) => {
  try { res.json(getRecurringTransactions(req.userId!)); } catch (err: any) { res.status(500).json({ error: err.message }); }
});

app.post("/api/recurring-transactions", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    const { description, amount, direction, category, account, intervalValue, intervalType, nextDate, endDate } = req.body;
    if (!description || !amount || !nextDate || !intervalType) {
      return res.status(400).json({ error: "Шаардлагатай талбарууд дутуу байна." });
    }
    const rt = {
      id: "rec_" + crypto.randomUUID(), user_id: userId,
      description: description.trim(), amount: Math.round(Number(amount)),
      direction: direction || "expense", category: category || "",
      account: account || "", interval_value: intervalValue || 1,
      interval_type: intervalType, next_date: nextDate,
      end_date: endDate || null, active: 1, created_at: new Date().toISOString(),
    };
    createRecurringTransaction(rt);
    res.status(201).json(rt);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

app.patch("/api/recurring-transactions/:id", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    const { id } = req.params;
    const updates: any = {};
    if (req.body.description !== undefined) updates.description = req.body.description.trim();
    if (req.body.amount !== undefined) updates.amount = Math.round(Number(req.body.amount));
    if (req.body.direction !== undefined) updates.direction = req.body.direction;
    if (req.body.category !== undefined) updates.category = req.body.category;
    if (req.body.account !== undefined) updates.account = req.body.account;
    if (req.body.intervalValue !== undefined) updates.interval_value = req.body.intervalValue;
    if (req.body.intervalType !== undefined) updates.interval_type = req.body.intervalType;
    if (req.body.nextDate !== undefined) updates.next_date = req.body.nextDate;
    if (req.body.endDate !== undefined) updates.end_date = req.body.endDate;
    if (req.body.active !== undefined) updates.active = req.body.active ? 1 : 0;
    const updated = updateRecurringTransactionById(id, userId, updates);
    if (!updated) return res.status(404).json({ error: "Давтагдах гүйлгээ олдсонгүй." });
    res.json(updated);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

app.delete("/api/recurring-transactions/:id", authenticateToken, (req, res) => {
  try {
    if (!deleteRecurringTransactionById(req.params.id, req.userId!)) {
      return res.status(404).json({ error: "Давтагдах гүйлгээ олдсонгүй." });
    }
    res.json({ success: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── Insights ──

app.get("/api/insights/monthly", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    const { month } = req.query;
    const currentMonth = month ? String(month) : new Date().toISOString().slice(0, 7);

    const { transactions: userTx } = getTransactions(userId, { from: currentMonth + "-01", limit: 10000 });

    let totalIncome = 0, totalExpense = 0;
    const categoryTotals: Record<string, number> = {};
    for (const tx of userTx) {
      if (tx.direction === "income") totalIncome += tx.amount;
      else if (tx.direction === "expense") {
        totalExpense += tx.amount;
        const cat = tx.category || "Бусад";
        categoryTotals[cat] = (categoryTotals[cat] || 0) + tx.amount;
      }
    }

    const monthlyBudgets = getBudgets(userId, currentMonth);
    const budgetUsed: Record<string, { limit: number; spent: number; percent: number }> = {};
    for (const b of monthlyBudgets) {
      const spent = userTx.filter(t => t.direction === "expense" && t.category === b.category)
        .reduce((sum, t) => sum + t.amount, 0);
      budgetUsed[b.category] = {
        limit: b.limit_amount,
        spent,
        percent: b.limit_amount > 0 ? Math.round((spent / b.limit_amount) * 100) : 0,
      };
    }

    res.json({ month: currentMonth, totalIncome, totalExpense, netBalance: totalIncome - totalExpense, categoryTotals, budgetUsed });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── Transactions ──

app.get("/api/transactions", authenticateToken, (req, res) => {
  try {
    const { from, to, page, limit } = req.query;
    const result = getTransactions(req.userId!, {
      from: from as string, to: to as string,
      page: page ? parseInt(page as string) : undefined,
      limit: limit ? parseInt(limit as string) : undefined,
    });
    res.json(result);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

const createTxSchema = z.object({
  amount: z.number().int().positive("Дүн 1-ээс их байх ёстой."),
  direction: z.enum(["income", "expense", "transfer"]),
  category: z.string().optional(),
  description: z.string().min(1, "Утга заавал шаардлагатай.").max(500).trim(),
  occurredAt: z.string().min(1, "Огноо заавал шаардлагатай."),
  account: z.string().optional(),
  note: z.string().max(1000).optional(),
});

app.post("/api/transactions", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    const parsed = createTxSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const { amount, direction, category, description, occurredAt, account, note } = parsed.data;
    if ((direction === 'income' || direction === 'expense') && (!category || category === "")) {
      return res.status(400).json({ error: "Уг чиглэлд ангилал заавал шаардлагатай." });
    }

    const normDesc = normalizeMerchant(description);
    const hash = generateHash(userId, "manual_" + crypto.randomUUID().slice(0, 8), occurredAt, amount, direction, normDesc);
    const tx = {
      id: "tx_" + crypto.randomUUID(), user_id: userId,
      description: description.trim(), normalized_description: normDesc,
      amount, direction: direction as 'income' | 'expense' | 'transfer',
      category: direction === 'transfer' ? 'Шилжүүлэг/Transfer' : category!,
      occurred_at: occurredAt,
      account: account ? account.trim() : "Карт / Бэлэн",
      note: note ? note.trim() : null,
      external_hash: hash,
      created_at: new Date().toISOString(),
    };
    createTransaction(tx);
    res.json(tx);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

const updateTxSchema = z.object({
  amount: z.number().int().positive().optional(),
  direction: z.enum(["income", "expense", "transfer"]).optional(),
  category: z.string().optional(),
  description: z.string().min(1).max(500).trim().optional(),
  occurredAt: z.string().optional(),
  account: z.string().optional(),
  note: z.string().max(1000).optional(),
});

app.patch("/api/transactions/:id", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    const { id } = req.params;
    const parsed = updateTxSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const existing = getTransaction(id, userId);
    if (!existing) return res.status(404).json({ error: "Гүйлгээ олдсонгүй." });

    const updates: any = {};
    if (parsed.data.description !== undefined) {
      updates.description = parsed.data.description.trim();
      updates.normalized_description = normalizeMerchant(parsed.data.description);
    }
    if (parsed.data.amount !== undefined) updates.amount = parsed.data.amount;
    if (parsed.data.direction !== undefined) updates.direction = parsed.data.direction;
    if (parsed.data.category !== undefined) updates.category = parsed.data.category;
    if (parsed.data.occurredAt !== undefined) updates.occurred_at = parsed.data.occurredAt;
    if (parsed.data.account !== undefined) updates.account = parsed.data.account.trim();
    if (parsed.data.note !== undefined) updates.note = parsed.data.note.trim();

    updateTransactionById(id, userId, updates);
    res.json(getTransaction(id, userId));
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

app.delete("/api/transactions/:id", authenticateToken, (req, res) => {
  try {
    if (!deleteTransactionById(req.params.id, req.userId!)) {
      return res.status(404).json({ error: "Гүйлгээ олдсонгүй." });
    }
    res.json({ success: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── Merchant Normalization ──

function normalizeMerchant(desc: string): string {
  const normUpper = desc.toUpperCase().trim();
  const check = (patterns: string[], result: string): string | null => {
    for (const p of patterns) {
      if (normUpper.includes(p.toUpperCase())) return result;
    }
    return null;
  };

  const rules: [string[], string][] = [
    [["CU MONGOLIA", "CU "], "CU"],
    [["GS25", "GS 25"], "GS25"],
    [["UBCAB", "UB CAB"], "UBCAB"],
    [["UNITEL", "ЮНИТЕЛ"], "UNITEL"],
    [["MOBICOM", "МОБИКОМ"], "MOBICOM"],
    [["SKYTEL", "SKITEL", "СКАЙТЕЛ"], "SKYTEL"],
    [["EMART", "ИМАРТ"], "EMART"],
    [["NOMIN", "НОМИН"], "NOMIN"],
    [["ORGIL", "ОРГИЛ"], "ORGIL"],
    [["KFC"], "KFC"],
    [["BURGER KING", "BURGERKING"], "BURGER KING"],
    [["QPAY", "КЬЮПЕЙ"], "QPAY"],
    [["EBARIMT", "ЭБАРИМТ"], "EBARIMT"],
  ];

  for (const [patterns, result] of rules) {
    const match = check(patterns, result);
    if (match) return match;
  }

  return desc
    .replace(/(POS PURCHASE|ГҮЙЛГЭЭ|ШИЛЖҮҮЛЭГ|CARD|IN|OUT|MNT|\d{2}\/\d{2}|\d{4}-\d{2}-\d{2}|POS\s*-\s*\d+|POS)/gi, "")
    .replace(/[^a-zA-Z0-9\sӨҮӨүа-яА-Яөү]/g, " ")
    .replace(/\s+/g, " ")
    .trim() || desc;
}

// ── Auto-Categorization Engine ──

interface CatSuggestionInput {
  description: string;
  normalizedDescription: string;
  direction: 'income' | 'expense' | 'transfer';
  userId: string;
}

function findCat(catName: string, catType: 'income' | 'expense', allCats: any[]): { id: string; name: string } {
  const matched = allCats.find(c => c.name.toLowerCase() === catName.toLowerCase() && c.type === catType);
  if (matched) return { id: matched.id, name: matched.name };
  const fallbackName = catType === 'income' ? 'Бусад орлого' : 'Бусад';
  const fallback = allCats.find(c => c.name === fallbackName && c.type === catType) || allCats.find(c => c.type === catType) || { id: "def_exp_11", name: "Бусад" };
  return { id: fallback.id, name: fallback.name };
}

function categorize(input: CatSuggestionInput, allTx: any[], allCats: any[]): {
  categoryName: string; categoryId: string; source: string; confidence: number; status: string;
} {
  const { description, normalizedDescription, direction, userId } = input;
  if (direction === 'transfer') {
    const fallback = findCat('Бусад', 'expense', allCats);
    return { categoryId: fallback.id, categoryName: fallback.name, source: 'rule', confidence: 1.0, status: 'ready' };
  }

  const normUpper = normalizedDescription.toUpperCase();
  const rawUpper = description.toUpperCase();

  const ruleMap: Record<string, [string[], string][]> = {
    expense: [
      [["CU ", "GS25", "GS 25"], "Хоол"],
      [["KFC", "BURGER KING", "BURGERKING"], "Хоол"],
      [["UBCAB", "TAXI", "ТАКСИ", "UB CAB"], "Тээвэр"],
      [["UNITEL", "MOBICOM", "SKYTEL", "SKITEL", "ЮНИТЕЛ", "МОБИКОМ", "СКАЙТЕЛ", "ИНТЕРНЭТ"], "Утас / Интернэт"],
      [["EMART", "NOMIN", "ORGIL", "НОМИН", "ОРГИЛ", "ИМАРТ", "СҮҮ", "ТАРХ"], "Хүнс"],
      [["ЗЭЭЛ", "ХҮҮ", "LOAN"], "Зээл"],
      [["ТҮРЭЭС", "RENT"], "Түрээс"],
      [["ЭМИЙН", "ЭМНЭЛЭГ", "PHARMACY", "HOSPITAL"], "Эрүүл мэнд"],
      [["СУРГУУЛЬ", "SCHOOL", "СУРГАЛТ"], "Боловсрол"],
    ],
    income: [
      [["НӨАТ", "BUCAALT", "EBARIMT", "ЭБАРИМТ"], "НӨАТ буцаалт"],
      [["ЦАЛИН", "SALARY", "WAGES", "ХӨЛС"], "Цалин"],
      [["БОНУС", "BONUS", "ШАГНАЛ"], "Бонус"],
      [["БЭЛЭГ", "БЭЛЭГЛЭВ", "GIFT"], "Бэлэг"],
    ],
  };

  const matchedRule = direction === 'expense' || direction === 'income'
    ? (ruleMap[direction] || []).find(([patterns]) => patterns.some(p => rawUpper.includes(p)))
    : undefined;

  if (matchedRule) {
    const cat = findCat(matchedRule[1], direction, allCats);
    return { categoryId: cat.id, categoryName: cat.name, source: 'rule', confidence: 1.0, status: 'ready' };
  }

  const historyTx = allTx.find(t =>
    t.user_id === userId && t.direction === direction &&
    t.normalized_description.toUpperCase() === normUpper
  );
  if (historyTx) {
    const cat = findCat(historyTx.category, direction, allCats);
    return { categoryId: cat.id, categoryName: cat.name, source: 'history', confidence: 0.85, status: 'ready' };
  }

  const fallbackName = direction === 'income' ? 'Бусад орлого' : 'Бусад';
  const cat = findCat(fallbackName, direction, allCats);
  return { categoryId: cat.id, categoryName: cat.name, source: "ai", confidence: 0.4, status: "needs_review" };
}

function generateHash(userId: string, bankName: string, occurredAt: string, amount: number, direction: string, normDesc: string): string {
  return crypto.createHash("sha256").update(`${userId}|${bankName.toUpperCase().trim()}|${occurredAt}|${amount}|${direction}|${normDesc.toUpperCase().trim()}`).digest("hex");
}

// ── Import / Export ──

function parseCSVLines(csvText: string): string[][] {
  const lines: string[][] = [];
  let row: string[] = [], inQuotes = false, currentVal = "";
  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i], nextChar = csvText[i + 1];
    if (char === '"') {
      if (inQuotes && nextChar === '"') { currentVal += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) { row.push(currentVal.trim()); currentVal = ""; }
    else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') i++;
      row.push(currentVal.trim()); lines.push(row); row = []; currentVal = "";
    } else currentVal += char;
  }
  if (currentVal || row.length > 0) { row.push(currentVal.trim()); lines.push(row); }
  return lines.filter(r => r.length > 1 || (r.length === 1 && r[0] !== ""));
}

app.post("/api/transactions/import-preview", authenticateToken, async (req, res) => {
  try {
    const userId = req.userId!;
    const { csvText, fileData, fileName, fileType, bankName = "Khan Bank" } = req.body;
    let csvTextToParse = "";
    let allTx: any[] = [];
    let allCats: any[] = [];

    try { allTx = getTransactions(userId, { limit: 10000 }).transactions; } catch {}
    try { allCats = getCategories(userId); } catch {}

    if (fileData) {
      const fileBuffer = Buffer.from(fileData, "base64");
      const normalizedFileName = (fileName || "").toLowerCase();

      if (normalizedFileName.endsWith(".pdf") || fileType === "application/pdf") {
        const gemini = requireGemini(res);
        if (!gemini) return;
        const response = await gemini.models.generateContent({
          model: "gemini-2.0-flash",
          contents: [{ inlineData: { data: fileData, mimeType: "application/pdf" } },
            `You are an expert Mongolian bank statement parser. Extract ALL transaction records from this statement.
Respond with a strict JSON format matching this schema:
{"transactions": [{"date": "YYYY-MM-DD", "description": "...", "amount": 12500, "direction": "income" or "expense"}]}
Return ONLY the raw JSON string.`],
          config: { responseMimeType: "application/json" }
        });
        if (!response.text) throw new Error("Gemini returned empty text.");
        const data = JSON.parse(response.text.trim());
        const rawItems = data.transactions || [];
        const existingHashes = getTransactionHashes(userId);
        let totalRows = 0, validRows = 0, duplicateRows = 0, invalidRows = 0, needsReviewRows = 0;
        const previewItems: any[] = [];

        for (const item of rawItems) {
          const parsedAmount = Math.round(Math.abs(Number(item.amount)));
          if (!item.date || !item.description || isNaN(parsedAmount) || parsedAmount <= 0) { invalidRows++; continue; }
          totalRows++;
          const normDesc = normalizeMerchant(item.description);
          const suggestion = categorize({ description: item.description, normalizedDescription: normDesc, direction: item.direction === "income" ? "income" : "expense", userId }, allTx, allCats);
          const hash = generateHash(userId, bankName, item.date, parsedAmount, item.direction, normDesc);
          const isDuplicate = existingHashes.has(hash);
          if (isDuplicate) duplicateRows++; else { validRows++; if (suggestion.confidence < 0.7) needsReviewRows++; }
          previewItems.push({
            key: `import_item_pdf_${crypto.randomUUID().slice(0, 5)}`,
            date: item.date, occurredAt: item.date, description: item.description,
            rawDescription: item.description, normalizedDescription: normDesc,
            normalizedMerchant: normDesc, amount: parsedAmount,
            direction: item.direction === "income" ? "income" : "expense",
            category: suggestion.categoryName, suggestedCategoryId: suggestion.categoryId,
            confidence: suggestion.confidence, source: suggestion.source,
            status: isDuplicate ? "duplicate" : suggestion.confidence < 0.7 ? "needs_review" : "ready",
            account: bankName, externalHash: hash, isDuplicate, isValid: true,
          });
        }
        return res.json({ summary: { totalRows, validRows, duplicateRows, invalidRows, needsReviewRows }, previewItems });
      } else if (normalizedFileName.endsWith(".xlsx") || normalizedFileName.endsWith(".xls")) {
        const workbook = XLSX.read(fileBuffer, { type: "buffer" });
        const ws = workbook.Sheets[workbook.SheetNames[0]];
        csvTextToParse = XLSX.utils.sheet_to_csv(ws);
      } else {
        csvTextToParse = fileBuffer.toString("utf-8");
      }
    } else {
      csvTextToParse = csvText;
    }

    if (!csvTextToParse || csvTextToParse.trim() === "") {
      return res.status(400).json({ error: "Файлын өгөгдөл хоосон байна." });
    }

    const rows = parseCSVLines(csvTextToParse);
    if (rows.length === 0) return res.status(400).json({ error: "Гүйлгээний мэдээлэл олдсонгүй." });

    let headerRowIndex = 0, headers: string[] = [];
    for (let i = 0; i < Math.min(5, rows.length); i++) {
      const row = rows[i].map(c => c.toLowerCase());
      if (row.some(cell => cell.includes("огноо") || cell.includes("date") || cell.includes("утга") || cell.includes("description") || cell.includes("зарлага") || cell.includes("орлого") || cell.includes("дүн") || cell.includes("amount"))) {
        headerRowIndex = i; headers = row; break;
      }
    }
    if (headers.length === 0) headers = rows[0].map(c => c.toLowerCase());

    const colDateIdx = headers.findIndex(h => h.includes("гүйлгээний огноо") || h.includes("гүйлгээнийогноо") || h.includes("огноо") || h.includes("date")) ?? 0;
    const colDescIdx = headers.findIndex(h => h.includes("гүйлгээний утга") || h.includes("гүйлгээнийутга") || h.includes("утга") || h.includes("description") || h.includes("detail")) ?? Math.min(1, headers.length - 1);
    const colIncomeIdx = headers.findIndex(h => h.includes("орлого") || h.includes("орох") || h.includes("credit") || h.includes("income"));
    const colExpenseIdx = headers.findIndex(h => h.includes("зарлага") || h.includes("гарсан") || h.includes("debit") || h.includes("expense"));
    const colAmountIdx = headers.findIndex(h => h.includes("дүн") || h.includes("хэмжээ") || h.includes("amount"));

    const existingHashes = getTransactionHashes(userId);
    let totalRows = 0, validRows = 0, duplicateRows = 0, invalidRows = 0, needsReviewRows = 0;
    const previewItems: any[] = [];

    for (let r = headerRowIndex + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row || row.length < Math.max(colDateIdx, colDescIdx) + 1) continue;
      totalRows++;
      const rawDate = (row[colDateIdx] || "").trim();
      const rawDesc = (row[colDescIdx] || "").trim();
      let normalizedDate = "";
      if (rawDate) {
        const dateParts = rawDate.split(/[-./ :]/).filter(p => !isNaN(Number(p)) && p !== "");
        if (dateParts.length >= 3) {
          let year = dateParts[0], month = dateParts[1], day = dateParts[2];
          if (year.length < day.length) { day = dateParts[0]; month = dateParts[1]; year = dateParts[2]; }
          if (month.length === 1) month = "0" + month;
          if (day.length === 1) day = "0" + day;
          if (year.length === 2) year = "20" + year;
          normalizedDate = `${year}-${month}-${day}`;
        }
      }
      if (!normalizedDate || !rawDesc) { invalidRows++; continue; }

      let amtValueStr = "", direction: 'income' | 'expense' | 'transfer' = "expense";
      if (colIncomeIdx !== -1 && row[colIncomeIdx]?.trim() && row[colIncomeIdx].trim() !== "0") {
        amtValueStr = row[colIncomeIdx]; direction = "income";
      } else if (colExpenseIdx !== -1 && row[colExpenseIdx]?.trim() && row[colExpenseIdx].trim() !== "0") {
        amtValueStr = row[colExpenseIdx]; direction = "expense";
      } else if (colAmountIdx !== -1) {
        amtValueStr = row[colAmountIdx];
        if (amtValueStr.startsWith("-")) direction = "expense";
        else if (rawDesc.toUpperCase().includes("ОРЛОГО") || rawDesc.toUpperCase().includes("ЦАЛИН")) direction = "income";
      }

      const parsedAmount = Math.round(Math.abs(parseFloat(amtValueStr.replace(/[^-0-9.]/g, ""))));
      if (isNaN(parsedAmount) || parsedAmount <= 0) { invalidRows++; continue; }

      const normDesc = normalizeMerchant(rawDesc);
      const suggestion = categorize({ description: rawDesc, normalizedDescription: normDesc, direction, userId }, allTx, allCats);
      const hash = generateHash(userId, bankName, normalizedDate, parsedAmount, direction, normDesc);
      const isDuplicate = existingHashes.has(hash);
      let itemStatus = "ready";
      if (isDuplicate) { duplicateRows++; itemStatus = "duplicate"; }
      else { validRows++; if (suggestion.confidence < 0.7) { needsReviewRows++; itemStatus = "needs_review"; } }
      previewItems.push({
        key: `import_item_${r}_${crypto.randomUUID().slice(0, 5)}`,
        date: normalizedDate, occurredAt: normalizedDate, description: rawDesc,
        rawDescription: rawDesc, normalizedDescription: normDesc, normalizedMerchant: normDesc,
        amount: parsedAmount, direction, category: suggestion.categoryName,
        suggestedCategoryId: suggestion.categoryId, confidence: suggestion.confidence,
        source: suggestion.source, status: itemStatus, account: bankName,
        externalHash: hash, isDuplicate, isValid: true,
      });
    }

    res.json({ summary: { totalRows, validRows, duplicateRows, invalidRows, needsReviewRows }, previewItems });
  } catch (err: any) {
    res.status(500).json({ error: "Импорт боловсруулахад алдаа гарлаа. " + err.message });
  }
});

app.post("/api/transactions/import-confirm", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    const { items = [] } = req.body;
    if (items.length === 0) return res.status(400).json({ error: "Хадгалах шинэ гүйлгээ үүсээгүй байна." });

    const existingHashes = getTransactionHashes(userId);
    let addedCount = 0, skippedCount = 0;

    for (const item of items) {
      if (existingHashes.has(item.externalHash)) { skippedCount++; continue; }
      createTransaction({
        id: "tx_" + crypto.randomUUID(), user_id: userId,
        description: (item.description || "Импортолсон гүйлгээ").toString().trim(),
        normalized_description: (item.normalizedDescription || item.description || "Импортолсон гүйлгээ").toString().trim(),
        amount: isNaN(Number(item.amount)) ? 0 : Math.round(Number(item.amount)),
        direction: (item.direction || 'expense') as 'income' | 'expense' | 'transfer',
        category: item.category || "Бусад",
        occurred_at: item.date || new Date().toISOString().split('T')[0],
        account: item.account || "Импорт карт",
        note: item.note || null,
        external_hash: item.externalHash || `hash_${crypto.randomUUID().slice(0, 8)}`,
        created_at: new Date().toISOString(),
      });
      existingHashes.add(item.externalHash);
      addedCount++;
    }

    res.json({ success: true, addedCount, skippedCount });
  } catch (err: any) {
    res.status(500).json({ error: "Гүйлгээнүүдийг хадгалахад алдаа гарлаа: " + err.message });
  }
});

app.get("/api/export/csv", authenticateToken, (req, res) => {
  try {
    const userId = req.userId!;
    const { transactions } = getTransactions(userId, { limit: 10000 });
    const header = "Огноо,Утга,Ангилал,Чиглэл,Дүн,Данс,Тэмдэглэл\n";
    const rows = transactions.map(t =>
      `"${t.occurred_at}","${t.description}","${t.category}","${t.direction}",${t.amount},"${t.account}","${t.note || ""}"`
    ).join("\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", "attachment; filename=export.csv");
    res.send("\uFEFF" + header + rows);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── Gemini AI Coach ──

app.post("/api/gemini/analyze", authenticateToken, async (req, res) => {
  try {
    const gemini = requireGemini(res);
    if (!gemini) return;
    const userId = req.userId!;
    const { transactions, budgets, customMessage, actionType } = req.body;

    let prompt = `You are a certified professional financial coach specialized in Mongolian economics.
Analyze the following personal finance metrics:

Budgets (₮): ${JSON.stringify(budgets || [], null, 2)}
Transactions (₮): ${JSON.stringify(transactions || [], null, 2)}
`;

    if (actionType === "overall") {
      prompt += `Analyze monthly expenditures. Provide encouraging evaluation, budget compliance, categories near/exceeding limits, and 3 actionable Mongolian-specific saving tips.`;
    } else if (actionType === "saving") {
      prompt += `Suggest cash-saving hacks for Mongolians: reduce CU/GS25, UBCab, mobile packages. List 3 specific points.`;
    } else if (actionType === "custom") {
      prompt += `User query: "${customMessage}". Address using their Mongolian budget context.`;
    }

    prompt += `\nRespond in MONGOLIAN. Use Markdown. 150-300 words. Use ₮ symbol, format numbers (e.g., 200 000₮).`;

    const response = await gemini.models.generateContent({
      model: "gemini-2.0-flash",
      contents: prompt,
    });

    res.json({ text: response.text });
  } catch (error: any) {
    console.error("Gemini Error:", error);
    res.status(500).json({ error: "Gemini алдаа: " + error.message });
  }
});

// ── Vite Integration ──

if (process.env.NODE_ENV !== "production") {
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
} else {
  const distPath = path.join(process.cwd(), "dist");
  app.use(express.static(distPath));
  app.get("*", (req, res) => res.sendFile(path.join(distPath, "index.html")));
}

if (!process.env.VERCEL) {
  app.listen(PORT, "0.0.0.0", () => console.log(`Server running on http://localhost:${PORT}`));
}

export default app;
