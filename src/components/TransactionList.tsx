import { useState } from "react";
import { Transaction } from "../types";
import { formatMNT } from "./FinancialStats";
import { 
  Search, 
  Trash2, 
  Utensils, 
  Car, 
  Home as HomeIcon, 
  Film, 
  Zap, 
  PhoneCall, 
  Briefcase, 
  Wallet,
  Coins,
  ShieldAlert,
  ArrowRightLeft,
  FileSpreadsheet,
  GraduationCap,
  Shirt,
  Sparkles
} from "lucide-react";

interface ListProps {
  transactions: Transaction[];
  onDeleteTransaction: (id: string) => void;
}

export default function TransactionList({ transactions, onDeleteTransaction }: ListProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterDirection, setFilterDirection] = useState<"all" | "income" | "expense" | "transfer">("all");
  const [filterCategory, setFilterCategory] = useState("All");

  // Dynamically resolve unique categories present in the current transactions
  const availableCategories = ["All", ...Array.from(new Set(transactions.map(t => t.category).filter(Boolean)))];

  // Map appropriate Category icons
  const getCategoryIcon = (category: string, direction: string) => {
    if (direction === "transfer") return <ArrowRightLeft className="h-4 w-4 text-indigo-500" />;
    if (direction === "income") return <Briefcase className="h-4 w-4 text-emerald-500" />;
    
    switch (category) {
      case "Хоол":
        return <Utensils className="h-4 w-4 text-orange-500" />;
      case "Хүнс":
        return <Coins className="h-4 w-4 text-emerald-500" />;
      case "Тээвэр":
        return <Car className="h-4 w-4 text-blue-500" />;
      case "Утас / Интернэт":
        return <PhoneCall className="h-4 w-4 text-indigo-500" />;
      case "Түрээс":
        return <HomeIcon className="h-4 w-4 text-violet-500" />;
      case "Зээл":
        return <ShieldAlert className="h-4 w-4 text-rose-500" />;
      case "Энтертайнмент":
        return <Film className="h-4 w-4 text-pink-500" />;
      case "Эрүүл мэнд":
        return <Zap className="h-4 w-4 text-amber-500" />;
      case "Хувцас":
        return <Shirt className="h-4 w-4 text-emerald-400" />;
      case "Боловсрол":
        return <GraduationCap className="h-4 w-4 text-yellow-600" />;
      default:
        return <Wallet className="h-4 w-4 text-slate-400" />;
    }
  };

  const getCategoryColor = (category: string, direction: string) => {
    if (direction === "transfer") return "bg-indigo-50 text-indigo-700 border-indigo-100/40";
    if (direction === "income") return "bg-emerald-50 text-emerald-700 border-emerald-100/40";
    
    switch (category) {
      case "Хоол":
        return "bg-orange-50 text-orange-700 border-orange-100/40";
      case "Хүнс":
        return "bg-emerald-50 text-emerald-700 border-emerald-100/40";
      case "Тээвэр":
        return "bg-blue-50 text-blue-700 border-blue-100/50";
      case "Утас / Интернэт":
        return "bg-indigo-50 text-indigo-700 border-indigo-100/50";
      case "Түрээс":
        return "bg-violet-50 text-violet-700 border-violet-100/50";
      case "Зээл":
        return "bg-rose-50 text-rose-700 border-rose-100/50";
      case "Энтертайнмент":
        return "bg-pink-50 text-pink-700 border-pink-100/50";
      case "Эрүүл мэнд":
        return "bg-amber-50 text-amber-700 border-amber-100/50";
      case "Хувцас":
        return "bg-emerald-50 text-emerald-700 border-emerald-100/50";
      case "Боловсрол":
        return "bg-yellow-50 text-yellow-800 border-yellow-100/50";
      default:
        return "bg-slate-50 text-slate-600 border-slate-200/50";
    }
  };

  // Filter transaction list
  const filteredTransactions = transactions.filter((t) => {
    const matchesSearch = 
      t.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.note && t.note.toLowerCase().includes(searchQuery.toLowerCase())) ||
      t.account.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesDirection = filterDirection === "all" || t.direction === filterDirection;
    const matchesCategory = filterCategory === "All" || t.category === filterCategory;
    return matchesSearch && matchesDirection && matchesCategory;
  });

  const formatDirectionLabel = (dir: string) => {
    if (dir === "income") return "Орлого";
    if (dir === "expense") return "Зарлага";
    return "Шилжүүлэг";
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr + "T00:00:00");
      return d.toLocaleDateString("mn-MN", { month: "short", day: "numeric", year: "numeric" });
    } catch {
      return dateStr;
    }
  };

  const isImported = (hash: string) => {
    // Standard manual transactions use a hash starting with 'manual_'
    return !hash.startsWith("manual_");
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col h-full" id="ledger-card">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="text-base font-extrabold font-display text-slate-800">Бүх Гүйлгээнүүд</h3>
          <p className="text-[10px] text-slate-400">Таны баталгаажсан саналууд болон гараар нэмсэн түүх</p>
        </div>

        {/* Direction segment tabs */}
        <div className="flex bg-slate-100 p-0.5 rounded-xl border border-slate-200/50 self-start md:self-auto" id="filter-direction-tabs">
          {(["all", "income", "expense", "transfer"] as const).map((dir) => (
            <button
              key={dir}
              onClick={() => setFilterDirection(dir)}
              className={`px-3 py-1 text-[10px] font-bold rounded-lg uppercase transition-all cursor-pointer ${
                filterDirection === dir
                  ? "bg-white text-slate-900 shadow-3xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {dir === "all" ? "БҮГД" : dir === "income" ? "Орлого" : dir === "expense" ? "Зарлага" : "Шилжүүлэг"}
            </button>
          ))}
        </div>
      </div>

      {/* Advanced filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4" id="ledger-query-filters">
        <div className="relative">
          <span className="absolute left-3 top-2 text-slate-400">
            <Search className="h-3.5 w-3.5" />
          </span>
          <input
            type="text"
            placeholder="Утга, данс эсвэл тэмдэглэл хайх..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 focus:bg-white text-slate-800 transition-all"
            id="search-transactions"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block whitespace-nowrap">
            Ангиллаар:
          </span>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 focus:bg-white text-slate-700 transition-all"
            id="filter-category"
          >
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === "All" ? "Бүх ангилал" : cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Ledger Scrollport */}
      <div className="flex-1 overflow-y-auto max-h-[360px] pr-1 space-y-2 mt-1" id="transaction-items-list">
        {filteredTransactions.length === 0 ? (
          <div className="text-center py-12 text-slate-400" id="empty-state-notice">
            <FileSpreadsheet className="h-10 w-10 mx-auto stroke-1 text-slate-350 mb-2 opacity-60" />
            <p className="text-xs font-semibold text-slate-650">Гүйлгээ олдсонгүй</p>
            <p className="text-[10px] opacity-75 mt-0.5">Шүүлтүүрээ солих эсвэл шинээр гүйлгээ үүсгэнэ үү.</p>
          </div>
        ) : (
          filteredTransactions.map((t) => (
            <div
              key={t.id}
              className="group flex items-center justify-between p-3.5 bg-slate-50 hover:bg-slate-100/50 border border-slate-200/30 rounded-xl transition-all"
              id={`transaction-row-${t.id}`}
            >
              <div className="flex items-center gap-3">
                <span className="h-9 w-9 rounded-xl bg-white flex items-center justify-center border border-slate-200/50 shadow-3xs flex-shrink-0">
                  {getCategoryIcon(t.category, t.direction)}
                </span>
                
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h4 className="text-xs font-bold text-slate-850 group-hover:text-slate-900 leading-tight">
                      {t.description}
                    </h4>
                    {isImported(t.externalHash) && (
                      <span className="text-[8px] bg-indigo-50 text-indigo-600 px-1 py-0.2 rounded-md font-bold uppercase tracking-wider flex items-center gap-0.5" title="Банкны хуулгаас импортлогдсон">
                        <Sparkles className="h-2 w-2" /> ИМПОРТ
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-[10px] text-slate-400 font-medium">
                      {formatDate(t.occurredAt)}
                    </span>
                    <span className="h-1 w-1 bg-slate-300 rounded-full" />
                    <span className="text-[10px] text-slate-500 font-bold whitespace-nowrap mb-0.5 bg-slate-100 px-1.5 py-0.2 rounded-md">
                      {t.account}
                    </span>
                    {t.category && (
                      <>
                        <span className="h-1 w-1 bg-slate-300 rounded-full" />
                        <span className={`text-[10px] px-1.5 py-0.2 rounded-md font-bold uppercase tracking-wide border ${getCategoryColor(t.category, t.direction)}`}>
                          {t.category}
                        </span>
                      </>
                    )}
                    {t.note && (
                      <>
                        <span className="h-1 w-1 bg-slate-300 rounded-full" />
                        <span className="text-[10px] italic text-slate-400 select-text">
                          {t.note}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 flex-shrink-0 ml-2">
                <span className={`text-xs font-black font-display ${t.direction === "income" ? "text-emerald-600" : t.direction === "transfer" ? "text-slate-600" : "text-slate-900"}`}>
                  {t.direction === "income" ? "+" : t.direction === "transfer" ? "" : "-"}
                  {formatMNT(t.amount)}
                </span>
                <button
                  onClick={() => onDeleteTransaction(t.id)}
                  className="p-1.5 text-slate-300 hover:text-rose-600 rounded-lg hover:bg-white border border-transparent hover:border-slate-200 transition-all opacity-100 md:opacity-0 group-hover:opacity-100 cursor-pointer"
                  title="Устгах"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
