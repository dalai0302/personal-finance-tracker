import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import * as XLSX from "xlsx";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini client with proper telemetry headers
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// JSON Database Setup
const DB_FILE = path.join(process.cwd(), "db.json");

interface DatabaseSchema {
  users: Array<{
    id: string;
    email: string;
    passwordHash: string;
    createdAt: string;
  }>;
  categories: Array<{
    id: string;
    name: string;
    type: 'income' | 'expense';
    isCustom: boolean;
    userId?: string;
  }>;
  budgets: Array<{
    id: string;
    userId: string;
    category: string;
    categoryId?: string;
    month?: string;
    limit: number;
    limitAmount?: number;
    createdAt?: string;
  }>;
  transactions: Array<{
    id: string;
    userId: string;
    description: string;
    normalizedDescription: string;
    amount: number;
    direction: 'income' | 'expense' | 'transfer';
    category: string;
    occurredAt: string;
    account: string;
    note?: string;
    externalHash: string;
    createdAt: string;
  }>;
  savingsGoals?: Array<{
    id: string;
    userId: string;
    title: string;
    targetAmount: number;
    currentAmount: number;
    deadline?: string;
    createdAt: string;
  }>;
  auditLogs?: Array<{
    id: string;
    userId: string;
    action: string;
    entityType: string;
    entityId?: string;
    metadata?: any;
    createdAt: string;
  }>;
}

// Default Mongolian Finance Categories
const DEFAULT_CATEGORIES = [
  // Expense
  { id: "def_exp_1", name: "Хоол", type: "expense" as const, isCustom: false },
  { id: "def_exp_2", name: "Хүнс", type: "expense" as const, isCustom: false },
  { id: "def_exp_3", name: "Тээвэр", type: "expense" as const, isCustom: false },
  { id: "def_exp_4", name: "Утас / Интернэт", type: "expense" as const, isCustom: false },
  { id: "def_exp_5", name: "Түрээс", type: "expense" as const, isCustom: false },
  { id: "def_exp_6", name: "Зээл", type: "expense" as const, isCustom: false },
  { id: "def_exp_7", name: "Энтертайнмент", type: "expense" as const, isCustom: false },
  { id: "def_exp_8", name: "Эрүүл мэнд", type: "expense" as const, isCustom: false },
  { id: "def_exp_9", name: "Хувцас", type: "expense" as const, isCustom: false },
  { id: "def_exp_10", name: "Боловсрол", type: "expense" as const, isCustom: false },
  { id: "def_exp_11", name: "Бусад", type: "expense" as const, isCustom: false },
  // Income
  { id: "def_inc_1", name: "Цалин", type: "income" as const, isCustom: false },
  { id: "def_inc_2", name: "Бонус", type: "income" as const, isCustom: false },
  { id: "def_inc_3", name: "Бэлэг", type: "income" as const, isCustom: false },
  { id: "def_inc_4", name: "НӨАТ буцаалт", type: "income" as const, isCustom: false },
  { id: "def_inc_5", name: "Бусад орлого", type: "income" as const, isCustom: false }
];

function readDB(): DatabaseSchema {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const initialDB: DatabaseSchema = {
        users: [],
        categories: [...DEFAULT_CATEGORIES],
        budgets: [],
        transactions: [],
        savingsGoals: [],
        auditLogs: []
      };
      fs.writeFileSync(DB_FILE, JSON.stringify(initialDB, null, 2), 'utf-8');
      return initialDB;
    }
    const data = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(data) as DatabaseSchema;
    
    // Ensure default categories exist
    let modified = false;
    if (!parsed.categories || parsed.categories.length === 0) {
      parsed.categories = [...DEFAULT_CATEGORIES];
      modified = true;
    } else {
      // Check that all default categories exist
      for (const defCat of DEFAULT_CATEGORIES) {
        if (!parsed.categories.some(c => c.id === defCat.id)) {
          parsed.categories.push(defCat);
          modified = true;
        }
      }
    }
    
    if (!parsed.savingsGoals) {
      parsed.savingsGoals = [];
      modified = true;
    }
    if (!parsed.auditLogs) {
      parsed.auditLogs = [];
      modified = true;
    }

    if (modified) {
      fs.writeFileSync(DB_FILE, JSON.stringify(parsed, null, 2), 'utf-8');
    }
    return parsed;
  } catch (err) {
    console.error("Failed parsing database JSON. Resetting local db.", err);
    const initialDB: DatabaseSchema = {
      users: [],
      categories: [...DEFAULT_CATEGORIES],
      budgets: [],
      transactions: [],
      savingsGoals: [],
      auditLogs: []
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initialDB, null, 2), 'utf-8');
    return initialDB;
  }
}

function writeDB(data: DatabaseSchema) {
  try {
    const tmpFile = DB_FILE + ".tmp";
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.error("Database save exception:", err);
  }
}

// Simple Session Storage (token -> userId)
const sessions = new Map<string, string>();

