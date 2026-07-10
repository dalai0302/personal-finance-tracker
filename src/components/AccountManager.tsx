import React, { useState, useEffect } from "react";
import { Account } from "../types";
import { mapKeys } from "../lib/mapKeys";
import { formatMNT } from "./FinancialStats";
import { Building, Plus, Trash2, Pencil, CreditCard, Landmark, Wallet, ArrowRightLeft, Check, X } from "lucide-react";

interface AccountManagerProps {
  token: string | null;
}

const ACCOUNT_TYPES = [
  { value: "checking", label: "Харилцах" },
  { value: "savings", label: "Хадгаламж" },
  { value: "credit", label: "Зээлийн" },
  { value: "loan", label: "Зээл" },
];

const ACCOUNT_ICONS: Record<string, React.ReactNode> = {
  checking: <CreditCard className="h-4 w-4" />,
  savings: <Landmark className="h-4 w-4" />,
  credit: <Wallet className="h-4 w-4" />,
  loan: <ArrowRightLeft className="h-4 w-4" />,
};

export default function AccountManager({ token }: AccountManagerProps) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState("checking");
  const [balance, setBalance] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editBalance, setEditBalance] = useState("");

  const fetchAccounts = async () => {
    if (!token) return;
    try {
      const res = await fetch("/api/accounts", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.ok) setAccounts(mapKeys(await res.json()) as Account[]);
    } catch { /* ignore */ }
  };

  useEffect(() => { fetchAccounts(); }, [token]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setSuccess("");
    const bal = parseInt(balance) || 0;
    if (!name.trim()) { setError("Дансны нэр оруулна уу."); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({ name: name.trim(), type, balance: bal })
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Данс үүсгэхэд алдаа гарлаа.");
      setSuccess("Данс амжилттай нэмэгдлээ!");
      setName(""); setBalance(""); setType("checking"); setShowForm(false);
      fetchAccounts();
    } catch (err: any) { setError(err.message); }
    finally { setLoading(false); }
  };

  const handleUpdate = async (id: string) => {
    setError(""); setSuccess("");
    const bal = parseInt(editBalance) || 0;
    if (!editName.trim()) { setError("Дансны нэр оруулна уу."); return; }
    try {
      const res = await fetch(`/api/accounts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({ name: editName.trim(), balance: bal })
      });
      if (!res.ok) throw new Error("Данс засахад алдаа гарлаа.");
      setSuccess("Данс шинэчлэгдлээ!");
      setEditingId(null); setEditName(""); setEditBalance("");
      fetchAccounts();
    } catch (err: any) { setError(err.message); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Энэ дансыг устгахдаа итгэлтэй байна уу?")) return;
    try {
      const res = await fetch(`/api/accounts/${id}`, {
        method: "DELETE",
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.ok) { fetchAccounts(); setSuccess("Данс устгагдлаа!"); }
      else { const d = await res.json(); setError(d.error || "Устгахад алдаа гарлаа."); }
    } catch { setError("Устгахад алдаа гарлаа."); }
  };

  const startEdit = (a: Account) => {
    setEditingId(a.id); setEditName(a.name); setEditBalance(String(a.balance));
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs" id="accounts-manager-viewport">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2.5">
          <span className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
            <Building className="h-4.5 w-4.5" />
          </span>
          <div>
            <h3 className="text-base font-extrabold font-display text-slate-800">Дансны Жагсаалт</h3>
            <p className="text-[10px] text-slate-400">Таны банк болон бэлэн дансны мэдээлэл</p>
          </div>
        </div>
        <button
          onClick={() => { setShowForm(!showForm); setError(""); setSuccess(""); }}
          className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-[10px] uppercase tracking-wider transition-all cursor-pointer"
        >
          <Plus className="h-3 w-3" />
          <span>Шинэ Данс</span>
        </button>
      </div>

      {error && <p className="mb-4 text-[10px] font-bold text-rose-600 bg-rose-50 p-3 rounded-xl border border-rose-100">{error}</p>}
      {success && <p className="mb-4 text-[10px] font-bold text-emerald-800 bg-emerald-50 p-3 rounded-xl border border-emerald-100">{success}</p>}

      {showForm && (
        <form onSubmit={handleCreate} className="mb-6 p-4 bg-slate-50/55 border border-slate-200/40 rounded-2xl space-y-3 animate-fadeIn">
          <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wide">Шинэ Данс Нэмэх</h4>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="text-[10px] font-bold text-slate-450 block mb-1">Дансны Нэр</label>
              <input required value={name} onChange={e => setName(e.target.value)} placeholder="Хаан банк"
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-medium text-slate-800" />
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-450 block mb-1">Төрөл</label>
              <select value={type} onChange={e => setType(e.target.value)}
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-medium text-slate-800">
                {ACCOUNT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold text-slate-450 block mb-1">Үлдэгдэл (₮)</label>
              <input type="number" value={balance} onChange={e => setBalance(e.target.value)} placeholder="100000"
                className="w-full text-xs px-3 py-2 bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-mono font-bold text-slate-800" />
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

      {accounts.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-slate-200 rounded-2xl bg-slate-50/20">
          <Building className="h-8 w-8 text-slate-300 mx-auto mb-3" />
          <p className="text-xs font-medium text-slate-400">Та одоогоор данс бүртгээгүй байна.</p>
          <p className="text-[9px] text-slate-400 mt-1">"Шинэ Данс" товч дарж нэмнэ үү.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {accounts.map(a => (
            <div key={a.id} className="p-4 bg-white border border-slate-200/80 rounded-2xl shadow-xs space-y-3">
              {editingId === a.id ? (
                <div className="space-y-2">
                  <input value={editName} onChange={e => setEditName(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800" />
                  <input type="number" value={editBalance} onChange={e => setEditBalance(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-slate-800" />
                  <div className="flex gap-1">
                    <button onClick={() => handleUpdate(a.id)}
                      className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] rounded-lg cursor-pointer flex items-center justify-center gap-1">
                      <Check className="h-3 w-3" /><span>Хадгалах</span>
                    </button>
                    <button onClick={() => setEditingId(null)}
                      className="flex-1 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-[10px] rounded-lg cursor-pointer flex items-center justify-center gap-1">
                      <X className="h-3 w-3" /><span>Цуцлах</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
                        {ACCOUNT_ICONS[a.type] || <CreditCard className="h-4 w-4" />}
                      </span>
                      <div>
                        <h5 className="text-xs font-extrabold text-slate-800">{a.name}</h5>
                        <span className="text-[9px] text-slate-400 font-medium">
                          {ACCOUNT_TYPES.find(t => t.value === a.type)?.label || a.type}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-0.5">
                      <button onClick={() => startEdit(a)}
                        className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all cursor-pointer">
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button onClick={() => handleDelete(a.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="text-[9px] text-slate-400 font-medium">Үлдэгдэл</span>
                    <span className="text-sm font-extrabold text-slate-800 font-display">{formatMNT(a.balance)}</span>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
