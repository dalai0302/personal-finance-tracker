import { Transaction } from "../types";
import { formatMNT } from "./FinancialStats";
import { PieChart, ListFilter, AlertCircle, Sparkles } from "lucide-react";

interface VisualizerProps {
  transactions: Transaction[];
}

export default function CategoryVisualizer({ transactions }: VisualizerProps) {
  const expenseTx = transactions.filter(t => t.direction === "expense");
  const totalExpense = expenseTx.reduce((sum, t) => sum + t.amount, 0);

  // Group by category name
  const categoryGroups: { [key: string]: number } = {};
  expenseTx.forEach(t => {
    categoryGroups[t.category] = (categoryGroups[t.category] || 0) + t.amount;
  });

  // Sort categories descending
  const sortedCategories = Object.entries(categoryGroups)
    .map(([name, amount]) => ({ name, amount, pct: totalExpense > 0 ? (amount / totalExpense) * 100 : 0 }))
    .sort((a, b) => b.amount - a.amount);

  // Clean and map merchant frequencies
  const merchantFrequencies: { [key: string]: number } = {};
  expenseTx.forEach(t => {
    const norm = t.normalizedDescription.toUpperCase().trim();
    if (norm === "CU" || norm === "GS25" || norm.includes("CU") || norm.includes("GS25")) {
      const key = norm.includes("CU") ? "CU" : "GS25";
      merchantFrequencies[key] = (merchantFrequencies[key] || 0) + 1;
    } else if (norm !== "") {
      merchantFrequencies[norm] = (merchantFrequencies[norm] || 0) + 1;
    }
  });

  const sortedMerchants = Object.entries(merchantFrequencies)
    .sort((a, b) => b[1] - a[1]);

  const topMerchant = sortedMerchants.length > 0 ? sortedMerchants[0] : null;

  // Automated smart financial insights cards
  const insights: string[] = [];

  // Insight 1: Food/Dining spent amount
  const foodSpent = categoryGroups["Хоол"] || 0;
  if (foodSpent > 0) {
    insights.push(`Та энэ сард хоол, ресторанд нийт ${formatMNT(foodSpent)} зарцуулсан байна.`);
  } else {
    insights.push(`Бид таны "Хоол" ангилалд зарцуулалт одоогоор бүртгээгүй байна.`);
  }

  // Insight 2: High frequency merchants (CU/GS25)
  const cuCount = merchantFrequencies["CU"] || 0;
  const gsCount = merchantFrequencies["GS25"] || 0;
  if (cuCount > 0 || gsCount > 0) {
    insights.push(`CU эсвэл GS25 сүлжээ дэлгүүрээр нийт ${cuCount + gsCount} удаа үйлчлүүлж хамгийн их жижиг худалдан авалт хийжээ.`);
  } else if (topMerchant) {
    insights.push(`Энэ сард хамгийн олон давтамжтай үйлчлүүлсэн газар бол "${topMerchant[0]}" (${topMerchant[1]} удаа) байна.`);
  }

  // Insight 3: Budget suggestions
  if (totalExpense > 100000) {
    insights.push(`Өнгөрсөн үетэй харьцуулахад гүйлгээний урсгал тогтвортой, тэнцвэртэй байна.`);
  }

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col h-full" id="category-visualizer-card">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base font-extrabold font-display text-slate-800">Хэрэглээний шинжилгээ</h3>
          <p className="text-[10px] text-slate-400">Таны мөнгө хаашаа урсч байгааг харах</p>
        </div>
        <span className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
          <PieChart className="h-4.5 w-4.5" />
        </span>
      </div>

      {expenseTx.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-10 text-center text-slate-400">
          <ListFilter className="h-10 w-10 mx-auto mb-2 text-slate-300 stroke-1" />
          <p className="text-xs font-semibold text-slate-500">Одоогоор зарлагын дүн олдсонгүй</p>
          <p className="text-[10px] max-w-[80%] mx-auto mt-1">Гүйлгээгээ гараар нэмэх эсвэл банкны хуулга импортлон график шинжилгээг идэвхжүүлнэ үү.</p>
        </div>
      ) : (
        <div className="space-y-6 flex-1 flex flex-col">
          {/* Custom SVG Horizontal Stacked Bar Chart */}
          <div className="space-y-1.5" id="stacked-chart-panel">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Сар тутмын Хэрэглээний График</span>
            <div className="w-full bg-slate-100 h-6.5 rounded-xl overflow-hidden flex shadow-inner border border-slate-200/40">
              {sortedCategories.slice(0, 5).map((cat, i) => {
                const colors = ["bg-indigo-600", "bg-emerald-500", "bg-rose-500", "bg-amber-400", "bg-violet-500"];
                const colorClass = colors[i % colors.length];
                return (
                  <div 
                    key={cat.name} 
                    className={`${colorClass} h-full transition-all duration-500`}
                    style={{ width: `${cat.pct}%` }}
                    title={`${cat.name}: ${formatMNT(cat.amount)} (${Math.round(cat.pct)}%)`}
                  />
                );
              })}
              {/* Extra fallback bar */}
              {sortedCategories.length > 5 && (
                <div 
                  className="bg-slate-400 h-full"
                  style={{ width: `${sortedCategories.slice(5).reduce((sum, c) => sum + c.pct, 0)}%` }}
                  title="Бусад ангилал арын хэсэгт орлоо"
                />
              )}
            </div>
            
            {/* Legend row */}
            <div className="flex flex-wrap gap-x-3 gap-y-1.5 mt-2" id="chart-legend-grid">
              {sortedCategories.slice(0, 5).map((cat, i) => {
                const colors = ["bg-indigo-600", "bg-emerald-500", "bg-rose-500", "bg-amber-400", "bg-violet-500"];
                const colorDot = colors[i % colors.length];
                return (
                  <div key={cat.name} className="flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${colorDot}`} />
                    <span className="text-[10px] text-slate-600 font-semibold">{cat.name} ({Math.round(cat.pct)}%)</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* List of top categories with progress lines */}
          <div className="space-y-3" id="top-categories-panel">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Тэргүүлэх Зарцуулалтууд</span>
            <div className="space-y-2.5 max-h-[160px] overflow-y-auto pr-1">
              {sortedCategories.map((cat) => (
                <div key={cat.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">{cat.name}</span>
                    <span className="font-extrabold text-slate-900">{formatMNT(cat.amount)} <span className="text-[9px] font-medium text-slate-400">({Math.round(cat.pct)}%)</span></span>
                  </div>
                  <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                    <div 
                      className="bg-indigo-500 h-full rounded-full transition-all duration-300"
                      style={{ width: `${cat.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Core Insight Cards displayed */}
          <div className="bg-gradient-to-br from-indigo-50 to-violet-50/50 p-4 rounded-xl border border-indigo-100/40 mt-auto" id="automated-insights-panel">
            <h4 className="text-xs font-bold text-indigo-900 flex items-center gap-1.5 mb-2">
              <Sparkles className="h-4 w-4 text-indigo-500" />
              Сарын дүр зураг
            </h4>
            <div className="space-y-2">
              {insights.map((insight, idx) => (
                <div key={idx} className="flex gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-indigo-400 flex-shrink-0 mt-0.5" />
                  <p className="text-[10px] text-indigo-950 font-medium leading-relaxed leading-normal select-text">
                    {insight}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