// Merchant Normalization Core Module
function normalizeMerchant(desc: string): string {
  const normUpper = desc.toUpperCase().trim();
  if (normUpper.includes("CU MONGOLIA") || normUpper.includes("CU ") || normUpper === "CU") {
    return "CU";
  }
  if (normUpper.includes("GS25") || normUpper.includes("GS 25")) {
    return "GS25";
  }
  if (normUpper.includes("UBCAB") || normUpper.includes("UB CAB")) {
    return "UBCAB";
  }
  if (normUpper.includes("UNITEL") || normUpper.includes("ЮНИТЕЛ")) {
    return "UNITEL";
  }
  if (normUpper.includes("MOBICOM") || normUpper.includes("МОБИКОМ")) {
    return "MOBICOM";
  }
  if (normUpper.includes("SKYTEL") || normUpper.includes("SKITEL") || normUpper.includes("СКАЙТЕЛ")) {
    return "SKYTEL";
  }
  if (normUpper.includes("EMART") || normUpper.includes("ИМАРТ")) {
    return "EMART";
  }
  if (normUpper.includes("NOMIN") || normUpper.includes("НОМИН")) {
    return "NOMIN";
  }
  if (normUpper.includes("ORGIL") || normUpper.includes("ОРГИЛ")) {
    return "ORGIL";
  }
  if (normUpper.includes("KFC")) {
    return "KFC";
  }
  if (normUpper.includes("BURGER KING") || normUpper.includes("BURGERKING")) {
    return "BURGER KING";
  }
  if (normUpper.includes("QPAY") || normUpper.includes("КЬЮПЕЙ")) {
    return "QPAY";
  }
  if (normUpper.includes("EBARIMT") || normUpper.includes("ЭБАРИМТ")) {
    return "EBARIMT";
  }
  // Remove numbers, dates, locations, extra characters, and trailing info for clean visual look
  let output = desc
    .replace(/(POS PURCHASE|ГҮЙЛГЭЭ|ШИЛЖҮҮЛЭГ|CARD|IN|OUT|MNT|\d{2}\/\d{2}|\d{4}-\d{2}-\d{2}|POS\s*-\s*\d+|POS)/gi, "")
    .replace(/[^a-zA-Z0-9\sӨҮӨүа-яА-Яөү]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
    
  return output || desc;
}

// AI / Rule-based / History Categorizer Setup
interface CategorySuggestionInput {
  description: string;
  normalizedDescription: string;
  direction: 'income' | 'expense' | 'transfer';
  userId: string;
}

class AutoCategorizationEngine {
  suggest(
    input: CategorySuggestionInput,
    allTx: Array<any>,
    categories: Array<any>
  ): {
    categoryName: string;
    categoryId: string;
    source: 'rule' | 'history' | 'ai' | 'manual';
    confidence: number;
    status: 'ready' | 'duplicate' | 'invalid' | 'needs_review';
  } {
    const { description, normalizedDescription, direction, userId } = input;
    
    // Find category ID by name helper
    const findCat = (catName: string, catType: 'income' | 'expense'): { id: string; name: string } => {
      const matched = categories.find(c => c.name.toLowerCase() === catName.toLowerCase() && c.type === catType);
      if (matched) return { id: matched.id, name: matched.name };
      const defCat = DEFAULT_CATEGORIES.find(c => c.name.toLowerCase() === catName.toLowerCase() && c.type === catType);
      if (defCat) return { id: defCat.id, name: defCat.name };
      const fallbackName = catType === 'income' ? 'Бусад орлого' : 'Бусад';
      const fallbackCat = categories.find(c => c.name === fallbackName && c.type === catType) || 
                          categories.find(c => c.type === catType) || 
                          { id: "def_exp_11", name: "Бусад" };
      return { id: fallbackCat.id, name: fallbackCat.name };
    };

    if (direction === 'transfer') {
      const fallback = findCat('Бусад', 'expense');
      return { categoryName: fallback.name, categoryId: fallback.id, source: 'rule', confidence: 1.0, status: 'ready' };
    }

    const normUpper = normalizedDescription.toUpperCase();
    const rawUpper = description.toUpperCase();

    // 1. Layer 1: Rule-Based Matchers
    if (direction === 'expense') {
      // CU, GS25 → Хоол or Хүнс (we map to Хоол)
      if (normUpper === "CU" || normUpper === "GS25" || rawUpper.includes("CU ") || rawUpper.includes("GS25") || rawUpper.includes("GS 25")) {
        const cat = findCat("Хоол", "expense");
        return { categoryName: cat.name, categoryId: cat.id, source: 'rule', confidence: 1.0, status: 'ready' };
      }
      // KFC, BURGER KING → Хоол
      if (normUpper.includes("KFC") || normUpper.includes("BURGER KING") || normUpper.includes("BURGERKING")) {
        const cat = findCat("Хоол", "expense");
        return { categoryName: cat.name, categoryId: cat.id, source: 'rule', confidence: 1.0, status: 'ready' };
      }
      // UBCAB → Тээвэр
      if (normUpper.includes("UBCAB") || rawUpper.includes("TAXI") || rawUpper.includes("ТАКСИ") || rawUpper.includes("UB CAB")) {
        const cat = findCat("Тээвэр", "expense");
        return { categoryName: cat.name, categoryId: cat.id, source: 'rule', confidence: 1.0, status: 'ready' };
      }
      // UNITEL, MOBICOM, SKITEL → Утас / Интернэт
      if (normUpper === "UNITEL" || normUpper === "MOBICOM" || normUpper === "SKYTEL" || normUpper === "SKITEL" || rawUpper.includes("ЮНИТЕЛ") || rawUpper.includes("МОБИКОМ") || rawUpper.includes("СКАЙТЕЛ") || rawUpper.includes("ИНТЕРНЭТ")) {
        const cat = findCat("Утас / Интернэт", "expense");
        return { categoryName: cat.name, categoryId: cat.id, source: 'rule', confidence: 1.0, status: 'ready' };
      }
      // EMART, NOMIN, ORGIL → Хүнс
      if (normUpper === "EMART" || normUpper === "NOMIN" || normUpper === "ORGIL" || rawUpper.includes("НОМИН") || rawUpper.includes("ОРГИЛ") || rawUpper.includes("ИМАРТ") || rawUpper.includes("СҮҮ") || rawUpper.includes("ТАРХ")) {
        const cat = findCat("Хүнс", "expense");
        return { categoryName: cat.name, categoryId: cat.id, source: 'rule', confidence: 1.0, status: 'ready' };
      }
      // loan-like descriptions → Зээл
      if (rawUpper.includes("ЗЭЭЛ") || rawUpper.includes("ХҮҮ") || rawUpper.includes("LOAN")) {
        const cat = findCat("Зээл", "expense");
        return { categoryName: cat.name, categoryId: cat.id, source: 'rule', confidence: 1.0, status: 'ready' };
      }
      if (rawUpper.includes("ТҮРЭЭС") || rawUpper.includes("RENT")) {
        const cat = findCat("Түрээс", "expense");
        return { categoryName: cat.name, categoryId: cat.id, source: 'rule', confidence: 1.0, status: 'ready' };
      }
      if (rawUpper.includes("ЭМ") || rawUpper.includes("ЭМИЙН") || rawUpper.includes("ЭМНЭЛЭГ") || rawUpper.includes("PHARMACY") || rawUpper.includes("HOSPITAL")) {
        const cat = findCat("Эрүүл мэнд", "expense");
        return { categoryName: cat.name, categoryId: cat.id, source: 'rule', confidence: 1.0, status: 'ready' };
      }
      if (rawUpper.includes("СУРГУУЛЬ") || rawUpper.includes("ТӨЛБӨР") || rawUpper.includes("SCHOOL") || rawUpper.includes("СУРГАЛТ")) {
        const cat = findCat("Боловсрол", "expense");
        return { categoryName: cat.name, categoryId: cat.id, source: 'rule', confidence: 1.0, status: 'ready' };
      }
    } else if (direction === 'income') {
      // EBARIMT → НӨАТ буцаалт
      if (normUpper === "EBARIMT" || rawUpper.includes("НӨАТ") || rawUpper.includes("BUCAALT") || rawUpper.includes("ЭБАРИМТ")) {
        const cat = findCat("НӨАТ буцаалт", "income");
        return { categoryName: cat.name, categoryId: cat.id, source: 'rule', confidence: 1.0, status: 'ready' };
      }
      // salary-like descriptions → Цалин
      if (rawUpper.includes("ЦАЛИН") || rawUpper.includes("SALARY") || rawUpper.includes("WAGES") || rawUpper.includes("ХӨЛС")) {
        const cat = findCat("Цалин", "income");
        return { categoryName: cat.name, categoryId: cat.id, source: 'rule', confidence: 1.0, status: 'ready' };
      }
      if (rawUpper.includes("БОНУС") || rawUpper.includes("BONUS") || rawUpper.includes("ШАГНАЛ")) {
        const cat = findCat("Бонус", "income");
        return { categoryName: cat.name, categoryId: cat.id, source: 'rule', confidence: 1.0, status: 'ready' };
      }
      if (rawUpper.includes("БЭЛЭГ") || rawUpper.includes("БЭЛЭГЛЭВ") || rawUpper.includes("GIFT")) {
        const cat = findCat("Бэлэг", "income");
        return { categoryName: cat.name, categoryId: cat.id, source: 'rule', confidence: 1.0, status: 'ready' };
      }
    }

    // 2. Layer 2: User History (matches exact confirmed merchant name)
    const userHistory = allTx.filter(t => t.userId === userId);
    const historyTx = userHistory.find(tx => 
      tx.direction === direction && 
      (tx.normalizedDescription.toUpperCase() === normUpper || tx.description.toUpperCase() === rawUpper)
    );
    if (historyTx) {
      const cat = findCat(historyTx.category, direction);
      return { categoryName: cat.name, categoryId: cat.id, source: 'history', confidence: 0.85, status: 'ready' };
    }

    // 3. Layer 3: AI Fallback
    const fallbackName = direction === 'income' ? 'Бусад орлого' : 'Бусад';
    const cat = findCat(fallbackName, direction);
    return {
      categoryName: cat.name,
      categoryId: cat.id,
      source: "ai",
      confidence: 0.4,
      status: "needs_review"
    };
  }
}

const categorizer = new AutoCategorizationEngine();

// SHA256 Generator for Duplicate Auditing
function generateHash(userId: string, bankName: string, occurredAt: string, amount: number, direction: string, normalizedDescription: string): string {
  const payload = `${userId}|${bankName.toUpperCase().trim()}|${occurredAt}|${amount}|${direction}|${normalizedDescription.toUpperCase().trim()}`;
  return crypto.createHash("sha256").update(payload).digest("hex");
}

// Authentication Guard Middleware
function authenticateToken(req: express.Request, res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({ error: "Эрх байхгүй байна. Нэвтрэнэ үү." });
  }

  const userId = sessions.get(token);
  if (!userId) {
    return res.status(403).json({ error: "Хүчин төгөлдөр бус эрх байна. Дахин нэвтрэнэ үү." });
  }

  // Inject current user id
  (req as any).userId = userId;
  next();
}

