import React, { useState, useTransition, FormEvent } from "react";
import { Category } from "../types";
import { Plus, Edit3, Trash2, FolderCode, Save, X, Activity } from "lucide-react";

interface CategoryManagerProps {
  categories: Category[];
  onCreateCategory: (name: string, type: 'income' | 'expense') => Promise<void>;
  onEditCategory: (id: string, newName: string) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
}

export default function CategoryManager({ 
  categories, 
  onCreateCategory, 
  onEditCategory, 
  onDeleteCategory 
}: CategoryManagerProps) {
  const [name, setName] = useState("");
  const [type, setType] = useState<'income' | 'expense'>("expense");
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [loading, setLoading] = useState(false);

  // States for inline editing custom categories
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const [isPending, startTransition] = useTransition();

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!name.trim()) {
      setError("Ангиллын нэр оруулна уу.");
      return;
    }

    setLoading(true);
    try {
      await onCreateCategory(name.trim(), type);
      setName("");
      setSuccessMsg("Шинэ ангилал амжилттай нэмэгдлээ!");
      setTimeout(() => setSuccessMsg(""), 3000);
    } catch (err: any) {
      setError(err?.message || "Ангилал нэмж чадсангүй.");
    } finally {
      setLoading(false);
    }
  };

  const handleStartEdit = (cat: Category) => {
    setEditingId(cat.id);
    setEditingName(cat.name);
  };

  const handleSaveEdit = async (catId: string) => {
    if (!editingName.trim()) return;
    try {
      await onEditCategory(catId, editingName.trim());
      setEditingId(null);
    } catch {
      setError("Засварлаж чадсангүй.");
    }
  };

  const handleDelete = async (catId: string) => {
    startTransition(async () => {
      try {
        await onDeleteCategory(catId);
      } catch (err: any) {
        setError(err?.message || "Уг ангиллыг устгах боломжгүй (гүйлгээнд ашиглаж байна).");
      }
    });
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col h-full" id="category-manager-card">
      <div className="flex items-center gap-2.5 mb-4">
        <span className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
          <FolderCode className="h-4.5 w-4.5" />
        </span>
        <div>
          <h3 className="text-base font-extrabold font-display text-slate-800">Категори Удирдлага</h3>
          <p className="text-[10px] text-slate-400 font-medium">Ангиллыг харах, өөрийн хэрэгцээнд тааруулан үүсгэх</p>
        </div>
      </div>

      {/* Main Grid: Add Section and View/Edit Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 flex-1">
        
        {/* Create Form Column */}
        <div className="space-y-4" id="category-create-panel">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Шинэ Ангилал Нэмэх</span>
          
          <form onSubmit={handleCreate} className="space-y-3 p-4 bg-slate-50 border border-slate-200/40 rounded-xl">
            {/* Type selector */}
            <div className="flex bg-slate-200/50 p-0.5 rounded-lg">
              <button
                type="button"
                className={`flex-1 py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer uppercase ${
                  type === "expense" ? "bg-white text-rose-600 shadow-3xs" : "text-slate-500 hover:text-slate-800"
                }`}
                onClick={() => setType("expense")}
              >
                Зарлагын Ангилал
              </button>
              <button
                type="button"
                className={`flex-1 py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer uppercase ${
                  type === "income" ? "bg-white text-emerald-600 shadow-3xs" : "text-slate-500 hover:text-slate-800"
                }`}
                onClick={() => setType("income")}
              >
                Орлогын Ангилал
              </button>
            </div>

            {/* Name Input */}
            <div>
              <label className="block text-[9px] font-extrabold text-slate-400 uppercase mb-1">Ангиллын нэр</label>
              <input
                type="text"
                placeholder="жишээ нь: Спорт, Хобби, Буяны үйлс"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:border-indigo-500 text-slate-800 transition-all font-bold"
                required
              />
            </div>

            {error && <p className="text-[10px] text-rose-600 font-bold bg-rose-50 p-2 rounded-lg border border-rose-100">{error}</p>}
            {successMsg && <p className="text-[10px] text-emerald-600 font-bold bg-emerald-50 p-2 rounded-lg border border-emerald-100">{successMsg}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold rounded-xl text-[10px] uppercase cursor-pointer"
            >
              {loading ? "Нэмж байна..." : "Ангилал Нэмэх"}
            </button>
          </form>
        </div>

        {/* Categories View List Column */}
        <div className="flex flex-col space-y-2 h-full" id="categories-list-panel">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Категориудын Бүртгэл</span>
          
          <div className="flex-1 overflow-y-auto max-h-[220px] pr-1 space-y-1.5" id="view-categories-scroll">
            {categories.map((cat) => {
              const isEditing = editingId === cat.id;
              const isExpense = cat.type === "expense";
              const typeLabel = isExpense ? "Зарлага" : "Орлого";
              const typeColor = isExpense ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700";

              return (
                <div 
                  key={cat.id} 
                  className={`flex items-center justify-between p-2.5 bg-slate-50 border border-slate-100/60 rounded-xl transition-all ${
                    isPending ? "opacity-60" : ""
                  }`}
                >
                  <div className="flex items-center gap-2 flex-1 mr-2 min-w-0">
                    <span className={`text-[8.5px] font-extrabold px-1.5 py-0.5 rounded-md uppercase flex-shrink-0 ${typeColor}`}>
                      {typeLabel}
                    </span>
                    
                    {isEditing ? (
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="flex-1 px-2 py-0.5 text-xs bg-white border border-indigo-400 focus:outline-hidden text-slate-800 font-bold rounded-md"
                        autoFocus
                      />
                    ) : (
                      <span className="text-xs font-bold text-slate-750 truncate">
                        {cat.name}
                      </span>
                    )}

                    {!cat.isCustom && (
                      <span className="text-[8px] bg-slate-200/50 text-slate-400 font-bold px-1 rounded-sm">Систем</span>
                    )}
                  </div>

                  {/* Action buttons */}
                  {cat.isCustom && (
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {isEditing ? (
                        <>
                          <button
                            onClick={() => handleSaveEdit(cat.id)}
                            className="p-1 hover:bg-emerald-50 text-emerald-600 rounded-lg cursor-pointer"
                            title="Хадгалах"
                          >
                            <Save className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="p-1 hover:bg-slate-200 text-slate-500 rounded-lg cursor-pointer"
                            title="Цуцлах"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => handleStartEdit(cat)}
                            className="p-1.5 hover:bg-white border border-transparent hover:border-slate-200 text-slate-400 hover:text-slate-750 rounded-lg transition-all cursor-pointer"
                            title="Нэрийг засах"
                          >
                            <Edit3 className="h-3 w-3" />
                          </button>
                          <button
                            onClick={() => handleDelete(cat.id)}
                            className="p-1.5 hover:bg-white border border-transparent hover:border-slate-200 text-slate-405 hover:text-rose-600 rounded-lg transition-all cursor-pointer"
                            title="Устгах"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}
