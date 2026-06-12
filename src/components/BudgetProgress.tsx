import { useState } from "react";
import { Budget, Transaction } from "../types";
import { formatMNT } from "./FinancialStats";
import { PiggyBank, Edit2, Check, Percent } from "lucide-react";

interface BudgetProps {
  budgets: Budget[];
  transactions: Transaction[];
  onUpdateBudget: (category: string, newLimit: number) => Promise<void>;
}

export default function BudgetProgress({ budgets, transactions, onUpdateBudget }: BudgetProps) {
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [loading, setLoading] = useState(false);

  const getExpensesByCategory = (category: string) => {
    return transactions
      .filter((t) => t.direction === "expense" && t.category === category)
      .reduce((sum, t) => sum + t.amount, 0);
  };

  const startEditing = (category: string, currentLimit: number) => {
    setEditingCategory(category);
    setEditValue(currentLimit.toString());
  };

  const saveEdit = async (category: string) => {
    const val = parseInt(editValue);
    if (!isNaN(val) && val >= 0) {
      setLoading(true);
      try {
        await onUpdateBudget(category, val);
      } finally {
        setLoading(false);
        setEditingCategory(null);
      }
    } else {
      setEditingCategory(null);
    }
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs" id="budgets-card">
      <h3 className="text-base font-extrabold font-display text-slate-800 mb-4 flex items-center justify-between">
        <span className="flex items-center gap-2">
          <PiggyBank className="h-5 w-5 text-indigo-600" />
          Төсөв Хяналт
        </span>
        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Сар тутмын зорилтууд</span>
      </h3>

      {budgets.length === 0 ? (
        <div className="text-center py-6 text-slate-400">
          <p className="text-xs font-semibold">Одоогоор төсөв тохируулаагүй байна.</p>
          <p className="text-[9px] mt-1">Доор харагдах ангиллуудаас тохируулан төлөвлөгөөгөө эхлүүлээрэй.</p>
        </div>
      ) : (
        <div className="space-y-3.5 max-h-[300px] overflow-y-auto pr-1" id="budget-progress-list">
          {budgets.map((b) => {
            const spent = getExpensesByCategory(b.category);
            const limit = b.limitAmount !== undefined ? b.limitAmount : b.limit;
            const percent = limit > 0 ? Math.round((spent / limit) * 100) : 0;
            const isOverBudget = spent > limit;
            const remaining = limit - spent;

            // Determine progress bar and badge colors
            let progressColor = "bg-indigo-600";
            let badgeBg = "bg-indigo-50 text-indigo-700 border-indigo-150";
            
            if (percent >= 100) {
              progressColor = "bg-rose-500 animate-pulse";
              badgeBg = "bg-rose-50 text-rose-700 border-rose-100";
            } else if (percent >= 80) {
              progressColor = "bg-amber-500";
              badgeBg = "bg-amber-50 text-amber-700 border-amber-100";
            } else {
              progressColor = "bg-indigo-600";
              badgeBg = "bg-indigo-50 text-indigo-700 border-indigo-100";
            }

            const isEditing = editingCategory === b.category;

            return (
              <div key={b.category} className="p-3 bg-slate-50 border border-slate-100/50 rounded-xl" id={`budget-item-${b.category}`}>
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <span className="text-xs font-bold text-slate-750">{b.category}</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      Зарцуулсан: <span className="font-bold text-slate-600">{formatMNT(spent)}</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {isEditing ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          value={editValue}
                          disabled={loading}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="w-20 px-1.5 py-0.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-hidden font-bold text-slate-800"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveEdit(b.category);
                          }}
                          autoFocus
                        />
                        <button
                          onClick={() => saveEdit(b.category)}
                          disabled={loading}
                          className="p-1 text-emerald-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-md border ${badgeBg}`}>
                          {percent}% ашигласан
                        </span>
                        <span className="text-xs font-bold text-slate-750">
                          / {formatMNT(limit)}
                        </span>
                        <button
                          onClick={() => startEditing(b.category, limit)}
                          className="p-1 text-slate-400 hover:text-slate-800 rounded-lg hover:bg-white border hover:border-slate-200 transition-all cursor-pointer"
                        >
                          <Edit2 className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Progress Bar Container */}
                <div className="w-full bg-slate-200/60 h-1.5 rounded-full overflow-hidden">
                  <div 
                    className={`h-full rounded-full transition-all duration-300 ${progressColor}`} 
                    style={{ width: `${Math.min(100, percent)}%` }}
                  />
                </div>

                {/* Remaining Budget Label */}
                <div className="flex justify-between items-center mt-1 text-[9px] font-bold">
                  {isOverBudget ? (
                    <span className="text-rose-600">Төсвийн дүн хэтэрсэн ⚠️</span>
                  ) : (
                    <span className="text-emerald-700">Үлдэгдэл төсөв: {formatMNT(remaining)}</span>
                  )}
                </div>

                {/* Exceeded Status Warning */}
                {isOverBudget && (
                  <p className="text-[9px] font-bold text-rose-600 mt-1.5 flex items-center gap-0.5 animate-pulse bg-rose-50 border border-rose-100 p-1.5 rounded-lg select-none">
                    ⚠️ Анхааруулга: Төлөвлөсөн лимит одоогоор {formatMNT(spent - limit)} хэмжээгээр хэтэрсэн байна!
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