// API Endpoints
// Auth registration
app.post("/api/auth/register", (req, res) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password || email.trim() === "" || password.length < 6) {
      return res.status(400).json({ error: "Мэдээлэл дутуу эсвэл нууц үг 6-аас олон тэмдэгттэй байх шаардлагатай." });
    }

    const db = readDB();
    const existing = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (existing) {
      return res.status(400).json({ error: "Бүртгэлтэй хэрэглэгч байна." });
    }

    const userId = "user_" + crypto.randomUUID();
    const passwordHash = crypto.createHash("sha256").update(password).digest("hex");

    const newUser = {
      id: userId,
      email: email.toLowerCase().trim(),
      passwordHash,
      createdAt: new Date().toISOString()
    };

    db.users.push(newUser);
    writeDB(db);

    // Auto login session allocation
    const token = "token_" + crypto.randomBytes(32).toString("hex");
    sessions.set(token, userId);

    res.json({
      token,
      user: { id: userId, email: newUser.email }
    });
  } catch (error: any) {
    res.status(500).json({ error: "Бүртгэх үед алдаа гарлаа. " + error.message });
  }
});

// Auth login
app.post("/api/auth/login", (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "Имэйл болон нууц үгээ оруулна уу." });
    }

    const db = readDB();
    const user = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!user) {
      return res.status(400).json({ error: "Имэйл эсвэл нууц үг буруу байна." });
    }

    const inputHash = crypto.createHash("sha256").update(password).digest("hex");
    if (user.passwordHash !== inputHash) {
      return res.status(400).json({ error: "Имэйл эсвэл нууц үг буруу байна." });
    }

    // Successful credentials match
    const token = "token_" + crypto.randomBytes(32).toString("hex");
    sessions.set(token, user.id);

    res.json({
      token,
      user: { id: user.id, email: user.email }
    });
  } catch (error: any) {
    res.status(500).json({ error: "Нэвтрэх явцад алдаа гарлаа." });
  }
});

// Acknowledge logout
app.post("/api/auth/logout", authenticateToken, (req, res) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (token) {
    sessions.delete(token);
  }
  res.json({ success: true });
});

// Current user profile lookups
app.get("/api/auth/me", (req, res) => {
  try {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];
    
    if (!token) {
      return res.json({ user: null });
    }

    const userId = sessions.get(token);
    if (!userId) {
      return res.json({ user: null });
    }

    const db = readDB();
    const user = db.users.find(u => u.id === userId);
    if (!user) {
      return res.json({ user: null });
    }

    res.json({
      user: { id: user.id, email: user.email }
    });
  } catch {
    res.json({ user: null });
  }
});

// Fetch categories
app.get("/api/categories", authenticateToken, (req, res) => {
  const userId = (req as any).userId;
  const db = readDB();
  // Filter only predefined categories and custom user categories
  const resCats = db.categories.filter(c => !c.userId || c.userId === userId);
  res.json(resCats);
});

