import React, { useState, useEffect } from "react";
import { SavingsGoal } from "../types";
import { mapKeys } from "../lib/mapKeys";
import { formatMNT } from "./FinancialStats";
import { PiggyBank, Calendar, Trash2, Plus, TrendingUp, Sparkles, AlertCircle } from "lucide-react";

interface SavingsGoalsProps {
  token: string | null;
}

export default function SavingsGoals({ token }: SavingsGoalsProps) {
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Create Goal fields
  const [title, setTitle] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [currentAmount, setCurrentAmount] = useState("");
  const [deadline, setDeadline] = useState("");

  // Add fund pop-up states
  const [fundingGoalId, setFundingGoalId] = useState<string | null>(null);
  const [fundValue, setFundValue] = useState("");

  const fetchGoals = async () => {
    if (!token) return;
    try {
      const response = await fetch("/api/savings-goals", {
        headers: {
          "Authorization": `Bearer ${token}`
        }
      });
      if (response.ok) {
        const data = mapKeys(await response.json()) as SavingsGoal[];
        setGoals(data);
      }
    } catch (err) {
      console.error("Goals loading error", err);
    }
  };

  useEffect(() => {
    fetchGoals();
  }, [token]);

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!title.trim() || !targetAmount) {
      setError("Зорилгын нэр болон хүрэх дүнг бичнэ үү.");
      return;
    }

    const target = parseFloat(targetAmount);
    const current = parseFloat(currentAmount) || 0;

    if (isNaN(target) || target <= 0) {
      setError("Хүрэх дүн 0-ээс их тоо байх ёстой.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/savings-goals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          title,
          targetAmount: target,
          currentAmount: current,
          deadline
        })
      });

      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error || "Зорилго үүсгэхэд алдаа гарлаа.");
      }

      setSuccess("Хуримтлалын зорилго амжилттай бүртгэгдлээ!");
      setTitle("");
      setTargetAmount("");
      setCurrentAmount("");
      setDeadline("");
      fetchGoals();
    } catch (err: any) {
      setError(err?.message || "Хувийн хуримтлал үүсгэхэд холболтын алдаа.");
    } finally {
      setLoading(false);
    }
  };

  const handleAddFunds = async (goalId: string, current: number, target: number) => {
    const val = parseFloat(fundValue);
    if (isNaN(val) || val <= 0) {
      return;
    }

    try {
      const response = await fetch(`/api/savings-goals/${goalId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          currentAmount: Math.min(target, current + val)
        })
      });

      if (response.ok) {
        setFundingGoalId(null);
        setFundValue("");
        fetchGoals();
      }
    } catch (err) {
      console.error("Funding error", err);
    }
  };

  const handleDeleteGoal = async (id: string) => {
    if (!window.confirm("Энэхүү зорилгыг устгахдаа итгэлтэй байна уу?")) {
      return;
    }

    try {
      const response = await fetch(`/api/savings-goals/${id}`, {
        method: "DELETE",
        headers: {
          "Authorization": `Bearer ${token}`
        }
      });
      if (response.ok) {
        fetchGoals();
      }
    } catch (err) {
      console.error("Delete goal error", err);
    }
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs space-y-6" id="savings-goals-viewport">
      <div className="flex items-center gap-2.5">
        <span className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
          <TrendingUp className="h-4.5 w-4.5" />
        </span>
        <div>
          <h3 className="text-base font-extrabold font-display text-slate-800">Хуримтлалын Мөрөөдлийн Зорилт</h3>
          <p className="text-[10px] text-slate-400">Шинэ байр, машин, аялалд зориулсан ухаалаг хуримтлалын сан</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Goal creation Form */}
        <div className="bg-slate-50/55 p-4 border border-slate-200/40 rounded-2xl" id="create-savings-goal-container">
          <h4 className="text-xs font-extrabold text-slate-700 mb-3 uppercase tracking-wide">Шинэ Зорилт Нэмэх</h4>
          <form onSubmit={handleCreateGoal} className="space-y-3">
            <div>
              <label className="text-[10px] font-bold text-slate-450 block mb-1">Зорилгын нэр (Жишээ: Шинэ утас авах, Аялал)</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ямар зорилгоор хуримтлуулах вэ?"
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-medium text-slate-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-slate-450 block mb-1">Зорилтот Хэмжээ (₮)</label>
                <input
                  type="number"
                  required
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  placeholder="2,000,000"
                  className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-mono font-bold text-slate-800"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-450 block mb-1">Одоогийн Сан (₮)</label>
                <input
                  type="number"
                  value={currentAmount}
                  onChange={(e) => setCurrentAmount(e.target.value)}
                  placeholder="0"
                  className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-mono font-bold text-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-450 block mb-1">Хүрэх эцсийн хугацаа (Сонголттой)</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 text-slate-800"
              />
            </div>

            {error && <p className="text-[10px] font-bold text-rose-600 bg-rose-50 p-2 rounded-xl border border-rose-100">{error}</p>}
            {success && <p className="text-[10px] font-bold text-emerald-800 bg-emerald-50 p-2 rounded-xl border border-emerald-100">{success}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-[10px] uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1"
            >
              <Plus className="h-3 w-3" />
              <span>Зорилго Бүртгэх</span>
            </button>
          </form>
        </div>

        {/* Goals Progress list view */}
        <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1" id="goals-progress-list-sec">
          <h4 className="text-xs font-extrabold text-slate-700 mb-2 uppercase tracking-wide flex items-center gap-1">
            <PiggyBank className="h-4 w-4 text-emerald-600" />
            <span>Миний Хуримтлалууд</span>
          </h4>

          {goals.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-slate-200 rounded-2xl bg-slate-50/20">
              <p className="text-xs font-medium text-slate-400">Та одоогоор хуримтлалын зорилго үүсгээгүй байна.</p>
              <p className="text-[9px] text-slate-450 mt-1">Зүүн талын маягтаар мөрөөдлийн зорилгоо нэмж удирдах боломжтой.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {goals.map((g) => {
                const percent = Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100));
                const remaining = g.targetAmount - g.currentAmount;
                const isFullyFunded = percent >= 100;

                return (
                  <div key={g.id} className="p-3.5 bg-white border border-slate-200/80 rounded-2xl shadow-xs space-y-2.5" id={`goal-view-${g.id}`}>
                    <div className="flex items-start justify-between gap-1.5">
                      <div>
                        <h5 className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                          {g.title}
                          {isFullyFunded && (
                            <span className="p-0.5 bg-yellow-50 text-yellow-600 border border-yellow-200 rounded-md">
                              <Sparkles className="h-2.5 w-2.5" />
                            </span>
                          )}
                        </h5>
                        <p className="text-[9px] text-slate-400 mt-0.5 font-medium">
                          Зорилтот дүн: <span className="font-bold text-slate-700">{formatMNT(g.targetAmount)}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setFundingGoalId(fundingGoalId === g.id ? null : g.id)}
                          className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-100 text-[10px] font-bold rounded-lg transition-all cursor-pointer"
                        >
                          Мөнгө нэмэх
                        </button>
                        <button
                          onClick={() => handleDeleteGoal(g.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-100 rounded-lg transition-all cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {/* Add fund mini-popover inline */}
                    {fundingGoalId === g.id && (
                      <div className="p-2 border border-emerald-100 bg-emerald-50/30 rounded-xl flex items-center gap-1.5 animate-fadeIn">
                        <input
                          type="number"
                          placeholder="Дүн оруулна уу"
                          value={fundValue}
                          onChange={(e) => setFundValue(e.target.value)}
                          className="px-2 py-1 text-xs bg-white border border-emerald-200 rounded-lg w-full focus:ring-1 focus:ring-emerald-500 font-mono font-bold"
                        />
                        <button
                          onClick={() => handleAddFunds(g.id, g.currentAmount, g.targetAmount)}
                          className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] rounded-lg cursor-pointer"
                        >
                          Нэмэх
                        </button>
                      </div>
                    )}

                    {/* Goal Progress bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[9px] font-bold">
                        <span className="text-emerald-700">{formatMNT(g.currentAmount)} цугласан</span>
                        <span className="text-slate-400">{percent}%</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden border border-slate-200/40">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isFullyFunded ? "bg-emerald-500" : "bg-indigo-600"
                          }`}
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>

                    {/* Timeline and warning checks */}
                    <div className="flex items-center justify-between mt-1 text-[9px]">
                      {g.deadline ? (
                        <span className="text-slate-450 flex items-center gap-0.5">
                          <Calendar className="h-3 w-3" />
                          Эцсийн хугацаа: {g.deadline}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Эцсийн хугацаа байхгүй</span>
                      )}

                      {!isFullyFunded ? (
                        <span className="text-indigo-600 font-bold">
                          Үлдсэн: {formatMNT(remaining)}
                        </span>
                      ) : (
                        <span className="text-emerald-600 font-extrabold select-none flex items-center gap-0.5 bg-emerald-50 px-1 py-0.2 rounded border border-emerald-100 uppercase text-[8px]">
                          Бүрэн Хуримтлуулсан 🎉
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
