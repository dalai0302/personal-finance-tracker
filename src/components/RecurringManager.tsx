import React, { useState, useEffect } from "react";
import { RecurringTransaction } from "../types";
import { mapKeys } from "../lib/mapKeys";
import { formatMNT } from "./FinancialStats";
import { Repeat, Plus, Trash2, Pencil, Calendar, Check, X, Play, Pause } from "lucide-react";

interface RecurringManagerProps {
  token: string | null;
}

const INTERVAL_TYPES = [
  { value: "daily", label: "Өдөр бүр" },
  { value: "weekly", label: "Долоо хоног бүр" },
  { value: "monthly", label: "Сар бүр" },
  { value: "yearly", label: "Жил бүр" },
];

const DIRECTION_LABELS: Record<string, string> = {
  income: "Орлого",
  expense: "Зарлага",
  transfer: "Шилжүүлэг",
};

const DIRECTION_COLORS: Record<string, string> = {
  income: "text-emerald-600 bg-emerald-50 border-emerald-100",
  expense: "text-rose-600 bg-rose-50 border-rose-100",
  transfer: "text-indigo-600 bg-indigo-50 border-indigo-100",
};

export default function RecurringManager({ token }: RecurringManagerProps) {
  const [items, setItems] = useState<RecurringTransaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<"income" | "expense" | "transfer">("expense");
  const [category, setCategory] = useState("");
  const [intervalValue, setIntervalValue] = useState("1");
  const [intervalType, setIntervalType] = useState("monthly");
  const [nextDate, setNextDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDesc, setEditDesc] = useState("");
  const [editAmount, setEditAmount] = useState("");

  const fetchItems = async () => {
    if (!token) return;
    try {
      const res = await fetch("/api/recurring-transactions", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.ok) setItems(mapKeys(await res.json()) as RecurringTransaction[]);
    } catch { /* ignore */ }
  };

  useEffect(() => { fetchItems(); }, [token]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setSuccess("");
    const amt = parseInt(amount) || 0;
    if (!description.trim() || amt <= 0) { setError("Утга болон дүнгээ зөв оруулна уу."); return; }
    if (!nextDate) { setError("Дараагийн огноо заавал шаардлагатай."); return; }
    setLoading(true);
    try {
      const body: any = {
        description: description.trim(), amount: amt, direction,
        intervalValue: parseInt(intervalValue) || 1, intervalType, nextDate,
      };
      if (category.trim()) body.category = category.trim();
      if (endDate) body.endDate = endDate;
      const res = await fetch("/api/recurring-transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Үүсгэхэд алдаа гарлаа.");
      setSuccess("Давтагдах гүйлгээ амжилттай бүртгэгдлээ!");
      setDescription(""); setAmount(""); setCategory(""); setNextDate(""); setEndDate("");
      setShowForm(false); fetchItems();
    } catch (err: any) { setError(err.message); }
    finally { setLoading(false); }
  };

  const handleToggleActive = async (item: RecurringTransaction) => {
    try {
      const res = await fetch(`/api/recurring-transactions/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({ active: item.active ? 0 : 1 }),
      });
      if (res.ok) fetchItems();
    } catch { /* ignore */ }
  };

  const handleUpdate = async (id: string) => {
    setError(""); setSuccess("");
    const amt = parseInt(editAmount) || 0;
    if (!editDesc.trim() || amt <= 0) { setError("Утга болон дүнгээ зөв оруулна уу."); return; }
    try {
      const res = await fetch(`/api/recurring-transactions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({ description: editDesc.trim(), amount: amt }),
      });
      if (!res.ok) throw new Error("Засахад алдаа гарлаа.");
      setSuccess("Давтагдах гүйлгээ шинэчлэгдлээ!");
      setEditingId(null); setEditDesc(""); setEditAmount("");
      fetchItems();
    } catch (err: any) { setError(err.message); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Энэ давтагдах гүйлгээг устгахдаа итгэлтэй байна уу?")) return;
    try {
      const res = await fetch(`/api/recurring-transactions/${id}`, {
        method: "DELETE",
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.ok) { fetchItems(); setSuccess("Устгагдлаа!"); }
      else { const d = await res.json(); setError(d.error || "Устгахад алдаа гарлаа."); }
    } catch { setError("Устгахад алдаа гарлаа."); }
  };

  const startEdit = (item: RecurringTransaction) => {
    setEditingId(item.id); setEditDesc(item.description); setEditAmount(String(item.amount));
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs" id="recurring-manager-viewport">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2.5">
          <span className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
            <Repeat className="h-4.5 w-4.5" />
          </span>
          <div>
            <h3 className="text-base font-extrabold font-display text-slate-800">Давтагдах Гүйлгээнүүд</h3>
            <p className="text-[10px] text-slate-400">Түрээс, цалин, сарын төлбөр зэрэг тогтмол гүйлгээнүүд</p>
          </div>
        </div>
        <button
          onClick={() => { setShowForm(!showForm); setError(""); setSuccess(""); }}
          className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-[10px] uppercase tracking-wider transition-all cursor-pointer"
        >
          <Plus className="h-3 w-3" />
          <span>Шинэ Давталт</span>
        </button>
      </div>

      {error && <p className="mb-4 text-[10px] font-bold text-rose-600 bg-rose-50 p-3 rounded-xl border border-rose-100">{error}</p>}
      {success && <p className="mb-4 text-[10px] font-bold text-emerald-800 bg-emerald-50 p-3 rounded-xl border border-emerald-100">{success}</p>}

      {showForm && (
        <form onSubmit={handleCreate} className="mb-6 p-4 bg-slate-50/55 border border-slate-200/40 rounded-2xl space-y-3 animate-fadeIn">
          <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wide">Шинэ Давтагдах Гүйлгээ</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="text-[10px] font-bold text-slate-450 block mb-1">Гүйлгээний Утга</label>
              <input required value={description} onChange={e => setDescription(e.target.value)} placeholder="Түрээс"
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-medium text-slate-800" />
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-450 block mb-1">Дүн (₮)</label>
              <input required type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="500000"
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-mono font-bold text-slate-800" />
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-450 block mb-1">Чиглэл</label>
              <div className="flex bg-slate-100 p-0.5 rounded-xl">
                {(["expense", "income", "transfer"] as const).map(d => (
                  <button key={d} type="button" onClick={() => setDirection(d)}
                    className={`flex-1 py-1.5 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${direction === d ? "bg-white text-slate-800 shadow-xs" : "text-slate-500 hover:text-slate-800"}`}>
                    {DIRECTION_LABELS[d]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-450 block mb-1">Давтамж</label>
              <div className="flex gap-1">
                <input type="number" min="1" value={intervalValue} onChange={e => setIntervalValue(e.target.value)}
                  className="w-16 text-xs px-2 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-mono font-bold text-slate-800 text-center" />
                <select value={intervalType} onChange={e => setIntervalType(e.target.value)}
                  className="flex-1 text-xs px-2 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-medium text-slate-800">
                  {INTERVAL_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-450 block mb-1">Дараагийн Огноо</label>
              <input required type="date" value={nextDate} onChange={e => setNextDate(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 text-slate-800" />
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-450 block mb-1">Дуусах Огноо (Сонголт)</label>
              <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 text-slate-800" />
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-450 block mb-1">Ангилал (Сонголт)</label>
              <input value={category} onChange={e => setCategory(e.target.value)} placeholder="Түрээс"
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-medium text-slate-800" />
            </div>
            <div className="flex items-end">
              <button type="submit" disabled={loading}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-[10px] uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1">
                <Plus className="h-3 w-3" /><span>Бүртгэх</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-slate-200 rounded-2xl bg-slate-50/20">
          <Repeat className="h-8 w-8 text-slate-300 mx-auto mb-3" />
          <p className="text-xs font-medium text-slate-400">Давтагдах гүйлгээ байхгүй байна.</p>
          <p className="text-[9px] text-slate-400 mt-1">"Шинэ Давталт" товч дарж нэмнэ үү.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map(item => (
            <div key={item.id} className={`p-4 bg-white border rounded-2xl shadow-xs space-y-2.5 ${!item.active ? "opacity-50" : ""}`}>
              {editingId === item.id ? (
                <div className="flex gap-2 items-end">
                  <div className="flex-1">
                    <input value={editDesc} onChange={e => setEditDesc(e.target.value)}
                      className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800" />
                  </div>
                  <div className="w-24">
                    <input type="number" value={editAmount} onChange={e => setEditAmount(e.target.value)}
                      className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-slate-800" />
                  </div>
                  <button onClick={() => handleUpdate(item.id)}
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] rounded-lg cursor-pointer">
                    <Check className="h-3 w-3" />
                  </button>
                  <button onClick={() => setEditingId(null)}
                    className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-[10px] rounded-lg cursor-pointer">
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className={`px-2 py-1 rounded-lg border text-[10px] font-bold ${DIRECTION_COLORS[item.direction]}`}>
                      {DIRECTION_LABELS[item.direction]}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h5 className="text-xs font-extrabold text-slate-800 truncate">{item.description}</h5>
                      <p className="text-[9px] text-slate-400 font-medium flex items-center gap-2 mt-0.5">
                        <span>{item.category || "Ангилалгүй"}</span>
                        <span>•</span>
                        <span>Давтамж: {item.interval_value} {INTERVAL_TYPES.find(t => t.value === item.interval_type)?.label || item.interval_type}</span>
                      </p>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-extrabold text-slate-800 font-display">{formatMNT(item.amount)}</p>
                    <p className="text-[9px] text-slate-400 font-medium flex items-center gap-0.5">
                      <Calendar className="h-2.5 w-2.5" />
                      {item.next_date}
                    </p>
                  </div>
                  <div className="flex gap-0.5 flex-shrink-0">
                    <button onClick={() => handleToggleActive(item)}
                      className={`p-1.5 rounded-lg transition-all cursor-pointer ${item.active ? "text-slate-400 hover:text-amber-600 hover:bg-amber-50" : "text-slate-400 hover:text-emerald-600 hover:bg-emerald-50"}`}
                      title={item.active ? "Түр зогсоох" : "Идэвхжүүлэх"}>
                      {item.active ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    </button>
                    <button onClick={() => startEdit(item)}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all cursor-pointer">
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button onClick={() => handleDelete(item.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