// Create Custom Categories
app.post("/api/categories", authenticateToken, (req, res) => {
  try {
    const userId = (req as any).userId;
    const { name, type } = req.body;

    if (!name || (type !== 'income' && type !== 'expense')) {
      return res.status(400).json({ error: "Ангиллын нэр болон зөв төрөл заавал хэрэгтэй." });
    }

    const db = readDB();
    const cleanName = name.trim();

    // Prevent duplicate name matching for this user
    const duplicate = db.categories.filter(c => !c.userId || c.userId === userId)
      .some(c => c.name.toLowerCase() === cleanName.toLowerCase() && c.type === type);

    if (duplicate) {
      return res.status(400).json({ error: "Ийм нэртэй ангилал аль хэдийн бүртгэгдсэн байна." });
    }

    const newCat = {
      id: "cat_user_" + crypto.randomUUID(),
      name: cleanName,
      type: type as 'income' | 'expense',
      isCustom: true,
      userId
    };

    db.categories.push(newCat);
    writeDB(db);

    res.json(newCat);
  } catch (err: any) {
    res.status(500).json({ error: "Алдаа гарлаа: " + err.message });
  }
});

// Rename custom categories
app.put("/api/categories/:id", authenticateToken, (req, res) => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;
    const { name } = req.body;

    if (!name || name.trim() === "") {
      return res.status(400).json({ error: "Ангиллын нэр хэрэгтэй." });
    }

    const db = readDB();
    const cat = db.categories.find(c => c.id === id);

    if (!cat) {
      return res.status(404).json({ error: "Ангилал олдсонгүй." });
    }

    if (!cat.isCustom || cat.userId !== userId) {
      return res.status(403).json({ error: "Системийн үндсэн ангиллыг засварлах боломжгүй." });
    }

    cat.name = name.trim();
    writeDB(db);
    res.json(cat);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Delete unused custom categories
app.delete("/api/categories/:id", authenticateToken, (req, res) => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;

    const db = readDB();
    const catIndex = db.categories.findIndex(c => c.id === id);

    if (catIndex === -1) {
      return res.status(404).json({ error: "Ангилал олдсонгүй." });
    }

    const cat = db.categories[catIndex];
    if (!cat.isCustom || cat.userId !== userId) {
      return res.status(403).json({ error: "Зөвхөн өөрийн үүсгэсэн дэд ангиллыг устгах боломжтой." });
    }

    // Check if category is used in custom budgets or transaction rows
    const isUsedInTx = db.transactions.some(t => t.userId === userId && t.category === cat.name);
    if (isUsedInTx) {
      return res.status(400).json({ error: "Уг ангиллыг гүйлгээнд ашигласан байгаа тул устгах боломжгүй." });
    }

    db.categories.splice(catIndex, 1);
    
    // Also remove associated budgets
    db.budgets = db.budgets.filter(b => !(b.userId === userId && b.category === cat.name));
    
    writeDB(db);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Retrieve Budgets
app.get("/api/budgets", authenticateToken, (req, res) => {
  try {
    const userId = (req as any).userId;
    const { month } = req.query;
    const db = readDB();
    
    const currentMonth = month ? String(month) : new Date().toISOString().slice(0, 7); // e.g. "2026-06"
    
    const userBudgets = db.budgets.filter(b => b.userId === userId);
    
    let modified = false;
    const mappedBudgets = userBudgets.map(b => {
      let changed = false;
      if (!b.month) {
        b.month = currentMonth;
        changed = true;
      }
      if (!b.categoryId) {
        const matchedCat = db.categories.find(c => c.name.toLowerCase() === b.category.toLowerCase());
        b.categoryId = matchedCat ? matchedCat.id : "def_exp_11";
        changed = true;
      }
      if (b.limitAmount === undefined) {
        b.limitAmount = b.limit || 0;
        changed = true;
      }
      if (changed) {
        modified = true;
      }
      return b;
    });
    
    if (modified) {
      writeDB(db);
    }
    
    const filteredBudgets = mappedBudgets.filter(b => b.month === currentMonth);
    res.json(filteredBudgets);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Update or Upsert Budgets
app.post("/api/budgets", authenticateToken, (req, res) => {
  try {
    const userId = (req as any).userId;
    const { category, limit, categoryId, limitAmount, month } = req.body;

    const db = readDB();
    const targetMonth = month || new Date().toISOString().slice(0, 7);

    let targetCategoryName = category || "";
    let targetCategoryId = categoryId || "";

    if (targetCategoryId) {
      const matchedCat = db.categories.find(c => c.id === targetCategoryId);
      if (matchedCat) {
        targetCategoryName = matchedCat.name;
      }
    } else if (targetCategoryName) {
      const matchedCat = db.categories.find(c => c.name.toLowerCase() === targetCategoryName.toLowerCase());
      if (matchedCat) {
        targetCategoryId = matchedCat.id;
      } else {
        targetCategoryId = "def_exp_11";
      }
    }

    if (!targetCategoryName) {
      return res.status(400).json({ error: "Буруу ангилал байна." });
    }

    const cleanLimit = Math.round(Number(limitAmount !== undefined ? limitAmount : limit));
    if (isNaN(cleanLimit) || cleanLimit < 0) {
      return res.status(400).json({ error: "Буруу дүн орсон байна." });
    }

    let existingIndex = db.budgets.findIndex(b => b.userId === userId && b.categoryId === targetCategoryId && b.month === targetMonth);
    if (existingIndex === -1 && targetCategoryName) {
      existingIndex = db.budgets.findIndex(b => b.userId === userId && b.category === targetCategoryName && b.month === targetMonth);
    }
    
    if (existingIndex !== -1) {
      db.budgets[existingIndex].limit = cleanLimit;
      db.budgets[existingIndex].limitAmount = cleanLimit;
      db.budgets[existingIndex].categoryId = targetCategoryId;
      db.budgets[existingIndex].category = targetCategoryName;
      db.budgets[existingIndex].month = targetMonth;
      writeDB(db);
      res.json(db.budgets[existingIndex]);
    } else {
      const newBudget = {
        id: "b_" + crypto.randomUUID(),
        userId,
        category: targetCategoryName,
        categoryId: targetCategoryId,
        month: targetMonth,
        limit: cleanLimit,
        limitAmount: cleanLimit,
        createdAt: new Date().toISOString()
      };
      db.budgets.push(newBudget);
      writeDB(db);
      res.json(newBudget);
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET Savings Goals
app.get("/api/savings-goals", authenticateToken, (req, res) => {
  try {
    const userId = (req as any).userId;
    const db = readDB();
    const goals = db.savingsGoals ? db.savingsGoals.filter(g => g.userId === userId) : [];
    res.json(goals);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST Savings Goals
app.post("/api/savings-goals", authenticateToken, (req, res) => {
  try {
    const userId = (req as any).userId;
    const { title, targetAmount, currentAmount = 0, deadline } = req.body;
    
    if (!title || title.trim() === "") {
      return res.status(400).json({ error: "Зорилгын нэрийг оруулна уу." });
    }
    
    const target = Math.round(Number(targetAmount));
    if (isNaN(target) || target <= 0) {
      return res.status(400).json({ error: "Зорилтот дүн 0-ээс их байх ёстой." });
    }
    
    const db = readDB();
    if (!db.savingsGoals) db.savingsGoals = [];
    
    const newGoal = {
      id: "sg_" + crypto.randomUUID(),
      userId,
      title: title.trim(),
      targetAmount: target,
      currentAmount: Math.round(Number(currentAmount)) || 0,
      deadline: deadline || "",
      createdAt: new Date().toISOString()
    };
    
    db.savingsGoals.push(newGoal);
    writeDB(db);
    res.status(201).json(newGoal);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH Savings Goals
app.patch("/api/savings-goals/:id", authenticateToken, (req, res) => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;
    const { title, targetAmount, currentAmount, deadline } = req.body;
    
    const db = readDB();
    if (!db.savingsGoals) db.savingsGoals = [];
    
    const goal = db.savingsGoals.find(g => g.id === id && g.userId === userId);
    if (!goal) {
      return res.status(404).json({ error: "Хуримтлалын зорилго олдсонгүй." });
    }
    
    if (title !== undefined) goal.title = title.trim();
    if (targetAmount !== undefined) goal.targetAmount = Math.round(Number(targetAmount));
    if (currentAmount !== undefined) goal.currentAmount = Math.round(Number(currentAmount));
    if (deadline !== undefined) goal.deadline = deadline;
    
    writeDB(db);
    res.json(goal);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE Savings Goals
app.delete("/api/savings-goals/:id", authenticateToken, (req, res) => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;
    
    const db = readDB();
    if (!db.savingsGoals) db.savingsGoals = [];
    
    const index = db.savingsGoals.findIndex(g => g.id === id && g.userId === userId);
    if (index === -1) {
      return res.status(404).json({ error: "Хуримтлалын зорилго олдсонгүй." });
    }
    
    db.savingsGoals.splice(index, 1);
    writeDB(db);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET Insights Monthly report
app.get("/api/insights/monthly", authenticateToken, (req, res) => {
  try {
    const userId = (req as any).userId;
    const { month } = req.query;
    const currentMonth = month ? String(month) : new Date().toISOString().slice(0, 7);
    
    const db = readDB();
    const userTx = db.transactions.filter(t => t.userId === userId && t.occurredAt.startsWith(currentMonth));
    
    let totalIncome = 0;
    let totalExpense = 0;
    const categoryTotals: Record<string, number> = {};
    
    for (const tx of userTx) {
      if (tx.direction === "income") {
        totalIncome += tx.amount;
      } else if (tx.direction === "expense") {
        totalExpense += tx.amount;
        const cat = tx.category || "Бусад";
        categoryTotals[cat] = (categoryTotals[cat] || 0) + tx.amount;
      }
    }
    
    const budgetUsed: Record<string, { limit: number; spent: number; percent: number }> = {};
    const monthlyBudgets = db.budgets.filter(b => b.userId === userId && b.month === currentMonth);
    
    for (const b of monthlyBudgets) {
      const spent = db.transactions
        .filter(t => t.userId === userId && t.occurredAt.startsWith(currentMonth) && t.direction === "expense" && t.category === b.category)
        .reduce((sum, t) => sum + t.amount, 0);
      budgetUsed[b.category] = {
        limit: b.limitAmount || b.limit || 0,
        spent,
        percent: b.limit > 0 ? Math.round((spent / b.limit) * 100) : 0
      };
    }
    
    res.json({
      month: currentMonth,
      totalIncome,
      totalExpense,
      netBalance: totalIncome - totalExpense,
      categoryTotals,
      budgetUsed
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE User Profile & ALL own financial data
app.delete("/api/auth/profile", authenticateToken, (req, res) => {
  try {
    const userId = (req as any).userId;
    const db = readDB();
    
    db.transactions = db.transactions.filter(t => t.userId !== userId);
    db.budgets = db.budgets.filter(b => b.userId !== userId);
    db.categories = db.categories.filter(c => !(c.userId === userId && c.isCustom));
    if (db.savingsGoals) {
      db.savingsGoals = db.savingsGoals.filter(s => s.userId !== userId);
    }
    
    if (!db.auditLogs) db.auditLogs = [];
    db.auditLogs.push({
      id: "audit_" + crypto.randomUUID(),
      userId,
      action: "delete_all_data",
      entityType: "user",
      entityId: userId,
      metadata: { deletedCount: "all" },
      createdAt: new Date().toISOString()
    });
    
    writeDB(db);
    res.json({ success: true, message: "Бүх өгөгдлийг амжилттай устгалаа." });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Fetch user's transaction ledger
app.get("/api/transactions", authenticateToken, (req, res) => {
  const userId = (req as any).userId;
  const db = readDB();
  const userTx = db.transactions.filter(t => t.userId === userId);
  res.json(userTx);
});

// Log custom transaction manually
app.post("/api/transactions", authenticateToken, (req, res) => {
  try {
    const userId = (req as any).userId;
    const { amount, direction, category, description, occurredAt, account, note } = req.body;

    // Field Validations
    if (!amount || amount <= 0) {
      return res.status(400).json({ error: "Гүйлгээний дүн 1-ээс их эерэг тоо байх хэрэгтэй." });
    }
    if (!description || description.trim() === "") {
      return res.status(400).json({ error: "Утгыг заавал бичнэ үү." });
    }
    if (!occurredAt) {
      return res.status(400).json({ error: "Гүйлгээний огноо сонгоно уу." });
    }
    if (direction !== 'income' && direction !== 'expense' && direction !== 'transfer') {
      return res.status(400).json({ error: "Чиглэл зөвхөн орлого, зарлага эсвэл шилжүүлэг байх боломжтой." });
    }
    // Validation: Category is required for Income and Expense
    if ((direction === 'income' || direction === 'expense') && (!category || category === "")) {
      return res.status(400).json({ error: "Уг чиглэлд ангилал заавал шаардлагатай." });
    }

    const cleanAmount = Math.round(Number(amount)); // enforce integer values
    const normDesc = normalizeMerchant(description);
    
    // Use manual + uuid component in the seed to permit multiple manual uploads of same value
    const hash = generateHash(userId, "manual_" + crypto.randomUUID().slice(0,8), occurredAt, cleanAmount, direction, normDesc);

    const db = readDB();

    const newTx = {
      id: "tx_" + crypto.randomUUID(),
      userId,
      description: description.trim(),
      normalizedDescription: normDesc,
      amount: cleanAmount,
      direction: direction as 'income' | 'expense' | 'transfer',
      category: direction === 'transfer' ? 'Шилжүүлэг/Transfer' : category,
      occurredAt,
      account: account ? account.trim() : "Карт / Бэлэн",
      note: note ? note.trim() : undefined,
      externalHash: hash,
      createdAt: new Date().toISOString()
    };

    db.transactions.push(newTx);
    writeDB(db);

    res.json(newTx);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Delete specific transaction from database
app.delete("/api/transactions/:id", authenticateToken, (req, res) => {
  try {
    const userId = (req as any).userId;
    const { id } = req.params;

    const db = readDB();
    const txIndex = db.transactions.findIndex(t => t.id === id && t.userId === userId);

    if (txIndex === -1) {
      return res.status(404).json({ error: "Гүйлгээ олдсонгүй." });
    }

    db.transactions.splice(txIndex, 1);
    writeDB(db);

    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// CSV parser helper to handle quotes, commas, spaces and separate columns easily
function parseCSVLines(csvText: string): string[][] {
  const lines: string[][] = [];
  let row: string[] = [];
  let inQuotes = false;
  let currentVal = "";

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentVal += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      row.push(currentVal.trim());
      currentVal = "";
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
      row.push(currentVal.trim());
      lines.push(row);
      row = [];
      currentVal = "";
    } else {
      currentVal += char;
    }
  }
  
  if (currentVal || row.length > 0) {
    row.push(currentVal.trim());
    lines.push(row);
  }

  // Filter out blank rows
  return lines.filter(r => r.length > 1 || (r.length === 1 && r[0] !== ""));
}

// Bulk Statement Upload and Preview Routine
app.post("/api/transactions/import-preview", authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).userId;
    const { csvText, fileData, fileName, fileType, bankName = "Khan Bank" } = req.body;

    let csvTextToParse = "";

    if (fileData) {
      const fileBuffer = Buffer.from(fileData, "base64");
      const normalizedFileName = (fileName || "").toLowerCase();

      if (normalizedFileName.endsWith(".pdf") || fileType === "application/pdf") {
        // Run Gemini PDF extraction!
        const response = await ai.models.generateContent({
          model: "gemini-3.5-flash",
          contents: [
            {
              inlineData: {
                data: fileData,
                mimeType: "application/pdf"
              }
            },
            `You are an expert Mongolian bank statement parser. Extract ALL transaction records from this statement.
Include both deposit (income/орлого) and withdrawal (expense/зарлага) transactions.
Respond with a strict JSON format matching this schema:
{
  "transactions": [
    {
      "date": "YYYY-MM-DD",
      "description": "Raw transaction description as written in the statement",
      "amount": 12500, // positive number, integer
      "direction": "income" or "expense"
    }
  ]
}
Make sure all dates are formatted exactly as YYYY-MM-DD. Return ONLY the raw JSON string.`
          ],
          config: {
            responseMimeType: "application/json"
          }
        });

        if (!response.text) {
          throw new Error("Gemini returned empty text.");
        }

        const data = JSON.parse(response.text.trim());
        const rawItems = data.transactions || [];
        
        const db = readDB();
        const existingHashes = new Set(db.transactions.filter(t => t.userId === userId).map(t => t.externalHash));

        let totalRows = 0;
        let validRows = 0;
        let duplicateRows = 0;
        let invalidRows = 0;
        let needsReviewRows = 0;
        const previewItems: Array<any> = [];

        for (let i = 0; i < rawItems.length; i++) {
          const item = rawItems[i];
          const rawDate = item.date;
          const rawDesc = item.description;
          const parsedAmount = Math.round(Math.abs(Number(item.amount)));
          const direction = item.direction === "income" ? "income" : "expense";

          if (!rawDate || !rawDesc || isNaN(parsedAmount) || parsedAmount <= 0) {
            invalidRows++;
            continue;
          }

          totalRows++;
          const normDesc = normalizeMerchant(rawDesc);
          const categorySuggestion = categorizer.suggest({
            description: rawDesc,
            normalizedDescription: normDesc,
            direction,
            userId
          }, db.transactions, db.categories);

          const hash = generateHash(userId, bankName, rawDate, parsedAmount, direction, normDesc);
          const isDuplicate = existingHashes.has(hash);

          let itemStatus: 'ready' | 'duplicate' | 'invalid' | 'needs_review' = "ready";
          if (isDuplicate) {
            duplicateRows++;
            itemStatus = "duplicate";
          } else {
            validRows++;
            if (categorySuggestion.confidence < 0.7) {
              needsReviewRows++;
              itemStatus = "needs_review";
            }
          }

          previewItems.push({
            key: `import_item_pdf_${i}_${crypto.randomUUID().slice(0, 5)}`,
            date: rawDate,
            occurredAt: rawDate,
            description: rawDesc,
            rawDescription: rawDesc,
            normalizedDescription: normDesc,
            normalizedMerchant: normDesc,
            amount: parsedAmount,
            direction,
            category: categorySuggestion.categoryName,
            suggestedCategoryId: categorySuggestion.categoryId,
            confidence: categorySuggestion.confidence,
            source: categorySuggestion.source,
            status: itemStatus,
            account: bankName,
            externalHash: hash,
            isDuplicate,
            isValid: true
          });
        }

        return res.json({
          summary: {
            totalRows,
            validRows,
            duplicateRows,
            invalidRows,
            needsReviewRows
          },
          previewItems
        });
      } else if (normalizedFileName.endsWith(".xlsx") || normalizedFileName.endsWith(".xls")) {
        const workbook = XLSX.read(fileBuffer, { type: "buffer" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        csvTextToParse = XLSX.utils.sheet_to_csv(worksheet);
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
    if (rows.length === 0) {
      return res.status(400).json({ error: "Гүйлгээний мэдээлэл олдсонгүй. Файлаа шалгана уу." });
    }

    // Header Recognition System
    // Match headers like: date, огноо, description, утга, income, орлого, credit, expense, зарлага, debit, amount, дүн etc.
    let headerRowIndex = 0;
    let headers: string[] = [];

    // Search top 5 rows for standard keywords
    for (let i = 0; i < Math.min(5, rows.length); i++) {
      const row = rows[i].map(c => c.toLowerCase());
      const hasHeaderKeywords = row.some(cell => 
        cell.includes("огноо") || cell.includes("date") || cell.includes("утга") || cell.includes("description") || 
        cell.includes("зарлага") || cell.includes("орлого") || cell.includes("дүн") || cell.includes("amount")
      );
      if (hasHeaderKeywords) {
        headerRowIndex = i;
        headers = row;
        break;
      }
    }

    // Fallback: If no header row spotted, treat first row as header candidates
    if (headers.length === 0) {
      headers = rows[0].map(c => c.toLowerCase());
    }

    // Mapping Column Indices with exact/partial patterns
    let colDateIdx = headers.findIndex(h => h.includes("гүйлгээний огноо") || h.includes("гүйлгээнийогноо") || h.includes("огноо") || h.includes("date"));
    let colDescIdx = headers.findIndex(h => h.includes("гүйлгээний утга") || h.includes("гүйлгээнийутга") || h.includes("утга") || h.includes("description") || h.includes("detail"));
    
    let colIncomeIdx = headers.findIndex(h => h.includes("орлого") || h.includes("орох") || h.includes("credit") || h.includes("income"));
    let colExpenseIdx = headers.findIndex(h => h.includes("зарлага") || h.includes("гарсан") || h.includes("debit") || h.includes("expense") || h.includes("debit"));
    
    let colAmountIdx = headers.findIndex(h => h.includes("дүн") || h.includes("хэмжээ") || h.includes("amount"));
    let colBalanceIdx = headers.findIndex(h => h.includes("үлдэгдэл") || h.includes("үлдэгд") || h.includes("balance"));

    // Set fallbacks if mapping yields nothing
    if (colDateIdx === -1) colDateIdx = 0;
    if (colDescIdx === -1) colDescIdx = Math.min(1, headers.length - 1);
    if (colAmountIdx === -1 && colIncomeIdx === -1 && colExpenseIdx === -1) {
      colAmountIdx = Math.min(2, headers.length - 1);
    }

    // Read existing database transactions to identify duplicate hash signatures
    const db = readDB();
    const existingHashes = new Set(db.transactions.filter(t => t.userId === userId).map(t => t.externalHash));

    let totalRows = 0;
    let validRows = 0;
    let duplicateRows = 0;
    let invalidRows = 0;
    let needsReviewRows = 0;

    const previewItems: Array<any> = [];

    // Parse data entries starting after the recognized header row
    for (let r = headerRowIndex + 1; r < rows.length; r++) {
      const row = rows[r];
      // Skip empty or mismatching length rows
      if (!row || row.length < Math.max(colDateIdx, colDescIdx) + 1) {
        continue;
      }

      totalRows++;

      // 1. Raw Field extraction
      const rawDate = row[colDateIdx] ? row[colDateIdx].trim() : "";
      const rawDesc = row[colDescIdx] ? row[colDescIdx].trim() : "";
      
      // Cleanup dates: handles Mongo YYYY/MM/DD, dd.mm.yyyy, YYYY-MM-DD
      let normalizedDate = "";
      if (rawDate) {
        // Extract numbers
        const dateParts = rawDate.split(/[-./ :]/).filter(p => !isNaN(Number(p)) && p !== "");
        if (dateParts.length >= 3) {
          // Check if YYYY-MM-DD vs DD.MM.YYYY
          let year = dateParts[0];
          let month = dateParts[1];
          let day = dateParts[2];
          
          if (year.length < day.length) {
            // Swap if DD-MM-YYYY format
            day = dateParts[0];
            month = dateParts[1];
            year = dateParts[2];
          }
          
          // Padding
          if (month.length === 1) month = "0" + month;
          if (day.length === 1) day = "0" + day;
          if (year.length === 2) year = "20" + year;

          normalizedDate = `${year}-${month}-${day}`;
        } else {
          // Minimal fallback
          normalizedDate = rawDate;
        }
      }

      if (!normalizedDate || !rawDesc) {
        invalidRows++;
        continue;
      }

      // Check values from specific or unified amount Columns
      let amtValueStr = "";
      let direction: 'income' | 'expense' | 'transfer' = "expense";

      if (colIncomeIdx !== -1 && row[colIncomeIdx] && row[colIncomeIdx].trim() !== "" && row[colIncomeIdx].trim() !== "0") {
        amtValueStr = row[colIncomeIdx];
        direction = "income";
      } else if (colExpenseIdx !== -1 && row[colExpenseIdx] && row[colExpenseIdx].trim() !== "" && row[colExpenseIdx].trim() !== "0") {
        amtValueStr = row[colExpenseIdx];
        direction = "expense";
      } else if (colAmountIdx !== -1) {
        amtValueStr = row[colAmountIdx];
        // Guess direction based on negative/positive or description variables
        if (amtValueStr.startsWith("-")) {
          direction = "expense";
        } else if (rawDesc.toUpperCase().includes("ОРЛОГО") || rawDesc.toUpperCase().includes("ORLOGO") || rawDesc.toUpperCase().includes("ЦАЛИН")) {
          direction = "income";
        } else {
          // default is expense unless explicit
          direction = "expense";
        }
      }

      // Cleanup numbers
      let cleanedAmtStr = amtValueStr.replace(/[^-0-9.]/g, "");
      let parsedAmount = Math.round(Math.abs(parseFloat(cleanedAmtStr)));

      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        invalidRows++;
        continue;
      }

      // Merchant normalization & categorization engine layers
      const normDesc = normalizeMerchant(rawDesc);
      const categorySuggestion = categorizer.suggest({
        description: rawDesc,
        normalizedDescription: normDesc,
        direction,
        userId
      }, db.transactions, db.categories);

      // Generate Deterministic Duplicate Check Hash
      const hash = generateHash(userId, bankName, normalizedDate, parsedAmount, direction, normDesc);
      const isDuplicate = existingHashes.has(hash);

      let itemStatus: 'ready' | 'duplicate' | 'invalid' | 'needs_review' = "ready";
      if (isDuplicate) {
        duplicateRows++;
        itemStatus = "duplicate";
      } else {
        validRows++;
        if (categorySuggestion.confidence < 0.7) {
          needsReviewRows++;
          itemStatus = "needs_review";
        }
      }

      // Generate items preview array
      previewItems.push({
        key: `import_item_${r}_${crypto.randomUUID().slice(0, 5)}`,
        date: normalizedDate,
        occurredAt: normalizedDate,
        description: rawDesc,
        rawDescription: rawDesc,
        normalizedDescription: normDesc,
        normalizedMerchant: normDesc,
        amount: parsedAmount,
        direction,
        category: categorySuggestion.categoryName,
        suggestedCategoryId: categorySuggestion.categoryId,
        confidence: categorySuggestion.confidence,
        source: categorySuggestion.source,
        status: itemStatus,
        account: bankName,
        externalHash: hash,
        isDuplicate,
        isValid: true
      });
    }

    res.json({
      summary: {
        totalRows,
        validRows,
        duplicateRows,
        invalidRows,
        needsReviewRows
      },
      previewItems
    });
  } catch (err: any) {
    res.status(500).json({ error: "Импорт боловсруулахад алдаа гарлаа. " + err.message });
  }
});

// Confirm Importer Bulk Rows Saver
app.post("/api/transactions/import-confirm", authenticateToken, (req, res) => {
  try {
    const userId = (req as any).userId;
    const { items = [] } = req.body;

    if (items.length === 0) {
      return res.status(400).json({ error: "Хадгалах шинэ гүйлгээ үүсээгүй байна." });
    }

    const db = readDB();
    const existingHashes = new Set(db.transactions.filter(t => t.userId === userId).map(t => t.externalHash));
    
    let addedCount = 0;
    let skippedCount = 0;

    for (const item of items) {
      // Validate unique hash preventing double import duplicates
      if (existingHashes.has(item.externalHash)) {
        skippedCount++;
        continue;
      }

      const freshTx = {
        id: "tx_" + crypto.randomUUID(),
        userId,
        description: (item.description || "Импортолсон гүйлгээ").toString().trim(),
        normalizedDescription: (item.normalizedDescription || item.description || "Импортолсон гүйлгээ").toString().trim(),
        amount: isNaN(Number(item.amount)) ? 0 : Math.round(Number(item.amount)),
        direction: (item.direction || 'expense') as 'income' | 'expense' | 'transfer',
        category: item.category || "Бусад",
        occurredAt: item.date || new Date().toISOString().split('T')[0],
        account: item.account || "Импорт карт",
        note: item.note || "",
        externalHash: item.externalHash || `hash_${crypto.randomUUID().slice(0, 8)}`,
        createdAt: new Date().toISOString()
      };

      db.transactions.push(freshTx);
      existingHashes.add(item.externalHash);
      addedCount++;
    }

    writeDB(db);
    res.json({
      success: true,
      addedCount,
      skippedCount
    });
  } catch (err: any) {
    res.status(500).json({ error: "Гүйлгээнүүдийг хадгалахад алдаа гарлаа: " + err.message });
  }
});

// Intelligent Mongolian Financial Advisor Reports using Gemini
app.post("/api/gemini/analyze", authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).userId;
    const { transactions, budgets, customMessage, actionType } = req.body;

    let prompt = `You are a certified professional financial coach and wealth planner specialized in Mongolian economics, tax plans (like EBARIMT/НӨАТ refund), salary employee struggles, and household budgeting.
Analyze the following personal finance metrics for the current month:

Current Budgets set by this user (values in MNT / ₮):
${JSON.stringify(budgets || [], null, 2)}

Confirmed Transaction ledger (values in MNT / ₮):
${JSON.stringify(transactions || [], null, 2)}
`;

    if (actionType === "overall") {
      prompt += `
Please analyze their monthly expenditures completely.
Your goals:
1. Provide a short, super-friendly, encouraging Mongolian evaluation of their current financial status/budget compliance.
2. Outline specific budget categories that are close to or already exceeding their limits, providing helpful MNT values.
3. Suggest 3 highly optimized, actionable, and culturally relevant recommendations to increase their savings rate under the Mongolian retail/dining atmosphere (e.g., shopping at Nomin/Emart vs smaller convenience store chains like CU/GS25).
`;
    } else if (actionType === "saving") {
      prompt += `
Suggest highly actionable cash-saving hacks specifically engineered for Mongolians.
Focus factors is reducing premium retail, cab costs (like UBCab), mobile packages (Unitel/Mobicom/Skytel), or coffee/snack spending patterns at CU/GS25. Encourage setting aside savings right after receipt of Tsaling (Salary). List 3 clear, witty, highly specific points.
`;
    } else if (actionType === "custom") {
      prompt += `
User has a specific query: "${customMessage}".
Please address this question comprehensively using the user's Mongolian budget contexts. Speak like a friendly coach.
`;
    }

    prompt += `
\nRequirements:
- ALWAYS respond in MONGOLIAN language.
- Structure it in professional yet warm friendly formatting with Markdown headlines, bold texts, and bullet lists.
- Keep total word count around 150-300 words.
- Always use the Mongolian currency Tugrik symbol (₮) when mentioning MNT amounts. Format numbers beautifully with spaces (e.g., 200 000₮).
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
    });

    res.json({ text: response.text });
  } catch (error: any) {
    console.error("Gemini Advisor Exception Error:", error);
    res.status(500).json({ error: "Алдаа: Gemini хиймэл оюуны хариулт бэлтгэхэд алдаа гарлаа. " + error.message });
  }
});

// Vite Integration inside Express
if (process.env.NODE_ENV !== "production") {
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
} else {
  const distPath = path.join(process.cwd(), "dist");
  app.use(express.static(distPath));
  app.get("*", (req, res) => {
    res.sendFile(path.join(distPath, "index.html"));
  });
}

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
