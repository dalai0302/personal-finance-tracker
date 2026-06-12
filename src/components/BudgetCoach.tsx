import { useState, startTransition } from "react";
import { Budget, Transaction } from "../types";
import { Sparkles, ArrowRight, MessageSquareCode, Activity, Percent } from "lucide-react";

interface CoachProps {
  transactions: Transaction[];
  budgets: Budget[];
  token: string | null;
}

export default function BudgetCoach({ transactions, budgets, token }: CoachProps) {
  const [response, setResponse] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [customMsg, setCustomMsg] = useState("");
  const [loadingMessage, setLoadingMessage] = useState("");

  const loadingTips = [
    "Манай хиймэл оюунт санхүүгийн зөвлөх таны гүйлгээнд дүн шинжилгээ хийж байна...",
    "Орлого, зарлага болон худалдан авалтын давтамжийг тооцоолж байна...",
    "Монгол улсын зах зээл (НӨАТ, Имарт/Номин, CU/GS25) дээрх хэмнэлтийн урсгал судалж байна...",
    "Танд зориулсан 3 ухаалаг, шууд хэрэгжүүлэх зөвлөмжийг нэгтгэж байна...",
  ];

  const getAnalysis = async (actionType: "overall" | "saving" | "custom") => {
    setLoading(true);
    setResponse("");

    // Cycle reassurance tips each second
    let currentTipIndex = 0;
    setLoadingMessage(loadingTips[currentTipIndex]);
    const timer = setInterval(() => {
      currentTipIndex = (currentTipIndex + 1) % loadingTips.length;
      setLoadingMessage(loadingTips[currentTipIndex]);
    }, 2000);

    try {
      const res = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          transactions,
          budgets,
          actionType,
          customMessage: actionType === "custom" ? customMsg : "",
        }),
      });
      const data = await res.json();
      if (data.error) {
        setResponse(`❌ **Алдаа:** ${data.error}`);
      } else {
        setResponse(data.text);
      }
    } catch {
      setResponse("❌ **Холболтын Алдаа:** Серверт холбогдож чадсангүй. Та тохиргооноос Gemini API түлхүүрээ шалгана уу.");
    } finally {
      clearInterval(timer);
      setLoading(false);
      if (actionType === "custom") {
        startTransition(() => {
          setCustomMsg("");
        });
      }
    }
  };

  // Custom parser to map Markdown output formatting to clean visual margins
  const renderMarkdown = (md: string) => {
    if (!md) return null;

    const lines = md.split("\n");
    return lines.map((line, idx) => {
      const trimmed = line.trim();

      // Heading 3
      if (trimmed.startsWith("###")) {
        return (
          <h4 key={idx} className="text-sm font-black text-indigo-900 mt-4 mb-1.5 font-display select-text">
            {parseBoldText(trimmed.replace(/^###\s*/, ""))}
          </h4>
        );
      }

      // Heading 2
      if (trimmed.startsWith("##")) {
        return (
          <h3 key={idx} className="text-sm font-black text-indigo-700 mt-4 mb-2 border-b border-indigo-100/40 pb-1 font-display select-text">
            {parseBoldText(trimmed.replace(/^##\s*/, ""))}
          </h3>
        );
      }

      // Bullet List Item
      if (trimmed.startsWith("*") || trimmed.startsWith("-")) {
        const itemText = trimmed.replace(/^[\*\-]\s*/, "");
        return (
          <li key={idx} className="text-xs text-slate-700 ml-4 list-disc mb-1.5 leading-relaxed select-text">
            {parseBoldText(itemText)}
          </li>
        );
      }

      // Empty Lines
      if (!trimmed) {
        return <div key={idx} className="h-2" />;
      }

      // Normal paragraphs
      return (
        <p key={idx} className="text-xs text-slate-700 mb-1.5 leading-relaxed font-medium select-text">
          {parseBoldText(trimmed)}
        </p>
      );
    });
  };

  const parseBoldText = (text: string) => {
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={i} className="font-extrabold text-slate-900">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return part;
    });
  };

  return (
    <div className="bg-gradient-to-br from-indigo-900 via-indigo-950 to-slate-900 text-white p-6 rounded-2xl shadow-xl flex flex-col h-full relative overflow-hidden" id="budget-coach-card">
      {/* Decorative Glow Orbs */}
      <div className="absolute top-0 right-0 h-40 w-40 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 h-40 w-40 rounded-full bg-violet-500/10 blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex items-center gap-2.5 mb-4 relative z-10">
        <span className="h-8 w-8 bg-indigo-500/20 text-indigo-300 rounded-xl flex items-center justify-center border border-indigo-400/20 shadow-3xs flex-shrink-0">
          <Sparkles className="h-4.5 w-4.5 text-indigo-400" />
        </span>
        <div>
          <h3 className="text-sm font-extrabold font-display tracking-tight leading-tight">Gemini Санхүүгийн Зөвлөх</h3>
          <p className="text-[9px] text-indigo-200/80 font-bold uppercase tracking-widest mt-0.5">Ухаалаг Хяналт, Зөвлөгөө</p>
        </div>
      </div>

      {/* Active Quick-Buttons Panel */}
      <div className="grid grid-cols-2 gap-2 mb-4 relative z-10" id="advisor-pillbox">
        <button
          onClick={() => getAnalysis("overall")}
          disabled={loading}
          className="flex items-center justify-center gap-1.5 py-2 px-3 bg-white/10 hover:bg-white/15 border border-white/5 rounded-xl text-xs font-bold text-indigo-100 transition-all cursor-pointer disabled:opacity-40 select-none"
        >
          <Activity className="h-3.5 w-3.5 text-indigo-300" />
          Төсөв Шинжлэх
        </button>
        <button
          onClick={() => getAnalysis("saving")}
          disabled={loading}
          className="flex items-center justify-center gap-1.5 py-2 px-3 bg-white/10 hover:bg-white/15 border border-white/5 rounded-xl text-xs font-bold text-indigo-100 transition-all cursor-pointer disabled:opacity-40 select-none"
        >
          <Percent className="h-3.5 w-3.5 text-indigo-200" />
          Хэмнэлтийн Хавх
        </button>
      </div>

      {/* Result chat frame */}
      <div className="flex-1 bg-white p-4.5 rounded-xl min-h-[220px] max-h-[310px] overflow-y-auto mb-4 relative z-10 text-slate-800" id="advisor-output">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-8" id="advisor-loading-view">
            <div className="flex space-x-1.5 mb-4 items-center">
              <span className="w-2.5 h-2.5 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.3s]" />
              <span className="w-2.5 h-2.5 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.15s]" />
              <span className="w-2.5 h-2.5 bg-indigo-600 rounded-full animate-bounce" />
            </div>
            <p className="text-xs font-bold text-slate-700 max-w-[85%] mx-auto leading-relaxed select-none">
              {loadingMessage}
            </p>
          </div>
        ) : response ? (
          <div className="space-y-1.5" id="advisor-text-display">
            {renderMarkdown(response)}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-center py-8 text-slate-400" id="advisor-empty-view">
            <MessageSquareCode className="h-10 w-10 mx-auto mb-2 text-indigo-300 opacity-50 stroke-1" />
            <p className="text-xs font-bold text-slate-600">Бүхэлд нь шинжлээгүй байна</p>
            <p className="text-[10px] text-slate-500 max-w-[85%] mx-auto mt-1 font-medium leading-relaxed">
              Дээрх товчлуурууд дээр дарж гүйлгээгээ шинжлэх, эсвэл доорх чат хэсэгт өөрийн санхүүгийн асуултыг үлдээнэ үү.
            </p>
          </div>
        )}
      </div>

      {/* Direct custom chat questions inputs */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (customMsg.trim() && !loading) getAnalysis("custom");
        }}
        className="flex items-center gap-2 relative z-10 border-t border-white/10 pt-4"
        id="advisor-query-submitter"
      >
        <input
          type="text"
          placeholder="Жишээ нь: Хүнсний зардлыг хэрхэн хэмнэх вэ?..."
          value={customMsg}
          onChange={(e) => setCustomMsg(e.target.value)}
          disabled={loading}
          className="flex-1 px-4 py-2 text-xs bg-white/10 focus:bg-white text-white focus:text-slate-905 border border-white/5 focus:border-indigo-400 focus:outline-hidden rounded-xl placeholder:text-indigo-200/50 transition-all"
          id="advisor-text-input"
          required
        />
        <button
          type="submit"
          disabled={loading || !customMsg.trim()}
          className="p-2 bg-indigo-500 hover:bg-indigo-600 disabled:opacity-30 text-white rounded-xl transition-all cursor-pointer active:scale-95 flex items-center justify-center flex-shrink-0"
        >
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
