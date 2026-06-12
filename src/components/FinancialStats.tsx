import { Transaction } from "../types";
import { TrendingUp, ArrowUpRight, ArrowDownRight, Percent } from "lucide-react";

interface StatsProps {
  transactions: Transaction[];
}

export const formatMNT = (amount: number) => {
  return new Intl.NumberFormat("mn-MN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount) + "₮";
};

export default function FinancialStats({ transactions }: StatsProps) {
  // Calculate stats based on current month (or all logged in transactions)
  const totalIncome = transactions
    .filter((t) => t.direction === "income")
    .reduce((sum, t) => sum + t.amount, 0);

  const totalExpense = transactions
    .filter((t) => t.direction === "expense")
    .reduce((sum, t) => sum + t.amount, 0);

  const netBalance = totalIncome - totalExpense;

  const savingsRate = totalIncome > 0 
    ? Math.max(0, Math.min(100, Math.round(((totalIncome - totalExpense) / totalIncome) * 100))) 
    : 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" id="financial-stats-grid">
      {/* Net Balance Card */}
      <div 
        className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between hover:shadow-xs transition-shadow duration-300"
        id="stat-box-balance"
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-display">Цэвэр үлдэгдэл</span>
          <div className="h-8 w-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <TrendingUp className="h-4.5 w-4.5" />
          </div>
        </div>
        <div>
          <h3 className={`text-2xl font-extrabold font-display leading-tight tracking-tight ${netBalance >= 0 ? "text-slate-900" : "text-rose-600"}`}>
            {formatMNT(netBalance)}
          </h3>
          <p className="text-[10px] text-slate-400 mt-1">Орлого, зарлагын нийт зөрүү</p>
        </div>
      </div>

      {/* Income Card */}
      <div 
        className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between hover:shadow-xs transition-shadow duration-300"
        id="stat-box-income"
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-display">Нийт Орлого</span>
          <div className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <ArrowUpRight className="h-5 w-5" />
          </div>
        </div>
        <div>
          <h3 className="text-2xl font-extrabold font-display text-slate-900 leading-tight tracking-tight">
            {formatMNT(totalIncome)}
          </h3>
          <p className="text-[10px] text-emerald-600 font-semibold mt-1 flex items-center gap-1">
            <span>●</span> Энэ сард орсон нийт дүн
          </p>
        </div>
      </div>

      {/* Expense Card */}
      <div 
        className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between hover:shadow-xs transition-shadow duration-300"
        id="stat-box-expense"
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-display">Нийт Зарлага</span>
          <div className="h-8 w-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <ArrowDownRight className="h-5 w-5" />
          </div>
        </div>
        <div>
          <h3 className="text-2xl font-extrabold font-display text-slate-900 leading-tight tracking-tight">
            {formatMNT(totalExpense)}
          </h3>
          <p className="text-[10px] text-rose-500 font-semibold mt-1">
            Энэ сард гарсан нийт дүн
          </p>
        </div>
      </div>

      {/* Savings Rate Card */}
      <div 
        className="bg-white p-5 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col justify-between hover:shadow-xs transition-shadow duration-300"
        id="stat-box-saving"
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-display">Хэмнэлтийн түвшин</span>
          <div className="h-8 w-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Percent className="h-4 w-4" />
          </div>
        </div>
        <div>
          <h3 className="text-2xl font-extrabold font-display text-slate-900 leading-tight tracking-tight">
            {savingsRate}%
          </h3>
          <div className="mt-2.5">
            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
              <div 
                className="bg-amber-500 h-full rounded-full transition-all duration-500" 
                style={{ width: `${savingsRate}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
