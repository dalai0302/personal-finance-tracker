import React, { useState, useEffect, useCallback, FormEvent } from "react";
import { User, Transaction, Category, Budget, Account, RecurringTransaction } from "./types";
import { mapKeys } from "./lib/mapKeys";
import FinancialStats from "./components/FinancialStats";
import TransactionForm from "./components/TransactionForm";
import TransactionList from "./components/TransactionList";
import CategoryVisualizer from "./components/CategoryVisualizer";
import BudgetProgress from "./components/BudgetProgress";
import BudgetCoach from "./components/BudgetCoach";
import CategoryManager from "./components/CategoryManager";
import StatementImporter from "./components/StatementImporter";
import SavingsGoals from "./components/SavingsGoals";
import AccountManager from "./components/AccountManager";
import RecurringManager from "./components/RecurringManager";

// Lucide Icons for pristine Geometric theme matching
import { 
  LogOut, 
  Mail, 
  Lock, 
  Sparkles,
  RefreshCw,
  LayoutDashboard,
  Wallet,
  Building,
  ArrowRightLeft,
  Settings,
  FolderCode,
  User as UserIcon,
  PiggyBank,
  CheckCircle,
  Clock,
  Repeat,
  Landmark,
} from "lucide-react";

export default function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("tugrug_token"));
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Core global data states
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [recurring, setRecurring] = useState<RecurringTransaction[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [authError, setAuthError] = useState("");
  const [notification, setNotification] = useState<{ type: "error" | "success"; message: string } | null>(null);
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [isRegistering, setIsRegistering] = useState(false);

  // Tab switching state modeling the left nav sidebar of Geometric Balance
  const [activeTab, setActiveTab] = useState<"dashboard" | "import" | "categories" | "budgets" | "coaching" | "accounts" | "recurring">("dashboard");

  // Authentication profile retriever
  useEffect(() => {
    async function initUser() {
      if (!token) {
        setAuthLoading(false);
        return;
      }
      try {
        const res = await fetch("/api/auth/me", {
          headers: { "Authorization": `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.user) {
          setUser(data.user);
        } else {
          // Token expired
          setToken(null);
          localStorage.removeItem("tugrug_token");
        }
      } catch {
        // Safe fallback
      } finally {
        setAuthLoading(false);
      }
    }
    initUser();
  }, [token]);

  const fetchAppData = useCallback(async () => {
    if (!token || !user) return;
    setSyncing(true);
    try {
      const headers = { "Authorization": `Bearer ${token}` };

      // 1. Fetch Categories
      const resCats = await fetch("/api/categories", { headers });
      const dataCats = mapKeys(await resCats.json()) as Category[];
      setCategories(dataCats);

      // 2. Fetch Budgets
      const resBudgets = await fetch("/api/budgets", { headers });
      const dataBudgets = mapKeys(await resBudgets.json()) as Budget[];

      // Ensure standard budgets are default-filled
      const expenseCats = dataCats.filter((c: Category) => c.type === "expense");
      const completeBudgets: Budget[] = [];

      for (const cat of expenseCats) {
        const found = dataBudgets.find((b: Budget) => b.category === cat.name);
        if (found) {
          completeBudgets.push(found);
        } else {
          completeBudgets.push({
            id: `budget_auto_${cat.id}`,
            userId: user?.id || "",
            category: cat.name,
            limit: 300000 // Standard default monthly target
          });
        }
      }
      setBudgets(completeBudgets);

      // 3. Fetch Accounts
      const resAcc = await fetch("/api/accounts", { headers });
      if (resAcc.ok) setAccounts(mapKeys(await resAcc.json()));

      // 4. Fetch Recurring Transactions
      const resRec = await fetch("/api/recurring-transactions", { headers });
      if (resRec.ok) setRecurring(mapKeys(await resRec.json()));

      // 5. Fetch Transactions
      const resTx = await fetch("/api/transactions?limit=100", { headers });
      const dataTx = mapKeys(await resTx.json());
      const txList = Array.isArray(dataTx) ? dataTx : (dataTx.transactions || []);
      const sorted = (txList as Transaction[]).sort((a,b) => b.occurredAt.localeCompare(a.occurredAt));
      setTransactions(sorted);

    } catch (err) {
      console.error("Failed loading data from server:", err);
    } finally {
      setSyncing(false);
    }
  }, [token, user]);

  // Synchronize data tables on change
  useEffect(() => {
    if (user && token) {
      fetchAppData();
    }
  }, [user, token, fetchAppData]);

  // Auth mutations
  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError("");

    if (!emailInput.trim() || !passwordInput.trim()) {
      setAuthError("Бүх талбарыг оруулна уу.");
      return;
    }

    const endpoint = isRegistering ? "/api/auth/register" : "/api/auth/login";

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailInput.trim(), password: passwordInput.trim() })
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Алдаа гарлаа. Мэдээллээ шалгана уу.");
      }

      localStorage.setItem("tugrug_token", data.token);
      setToken(data.token);
      setUser(data.user);
    } catch (err: any) {
      setAuthError(err?.message || "Хүсэлт боловсруулахад саатал гарлаа.");
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` }
      });
    } catch {}
    localStorage.removeItem("tugrug_token");
    setToken(null);
    setUser(null);
    setTransactions([]);
    setCategories([]);
    setBudgets([]);
    setActiveTab("dashboard");
  };

  // Add manually logged transaction of user
  const handleAddManualTransaction = async (data: {
    amount: number;
    direction: 'income' | 'expense' | 'transfer';
    category: string;
    description: string;
    occurredAt: string;
    account: string;
    note?: string;
  }): Promise<boolean> => {
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          ...data,
          externalHash: `manual_${Date.now()}`
        })
      });
      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || "Мэдээллийг хадгалахад алдаа гарлаа.");
      }
      await fetchAppData();
      setNotification({ type: "success", message: "Гүйлгээ амжилттай нэмэгдлээ!" });
      setTimeout(() => setNotification(null), 3000);
      return true;
    } catch (err: any) {
      setNotification({ type: "error", message: err.message });
      setTimeout(() => setNotification(null), 5000);
      return false;
    }
  };

  // Delete specific validated transaction from DB
  const handleDeleteTransaction = async (id: string) => {
    if (!confirm("Энэ гүйлгээг бүртгэлээс бүрмөсөн хасах уу?")) return;
    try {
      const res = await fetch(`/api/transactions/${id}`, {
        method: "DELETE",
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.ok) {
        await fetchAppData();
      } else {
        const data = await res.json();
        alert(data.error || "Алдаа гарлаа.");
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Create custom categories
  const handleCreateCategory = async (name: string, type: 'income' | 'expense') => {
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ name, type })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Ангилал үүсгэхэд алдаа гарлаа.");
    }
    await fetchAppData();
  };

  // Inline edit of category labels
  const handleEditCategory = async (id: string, newName: string) => {
    const res = await fetch(`/api/categories/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ name: newName })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Алдаа.");
    }
    await fetchAppData();
  };

  // Remove personalized custom category
  const handleDeleteCategory = async (id: string) => {
    const res = await fetch(`/api/categories/${id}`, {
      method: "DELETE",
      headers: { "Authorization": `Bearer ${token}` }
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Уг ангиллыг устгах боломжгүй байна.");
    }
    await fetchAppData();
  };

  // Add / Edit overall budgets for category caps
  const handleUpdateBudget = async (category: string, newLimit: number) => {
    const res = await fetch("/api/budgets", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ category, limit: newLimit })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Төсвийн хувиарлалт амжилтгүй боллоо.");
    }
    await fetchAppData();
  };

  // loading view
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center font-sans">
        <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center mb-4">
          <div className="w-4 h-4 bg-white rounded-sm rotate-45 animate-spin"></div>
        </div>
        <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest animate-pulse">Төгрөг систем ачаалж байна...</p>
      </div>
    );
  }

  // --- UNAUTHENTICATED LANDING SECTION ---
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 font-sans select-none" id="auth-portal-screener">
        <div className="w-full max-w-md bg-white border border-slate-200/60 rounded-3xl p-8 shadow-2xl shadow-indigo-100/30 flex flex-col transition-all duration-300">
          
          {/* Equinox geometric inspired logo */}
          <div className="flex items-center gap-2.5 mb-8 justify-center">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center shadow-md shadow-indigo-300/30">
              <div className="w-4 h-4 bg-white rounded-sm rotate-45"></div>
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900 font-display">Төгрөг</span>
          </div>

          <div className="text-center mb-6">
            <h1 className="text-lg font-extrabold font-display text-slate-850 tracking-tight" id="auth-headline-title">
              {isRegistering ? "Бүртгэл Үүсгэх" : "Хувийн Санхүүгээ Жолоодох"}
            </h1>
            <p className="text-xs text-slate-400 mt-1.5 font-medium leading-relaxed">
              {isRegistering 
                ? "Хөрвүүлэлт хийж, төсвийн зохистой хязгаар тохируулан эхэлнэ үү" 
                : "Монгол улсын цалингийн ухаалаг хяналтын системд тавтай морилно уу"}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4" id="auth-main-form-panel">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Имэйл хаяг</label>
              <div className="relative">
                <span className="absolute left-3 top-3 text-slate-400">
                  <Mail className="h-4 w-4" />
                </span>
                <input
                  type="email"
                  placeholder="name@domain.mn"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 focus:bg-white text-slate-800 transition-all font-semibold"
                  id="auth-email-input"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 font-sans">Нууц үг</label>
              <div className="relative">
                <span className="absolute left-3 top-3 text-slate-400">
                  <Lock className="h-4 w-4" />
                </span>
                <input
                  type="password"
                  placeholder="******"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-505 focus:bg-white text-slate-800 transition-all font-semibold"
                  id="auth-password-input"
                  required
                />
              </div>
            </div>

            {authError && (
              <p className="text-xs text-rose-600 font-bold bg-rose-50 border border-rose-100 p-3 rounded-xl leading-normal text-left">
                ⚠️ {authError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs uppercase tracking-wider shadow-lg shadow-indigo-100 cursor-pointer active:scale-[0.98]"
              id="auth-action-btn"
            >
              {isRegistering ? "Бүртгүүлэх" : "Нэвтрэх"}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100 text-center">
            <button
              type="button"
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer transition-colors"
              onClick={() => {
                setIsRegistering(!isRegistering);
                setAuthError("");
              }}
              id="auth-toggle-selection-btn"
            >
              {isRegistering 
                ? "Акаунттай бол энд дарж нэвтэрнэ үү" 
                : "Шинэ хэрэглэгч үү? Сар тутмын бүртгэл үүсгэх"}
            </button>
          </div>

        </div>
      </div>
    );
  }

  // --- STRUCTURED MASTER SCREEN (AUTHENTICATED PREVIEWS UNDER GEOMETRIC THEME) ---
  return (
    <div className="w-full h-screen bg-slate-50 flex overflow-hidden font-sans text-slate-900" id="master-geometric-root">
      
      {/* 1. Sidebar Navigation (Extract of Geometric Balance HTML aside element) */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col flex-shrink-0" id="sidebar-geometry-aside">
        
        {/* Sidebar Header Logo */}
        <div className="p-8">
          <div className="flex items-center gap-2 mb-8">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center shadow-md shadow-indigo-200/40">
              <div className="w-4 h-4 bg-white rounded-sm rotate-45"></div>
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-800 font-display">Төгрөг</span>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1" id="sidebar-vertical-nav-container">
            <button
              onClick={() => setActiveTab("dashboard")}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold tracking-wide transition-all uppercase cursor-pointer ${
                activeTab === "dashboard"
                  ? "bg-indigo-50 text-indigo-700 font-extrabold"
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
              }`}
            >
              <div className={`w-2 h-2 rounded-full ${activeTab === "dashboard" ? "bg-indigo-650" : "bg-slate-300"}`}></div>
              Хянах самбар
            </button>

            <button
              onClick={() => setActiveTab("import")}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold tracking-wide transition-all uppercase cursor-pointer ${
                activeTab === "import"
                  ? "bg-indigo-50 text-indigo-700 font-extrabold"
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
              }`}
              id="sidebar-btn-importer"
            >
              <div className={`w-2 h-2 rounded-full ${activeTab === "import" ? "bg-indigo-650" : "bg-slate-300"}`}></div>
              Хуулга Хөрвүүлэх
            </button>

            <button
              onClick={() => setActiveTab("accounts")}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold tracking-wide transition-all uppercase cursor-pointer ${
                activeTab === "accounts"
                  ? "bg-indigo-50 text-indigo-700 font-extrabold"
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
              }`}
            >
              <div className={`w-2 h-2 rounded-full ${activeTab === "accounts" ? "bg-indigo-650" : "bg-slate-300"}`}></div>
              Данс
            </button>

            <button
              onClick={() => setActiveTab("recurring")}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold tracking-wide transition-all uppercase cursor-pointer ${
                activeTab === "recurring"
                  ? "bg-indigo-50 text-indigo-700 font-extrabold"
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
              }`}
            >
              <div className={`w-2 h-2 rounded-full ${activeTab === "recurring" ? "bg-indigo-650" : "bg-slate-300"}`}></div>
              Давталт
            </button>

            <button
              onClick={() => setActiveTab("categories")}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold tracking-wide transition-all uppercase cursor-pointer ${
                activeTab === "categories"
                  ? "bg-indigo-50 text-indigo-700 font-extrabold"
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
              }`}
            >
              <div className={`w-2 h-2 rounded-full ${activeTab === "categories" ? "bg-indigo-650" : "bg-slate-300"}`}></div>
              Категори сав
            </button>

            <button
              onClick={() => setActiveTab("budgets")}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold tracking-wide transition-all uppercase cursor-pointer ${
                activeTab === "budgets"
                  ? "bg-indigo-50 text-indigo-700 font-extrabold"
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
              }`}
            >
              <div className={`w-2 h-2 rounded-full ${activeTab === "budgets" ? "bg-indigo-600" : "bg-slate-300"}`}></div>
              Төсөв Хязгаар
            </button>

            <button
              onClick={() => setActiveTab("coaching")}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold tracking-wide transition-all uppercase cursor-pointer ${
                activeTab === "coaching"
                  ? "bg-indigo-50 text-indigo-700 font-extrabold"
                  : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
              }`}
            >
              <div className={`w-2 h-2 rounded-full ${activeTab === "coaching" ? "bg-indigo-600" : "bg-slate-300"}`}></div>
              Gemini коуч
            </button>
          </nav>
        </div>

        {/* User Account Details frame lower */}
        <div className="mt-auto p-8 border-t border-slate-100 flex flex-col gap-4">
          <div className="flex items-center gap-3 select-text">
            <span className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200/50 hover:border-slate-300 flex items-center justify-center text-indigo-600 font-extrabold shadow-xs flex-shrink-0">
              <UserIcon className="h-4.5 w-4.5" />
            </span>
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-semibold text-slate-800 truncate" title={user.email}>{user.email}</span>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-0.5 leading-none">Таны Сvлжээ</span>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="w-full py-2 bg-slate-50 hover:bg-rose-50 text-slate-550 hover:text-rose-600 rounded-xl text-[10px] font-bold uppercase border border-slate-200/25 transition-all text-center flex items-center justify-center gap-1.5 cursor-pointer"
            id="sidebar-sign-out-btn"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Гарах</span>
          </button>
        </div>

      </aside>

      {/* 2. Main Content Workspace */}
      <main className="flex-1 flex flex-col p-10 overflow-y-auto min-w-0" id="main-structured-container">
        
        {/* Dynamic header row aligning details */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-end mb-10 gap-4" id="canvas-header-flow">
          <div>
            <h1 className="text-3xl font-bold mb-1 tracking-tight" id="canvas-header-title">
              {activeTab === "dashboard" && "Сарын Тойм Мэдээлэл"}
              {activeTab === "import" && "Хуулга Хөрвүүлэлт"}
              {activeTab === "accounts" && "Дансны Мэдээлэл"}
              {activeTab === "recurring" && "Давтагдах Гүйлгээнүүд"}
              {activeTab === "categories" && "Захиалгат Ангилал"}
              {activeTab === "budgets" && "Төсвийн Лимит Хяналт"}
              {activeTab === "coaching" && "Gemini Санхүүгийн Коуч"}
            </h1>
            <p className="text-slate-400 font-medium text-sm select-text">
              {activeTab === "dashboard" && `Сайн байна уу, өнөөдрийн байдлаарх таны хувийн тойм`}
              {activeTab === "import" && "Хаан банк / Голомт банкны Excel/CSV хуулгыг уншуулж автоматжуулаарай"}
              {activeTab === "accounts" && "Банк болон бэлэн дансуудаа бүртгэж, үлдэгдлийг хянах"}
              {activeTab === "recurring" && "Түрээс, цалин, сарын төлбөр зэрэг тогтмол гүйлгээнүүдээ автоматжуулах"}
              {activeTab === "categories" && "Санхүүгийн зарцуулалтад уялдуулах хувийн категори сагс"}
              {activeTab === "budgets" && "Алдагдалгүй санхүү бүрдүүлэх гарц, төлөвлөгөө болон хэмнэлтийн зорилт"}
              {activeTab === "coaching" && "Хиймэл оюун ашиглан хуримтлал үүсгэх, зээл дарах, татварын сувгууд асуух"}
            </p>
          </div>

          <div className="flex gap-4 self-start md:self-auto" id="canvas-header-actions">
            {syncing && (
              <div className="bg-amber-100 border border-amber-200 text-amber-800 text-[9px] font-bold uppercase tracking-widest px-3 py-2 rounded-xl flex items-center gap-1 animate-pulse">
                <RefreshCw className="h-3 w-3 animate-spin" />
                Синхрон...
              </div>
            )}
            
            <div className="bg-white border border-slate-200 px-4 py-2 rounded-xl flex items-center gap-2 text-xs font-bold font-sans shadow-xs select-none">
              <Clock className="h-4 w-4 text-slate-400" />
              <span>{new Date().toLocaleDateString("mn-MN", { year: "numeric", month: "short", day: "numeric" })}</span>
            </div>

            {activeTab !== "import" && (
              <button
                onClick={() => setActiveTab("import")}
                className="bg-indigo-600 text-white hover:bg-indigo-700 font-semibold px-6 py-2 rounded-xl shadow-lg shadow-indigo-200 text-xs uppercase tracking-wide cursor-pointer active:scale-[0.98] transition-all flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>+ Хуулга уншуулах</span>
              </button>
            )}
          </div>
        </header>

        {/* Notification Toast */}
        {notification && (
          <div
            className={`fixed top-6 right-6 z-50 px-5 py-3 rounded-2xl shadow-2xl text-xs font-bold border transition-all animate-fadeIn ${
              notification.type === "error"
                ? "bg-rose-50 text-rose-800 border-rose-200"
                : "bg-emerald-50 text-emerald-800 border-emerald-200"
            }`}
          >
            {notification.message}
          </div>
        )}

        {/* Global Financial metrics cards display area */}
        <div className="mb-8 select-text" id="financial-metric-cards-container">
          <FinancialStats transactions={transactions} />
        </div>

        {/* Dynamic Inner screens loaded accordingly user switches vertical tabs */}
        <div className="flex-1 min-h-0" id="main-content-swapping-panel">
          
          {/* VIEWPORT 1: PRIMARY DASHBOARD */}
          {activeTab === "dashboard" && (
            <div className="grid grid-cols-12 gap-8 h-full" id="inner-dashboard-grid">
              
              {/* Top / Left part of Dashboard grid (Spending Analysis chart space & AI Advice panel) (8cols) */}
              <div className="col-span-12 lg:col-span-8 flex flex-col gap-8" id="left-stack">
                <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-1 flex-1">
                  <CategoryVisualizer transactions={transactions} />
                </div>
                
                <div className="flex-1 lg:flex-none">
                  <BudgetCoach transactions={transactions} budgets={budgets} token={token} />
                </div>
              </div>

              {/* Right part of Dashboard grid (Manual inputs logger, budgets progress lists) (4cols) */}
              <div className="col-span-12 lg:col-span-4 flex flex-col gap-8" id="right-stack">
                <TransactionForm categories={categories} onAddTransaction={handleAddManualTransaction} />
                
                <BudgetProgress budgets={budgets} transactions={transactions} onUpdateBudget={handleUpdateBudget} />

                <div className="flex-1 min-h-[300px]">
                  <TransactionList transactions={transactions} onDeleteTransaction={handleDeleteTransaction} />
                </div>
              </div>

            </div>
          )}

          {/* VIEWPORT 2: STATEMENT IMPORTER */}
          {activeTab === "import" && (
            <div className="h-full animate-fadeIn" id="inner-importer-viewport">
              <StatementImporter token={token} categories={categories} onImportComplete={fetchAppData} />
            </div>
          )}

          {/* VIEWPORT 3: ACCOUNTS MANAGEMENT */}
          {activeTab === "accounts" && (
            <div className="animate-fadeIn" id="inner-accounts-viewport">
              <AccountManager token={token} />
            </div>
          )}

          {/* VIEWPORT 4: RECURRING TRANSACTIONS */}
          {activeTab === "recurring" && (
            <div className="animate-fadeIn" id="inner-recurring-viewport">
              <RecurringManager token={token} />
            </div>
          )}

          {/* VIEWPORT 5: CUSTOM CATEGORIES MANAGEMENT */}
          {activeTab === "categories" && (
            <div className="h-full animate-fadeIn" id="inner-categories-viewport">
              <CategoryManager 
                categories={categories}
                onCreateCategory={handleCreateCategory}
                onEditCategory={handleEditCategory}
                onDeleteCategory={handleDeleteCategory}
              />
            </div>
          )}

          {/* VIEWPORT 6: BUDGETING CONTROL CENTER */}
          {activeTab === "budgets" && (
            <div className="space-y-8 animate-fadeIn" id="inner-budgets-viewport">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <BudgetProgress budgets={budgets} transactions={transactions} onUpdateBudget={handleUpdateBudget} />

                <div className="bg-white p-8 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between" id="budges-guide-card">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-800 mb-4 flex items-center gap-2">
                      <PiggyBank className="h-5 w-5 text-indigo-600" />
                      Төсвийн төлөвлөгөө заавар
                    </h3>
                    <div className="space-y-4 text-xs text-slate-500 leading-relaxed">
                      <p>
                        Апп нь танд тулгарч болох хэтрэлтийг урьдчилан удирдах боломж олгоно. Өөрийн зардлууд руу анхаарч дараах системийн үндсэн ангиллуудад өөрийн хөзрийг тохируулж удирдна уу:
                      </p>
                      <ul className="list-disc ml-5 space-y-1.5 font-medium text-slate-600 font-sans">
                        <li><strong>Хоол</strong>: Сард CU/GS25, сүлжээ дэлгүүр, кофе шопийн зардлын дүн.</li>
                        <li><strong>Хүнс</strong>: Nomin, Emart зэрэг дэлгүүрээс авах амьдралын чухал зардлууд.</li>
                        <li><strong>Тээвэр</strong>: Сар тутмын такси, автобус, UBCab болон шатахууны хэрэглээ.</li>
                        <li><strong>Утас / Интернэт</strong>: Гар утасны багц, интернэт суваг, сарын гэрээт зардлууд.</li>
                      </ul>
                    </div>
                  </div>

                  <div className="bg-indigo-50/50 p-5 rounded-2xl border border-indigo-100/40 mt-6 md:mt-4">
                    <h4 className="text-xs font-bold text-indigo-900 flex items-center gap-1.5 mb-2">
                      <Sparkles className="h-4 w-4 text-indigo-500" />
                      Төсвийн хяналтын туслах
                    </h4>
                    <p className="text-[10px] text-indigo-950 font-medium leading-relaxed">
                      Гүйлгээний тоо өсөх явцад ангиллын дагуу хэтрэлт үүсвэл зөвлөгч танд зардлаа хэрхэн хэмнэх талаар санал зөвлөгөө бэлдэж удирдна.
                    </p>
                  </div>
                </div>
              </div>

              {/* SAVINGS GOALS INTERACTION */}
              <SavingsGoals token={token} />
            </div>
          )}

          {/* VIEWPORT 7: AI ADVISORY GURU COCKPIT */}
          {activeTab === "coaching" && (
            <div className="max-w-2xl mx-auto h-full" id="inner-coaching-viewport">
              <BudgetCoach transactions={transactions} budgets={budgets} token={token} />
            </div>
          )}

        </div>

        {/* Global Small Footer */}
        <footer className="mt-12 py-4 border-t border-slate-100/80 text-center select-none" id="canvas-footer">
          <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider select-none">
            &copy; {new Date().getFullYear()} ТӨГРӨГ™ Санхүүгийн Нэгдсэн Платформ. All rights reserved.
          </p>
        </footer>

      </main>
    </div>
  );
}
