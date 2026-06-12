import React, { useState, startTransition, FormEvent } from "react";
import { Category } from "../types";
import { PlusCircle, Tag, Calendar, Wallet, FileText, ArrowRightLeft } from "lucide-react";

interface FormProps {
  categories: Category[];
  onAddTransaction: (data: {
    amount: number;
    direction: 'income' | 'expense' | 'transfer';
    category: string;
    description: string;
    occurredAt: string;
    account: string;
    note?: string;
  }) => Promise<boolean>;
}

export default function TransactionForm({ categories, onAddTransaction }: FormProps) {
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<'income' | 'expense' | 'transfer'>("expense");
  const [category, setCategory] = useState("");
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString().split("T")[0]);
  const [account, setAccount] = useState("Голомт Карт");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Filter categories by type
  const availableCategories = categories.filter(c => c.type === (direction === 'income' ? 'income' : 'expense'));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");

    // Validate Description
    if (!description.trim()) {
      setError("Гүйлгээний утгыг оруулна уу.");
      return;
    }

    // Validate Amount
    const amtVal = Number(amount);
    if (!amount || isNaN(amtVal) || amtVal <= 0) {
      setError("Гүйлгээний дүнг зөв эерэг тоогоор оруулна уу.");
      return;
    }

    if (!Number.isInteger(amtVal)) {
      setError("Төгрөгийн гүйлгээний дүн зөвхөн бүхэл тоо байна.");
      return;
    }

    // Validate Date
    if (!occurredAt) {
      setError("Гүйлгээний огноо сонгоно уу.");
      return;
    }

    // Validate Category
    let selectedCategory = category;
    if (direction === 'transfer') {
      selectedCategory = "Шилжүүлэг/Transfer";
    } else {
      if (!selectedCategory) {
        // Fallback to first available category
        if (availableCategories.length > 0) {
          selectedCategory = availableCategories[0].name;
        } else {
          setError("Гүйлгээний ангилал сонгоно уу.");
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const success = await onAddTransaction({
        amount: amtVal,
        direction,
        category: selectedCategory,
        description: description.trim(),
        occurredAt,
        account: account.trim(),
        note: note.trim() || undefined
      });

      if (success) {
        // Reset form
        setDescription("");
        setAmount("");
        setNote("");
        setError("");
        // Reset chosen category to first available
        if (availableCategories.length > 0) {
          setCategory(availableCategories[0].name);
        }
      }
    } catch {
      setError("Гүйлгээг хадгалахад алдаа гарлаа. Дахин оролдоно уу.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDirectionChange = (dir: 'income' | 'expense' | 'transfer') => {
    startTransition(() => {
      setDirection(dir);
      const filtered = categories.filter(c => c.type === (dir === 'income' ? 'income' : 'expense'));
      if (filtered.length > 0) {
        setCategory(filtered[0].name);
      } else {
        setCategory("");
      }
    });
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs" id="transaction-form-card">
      <h3 className="text-base font-extrabold font-display text-slate-800 mb-4 flex items-center gap-2">
        <PlusCircle className="h-5 w-5 text-indigo-600" />
        Гүйлгээ Бүртгэх
      </h3>

      <form onSubmit={handleSubmit} className="space-y-4" id="add-transaction-form">
        {/* Direction Switcher Row */}
        <div className="flex bg-slate-100 p-1 rounded-xl" id="direction-tabs-wrapper">
          <button
            type="button"
            className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              direction === "expense"
                ? "bg-white text-rose-600 shadow-3xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
            onClick={() => handleDirectionChange("expense")}
            id="btn-direction-expense"
          >
            Зарлага
          </button>
          <button
            type="button"
            className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              direction === "income"
                ? "bg-white text-emerald-600 shadow-3xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
            onClick={() => handleDirectionChange("income")}
            id="btn-direction-income"
          >
            Орлого
          </button>
          <button
            type="button"
            className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              direction === "transfer"
                ? "bg-white text-indigo-600 shadow-3xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
            onClick={() => handleDirectionChange("transfer")}
            id="btn-direction-transfer"
          >
            Шилжүүлэг
          </button>
        </div>

        {/* Description Input */}
        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            Гүйлгээний утга
          </label>
          <div className="relative">
            <span className="absolute left-3 top-2.5 text-slate-400">
              <Tag className="h-4 w-4" />
            </span>
            <input
              type="text"
              placeholder="жишээ нь: Номин Сүлжээ Дэлгүүр, Цалин"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 focus:bg-white text-slate-800 transition-all"
              id="input-description"
              required
            />
          </div>
        </div>

        {/* Amount Input */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Дүн (₮) - Бүхэл тоо
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2 text-xs font-bold text-slate-500 leading-normal">
                ₮
              </span>
              <input
                type="number"
                step="1"
                min="1"
                placeholder="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full pl-7 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 focus:bg-white text-slate-800 font-bold transition-all"
                id="input-amount"
                required
              />
            </div>
          </div>

          {/* Date Input */}
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Гүйлгээний огноо
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-slate-400">
                <Calendar className="h-4 w-4" />
              </span>
              <input
                type="date"
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 focus:bg-white text-slate-800 transition-all"
                id="input-occurred-at"
                required
              />
            </div>
          </div>
        </div>

        {/* Category Selector, only if NOT transfer */}
        {direction !== 'transfer' && (
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Ангилал сонгох
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 focus:bg-white text-slate-800 transition-all"
              id="select-category"
            >
              {availableCategories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Transfer Warning Card */}
        {direction === 'transfer' && (
          <div className="bg-indigo-50/50 p-2.5 rounded-xl border border-indigo-100/65 flex gap-2">
            <ArrowRightLeft className="h-4 w-4 text-indigo-500 flex-shrink-0 mt-0.5" />
            <p className="text-[10px] text-indigo-700 leading-normal">
              Дотоод дансны шилжүүлгүүд ангилал сонгох шаардлагагүй (Бусад ангилал доор автомат харагдана).
            </p>
          </div>
        )}

        {/* Account & Notes Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Данс
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-slate-400">
                <Wallet className="h-3.5 w-3.5" />
              </span>
              <input
                type="text"
                placeholder="Жишээ нь: Хаан банк, Бэлэн"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 focus:bg-white text-slate-800 transition-all"
                id="input-account"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Тэмдэглэл (Сонголттой)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-slate-400">
                <FileText className="h-3.5 w-3.5" />
              </span>
              <input
                type="text"
                placeholder="Нэмэлт нөхцөлүүд"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 focus:bg-white text-slate-800 transition-all"
                id="input-note"
              />
            </div>
          </div>
        </div>

        {/* Error Notification */}
        {error && (
          <p className="text-xs text-rose-600 font-semibold leading-normal p-2.5 bg-rose-50 border border-rose-100 rounded-xl" id="form-error-msg">
            ⚠️ {error}
          </p>
        )}

        {/* Submit Action */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold rounded-xl text-xs transition-all shadow-xs cursor-pointer active:scale-[0.98] leading-none uppercase"
          id="btn-submit-transaction"
        >
          {submitting ? "Бүртгэж байна..." : "Гүйлгээ Баталгаажуулах"}
        </button>
      </form>
    </div>
  );
}
