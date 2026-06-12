import React, { useState, useRef, useTransition, useMemo, ChangeEvent, DragEvent } from "react";
import { ImportPreviewItem, ImportSummary } from "../types";
import { formatMNT } from "./FinancialStats";
import { 
  FileDown, 
  Upload, 
  Check, 
  AlertTriangle, 
  Sparkles, 
  Database,
  ArrowRight,
  Info,
  Activity
} from "lucide-react";

interface ImporterProps {
  categories: Array<{ id: string; name: string; type: 'income' | 'expense' }>;
  token: string | null;
  onImportComplete: () => void;
}

// Sample mock CSV data strings representing real Mongolian Bank structures to guarantee instantaneous developer sandbox testing
const KHAN_BANK_SAMPLE = `Гүйлгээний огноо,Гүйлгээний утга,Орлого,Зарлага,Хэмжээ,Данс
2026-06-10,ЦАЛИН - ГОЛОМТ БАНКНААС,1500000,,1500000,Карт 5001
2026-06-11,CU SHANGRI-LA PURCHASE,,9500,9500,Карт 5001
2026-06-11,GS25 120 MONGOLIA,,4500,4500,Карт 5001
2026-06-11,UBCAB TAXI SERVICE,,18000,18000,Карт 5001
2026-06-12,МОБИКОМ ТӨЛБӨР,,25000,25000,Карт 5001
2026-06-12,ИМАРТ СҮЛЖЭЭ ДЭЛГҮҮР,,124000,124000,Карт 5001
`;

const GOLOMT_BANK_SAMPLE = `Date,Description,Credit,Debit,Amount,Balance
2026-06-10,ЦАЛИН БУУВ,1800000,,1800000,1800000
2026-06-11,POS PURCHASE CU 120,,11200,-11200,1788800
2026-06-11,НӨАТ БУЦААЛТ EBARIMT,24000,,24000,1812800
2026-06-12,ГҮЙЛГЭЭ ЮНИТЕЛ ИНТЕРНЭТ,,35000,-35000,1777800
2026-06-12,НОМИН СҮЛЖЭЭ ДЭЛГҮҮР,,89000,-89000,1688800
`;

export default function StatementImporter({ categories, token, onImportComplete }: ImporterProps) {
  const [bankName, setBankName] = useState("Khan Bank");
  const [csvText, setCsvText] = useState("");
  const [uploadedFile, setUploadedFile] = useState<{
    name: string;
    type: string;
    base64: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  
  // States of import results
  const [previewItems, setPreviewItems] = useState<ImportPreviewItem[]>([]);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [dragOver, setDragOver] = useState(false);
  
  // List of keys to ignore/skip during insert
  const [ignoredKeys, setIgnoredKeys] = useState<Set<string>>(new Set());
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();

  const handleTextChange = (text: string) => {
    startTransition(() => {
      setCsvText(text);
      if (text === "") {
        setUploadedFile(null);
      }
    });
  };

  // File triggers
  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    parseFile(file);
  };

  const parseFile = (file: File) => {
    setError("");
    const allowedExtensions = [".csv", ".xls", ".xlsx", ".pdf"];
    const ext = "." + file.name.split(".").pop()?.toLowerCase();
    
    if (!allowedExtensions.includes(ext)) {
      setError("Та зөвхөн CSV эсвэл XLSX файл оруулна уу.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      const base64 = result.split(",")[1] || result;
      
      setUploadedFile({
        name: file.name,
        type: file.type,
        base64: base64
      });
      
      if (ext === ".csv") {
        const textReader = new FileReader();
        textReader.onload = (e) => {
          setCsvText(e.target?.result as string);
        };
        textReader.readAsText(file, "UTF-8");
      } else if (ext === ".pdf") {
        setCsvText(`[PDF уншихад бэлэн: ${file.name}]`);
      } else {
        setCsvText(`[Хүснэгт уншихад бэлэн: ${file.name}]`);
      }
    };
    reader.onerror = () => {
      setError("Файл уншихад алдаа гарлаа.");
    };
    reader.readAsDataURL(file);
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      parseFile(file);
    }
  };

  // Submit file string to API to generate duplicates logs and suggested categorizations
  const handlePreviewSubmit = async () => {
    if (!csvText.trim() && !uploadedFile) {
      setError("Гүйлгээний текстийг шивэх заавар эсвэл CSV/XLS/PDF файлаа сонгоно уу.");
      return;
    }

    setError("");
    setLoading(true);
    setPreviewItems([]);
    setSummary(null);
    setIgnoredKeys(new Set());

    try {
      const response = await fetch("/api/transactions/import-preview", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          csvText: csvText,
          fileData: uploadedFile ? uploadedFile.base64 : undefined,
          fileName: uploadedFile ? uploadedFile.name : undefined,
          fileType: uploadedFile ? uploadedFile.type : undefined,
          bankName
        })
      });

      const resBody = await response.json();
      if (!response.ok) {
        throw new Error(resBody.error || "Импорт боловсруулах явцад алдаа гарлаа.");
      }

      setPreviewItems(resBody.previewItems);
      setSummary(resBody.summary);
    } catch (err: any) {
      setError(err?.message || "Файл уншихад алдаа гарлаа.");
    } finally {
      setLoading(false);
    }
  };

  const handleCategoryChangeForPreviewItem = (key: string, newCat: string) => {
    setPreviewItems(prev => prev.map(item => item.key === key ? { ...item, category: newCat } : item));
  };

  const toggleIgnoreKey = (key: string) => {
    setIgnoredKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  // Save parsed items to db
  const handleConfirmImport = async () => {
    setError("");
    setSaving(true);

    const nonDuplicates = previewItems.filter(item => !item.isDuplicate && !ignoredKeys.has(item.key));

    try {
      const response = await fetch("/api/transactions/import-confirm", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          items: nonDuplicates
        })
      });

      const resBody = await response.json();
      if (!response.ok) {
        throw new Error(resBody.error || "Гүйлгээнүүдийг баталгаажуулж хадгалахад алдаа гарав.");
      }

      // Reset
      setCsvText("");
      setUploadedFile(null);
      setPreviewItems([]);
      setSummary(null);
      setIgnoredKeys(new Set());
      onImportComplete();
    } catch (err: any) {
      setError(err?.message || "Хадгалахад холболтын асуудал үүслээ.");
    } finally {
      setSaving(false);
    }
  };

  const handleCancelImport = () => {
    setPreviewItems([]);
    setSummary(null);
    setIgnoredKeys(new Set());
    setError("");
  };

  const hasNewItems = useMemo(() => {
    return previewItems.some(i => !i.isDuplicate && !ignoredKeys.has(i.key));
  }, [previewItems, ignoredKeys]);

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200/60 shadow-xs flex flex-col h-full" id="statement-importer-panel">
      <div className="flex items-center gap-2.5 mb-4">
        <span className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
          <FileDown className="h-4.5 w-4.5" />
        </span>
        <div>
          <h3 className="text-base font-extrabold font-display text-slate-800">Банкны Хуулга Импортлох</h3>
          <p className="text-[10px] text-slate-400">Цахим хуулганы өгөгдлийг ухаалгаар хянах, дубликат шүүх</p>
        </div>
      </div>

      <div className="space-y-4" id="importer-content-flow">
        {/* Step 1 Select Bank & Paste or Upload */}
        {previewItems.length === 0 && (
          <div className="space-y-4" id="upload-flow-wrapper">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-4 border border-slate-200/30 rounded-xl">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">1. Банкны суваг сонгох</span>
                <select
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="px-3 py-1 text-xs bg-white border border-slate-200 rounded-xl focus:outline-hidden text-slate-800 font-bold"
                >
                  <option value="Khan Bank">ХААН Банк (Khan Bank)</option>
                  <option value="Golomt Bank">Голомт Банк (Golomt Bank)</option>
                  <option value="Unified Format">Бусад уян хатан баганан формат</option>
                </select>
              </div>

              {/* Instant Sandbox Loader Buttons */}
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => {
                    setBankName("Khan Bank");
                    setCsvText(KHAN_BANK_SAMPLE);
                  }}
                  className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100/80 text-indigo-700 text-[10px] font-bold rounded-lg border border-indigo-100 transition-all cursor-pointer"
                >
                  Хаан жишээ ачаалах
                </button>
                <button
                  onClick={() => {
                    setBankName("Golomt Bank");
                    setCsvText(GOLOMT_BANK_SAMPLE);
                  }}
                  className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-700 text-[10px] font-bold rounded-lg border border-emerald-100 transition-all cursor-pointer"
                >
                  Голомт жишээ ачаалах
                </button>
              </div>
            </div>

            {/* Drag drop window */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                dragOver 
                  ? "border-indigo-500 bg-indigo-50/20" 
                  : "border-slate-300 hover:border-slate-500 bg-slate-50/50 hover:bg-slate-50"
              }`}
              id="file-dragon-drop"
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept=".csv,.pdf,.xls,.xlsx"
                className="hidden"
              />
              <Upload className="h-8 w-8 text-slate-400 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-700">Файлаа чирч оруулна уу, эсвэл энд дарж сонгоно уу</p>
              <p className="text-[9px] text-slate-400 mt-1">CSV эсвэл XLSX файл (AI боловсруулалтаар шууд уншина)</p>
            </div>

            {/* Raw Text Input option */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
                  Эсвэл CSV текстийг доор хуулж болно
                </label>
                {csvText && (
                  <button 
                    onClick={() => handleTextChange("")}
                    className="text-[9px] text-rose-500 hover:underline cursor-pointer"
                  >
                    Арилгах
                  </button>
                )}
              </div>
              <textarea
                value={csvText}
                onChange={(e) => handleTextChange(e.target.value)}
                placeholder="Гүйлгээний утга,Дүн,Огноо... хуулж тавина уу"
                className="w-full h-28 p-3 text-[10px] font-mono bg-slate-900 text-white rounded-xl focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
                id="raw-csv-textarea"
			  />
            </div>

            {error && (
              <p className="p-3 text-xs font-bold text-rose-650 bg-rose-50 border border-rose-100 rounded-xl">
                 {error}
              </p>
            )}

            <button
              onClick={handlePreviewSubmit}
              disabled={loading || !csvText.trim()}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 text-white font-bold rounded-xl text-xs transition-all tracking-wide uppercase cursor-pointer"
            >
              {loading ? "Уншиж байна..." : "Урьдчилан Түр Шүүж Харах"}
            </button>
          </div>
        )}

        {/* Step 2 Render Preview counters and transactions List */}
        {previewItems.length > 0 && summary && (
          <div className="space-y-4" id="importer-preview-block">
            {/* Audit Status Counters Panel */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2" id="importer-dashboard-header">
              <div className="p-2.5 bg-slate-50 border border-slate-200/40 rounded-xl text-center">
                <span className="text-[9px] font-bold text-slate-400 block uppercase">Хайсан мөр</span>
                <span className="text-xs font-extrabold text-slate-800">{summary.totalRows}</span>
              </div>
              <div className="p-2.5 bg-emerald-50 border border-emerald-100/50 rounded-xl text-center">
                <span className="text-[9px] font-bold text-emerald-700 block uppercase">Оруулах шинэ</span>
                <span className="text-xs font-extrabold text-emerald-800">{summary.validRows - ignoredKeys.size}</span>
              </div>
              <div className="p-2.5 bg-amber-50 border border-amber-100/50 rounded-xl text-center">
                <span className="text-[9px] font-bold text-amber-700 block uppercase">Дубликат (Алгасах)</span>
                <span className="text-xs font-extrabold text-amber-800">{summary.duplicateRows}</span>
              </div>
              <div className="p-2.5 bg-indigo-50 border border-indigo-100/50 rounded-xl text-center animate-pulse">
                <span className="text-[9px] font-bold text-indigo-700 block uppercase">Шүүлт шаардлагатай</span>
                <span className="text-xs font-extrabold text-indigo-800">{summary.needsReviewRows}</span>
              </div>
              <div className="p-2.5 bg-rose-50 border border-rose-100/50 rounded-xl text-center">
                <span className="text-[9px] font-bold text-rose-700 block uppercase">Алдаатай мөр</span>
                <span className="text-xs font-extrabold text-rose-800">{summary.invalidRows}</span>
              </div>
            </div>

            {/* Tabular Preview display list */}
            <div className="border border-slate-200 rounded-xl overflow-hidden" id="importer-preview-list-wrapper">
              <div className="max-h-[300px] overflow-y-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-100 text-[10px] text-slate-550 font-extrabold uppercase sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">Огноо</th>
                      <th className="p-2.5">Утга</th>
                      <th className="p-2.5">Хэвжүүлсэн</th>
                      <th className="p-2.5 text-right">Дүн (₮)</th>
                      <th className="p-2.5">Санал болгох Ангилал</th>
                      <th className="p-2.5 text-center">Итгэлцүүр</th>
                      <th className="p-2.5 text-center">Төлөв</th>
                      <th className="p-2.5 text-center">Үйлдэл</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewItems.map((item) => {
                      const isIgnored = ignoredKeys.has(item.key);
                      const finalStatus = isIgnored 
                        ? 'ignored' 
                        : (item.isDuplicate 
                           ? 'duplicate' 
                           : ((item.confidence || 0) < 0.7 ? 'needs_review' : 'ready'));
                      
                      return (
                        <tr 
                          key={item.key} 
                          className={`hover:bg-slate-50/50 transition-colors ${
                            item.isDuplicate ? "bg-slate-100/60 opacity-60" : ""
                          } ${isIgnored ? "bg-rose-50/20 opacity-50 line-through" : ""}`}
                        >
                          <td className="p-2 font-mono whitespace-nowrap text-[10px]">{item.date}</td>
                          <td className="p-2 font-medium text-slate-800 max-w-[120px] truncate" title={item.description}>{item.description}</td>
                          <td className="p-2 text-indigo-700 font-semibold max-w-[100px] truncate">{item.normalizedMerchant || item.normalizedDescription}</td>
                          <td className={`p-2 text-right font-extrabold text-[11px] ${
                            item.direction === "income" ? "text-emerald-600" : "text-slate-900"
                          }`}>
                            {item.direction === "income" ? "+" : "-"}
                            {formatMNT(item.amount)}
                          </td>
                          <td className="p-2 select-none">
                            {item.isDuplicate || isIgnored ? (
                              <span className="text-[10px] text-slate-400 italic">Сонгох боломжгүй</span>
                            ) : (
                              <select
                                value={item.category}
                                onChange={(e) => handleCategoryChangeForPreviewItem(item.key, e.target.value)}
                                className="w-full text-[10px] px-1 py-0.5 bg-white border border-slate-200 rounded-lg focus:outline-hidden text-slate-850 font-bold"
                              >
                                {categories
                                  .filter(c => c.type === (item.direction === 'income' ? 'income' : 'expense'))
                                  .map(c => (
                                    <option key={c.id} value={c.name}>{c.name}</option>
                                  ))
                                }
                                <option value="Бусад">Бусад</option>
                              </select>
                            )}
                          </td>
                          <td className="p-2 text-center font-mono font-bold text-[10px]">
                            {item.isDuplicate || isIgnored ? "-" : `${Math.round((item.confidence || 0.4) * 100)}%`}
                          </td>
                          <td className="p-2 text-center whitespace-nowrap">
                            {finalStatus === 'ignored' && (
                              <span className="text-[8px] bg-slate-150 text-slate-500 border border-slate-300 px-1.5 py-0.2 rounded-md font-bold uppercase">
                                Алгассан
                              </span>
                            )}
                            {finalStatus === 'duplicate' && (
                              <span className="text-[8px] bg-slate-200 text-slate-600 border border-slate-300 px-1.5 py-0.2 rounded-md font-bold uppercase" title="Уг гүйлгээ системд аль хэдийн бүртгэлтэй байна.">
                                Дубликат
                              </span>
                            )}
                            {finalStatus === 'needs_review' && (
                              <span className="text-[8px] bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.2 rounded-md font-bold uppercase" title="Ангилал шалгах шаардлагатай байна">
                                Хянах
                              </span>
                            )}
                            {finalStatus === 'ready' && (
                              <span className="text-[8px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.2 rounded-md font-bold uppercase flex items-center justify-center gap-0.5" title="Баталгаажуулсан зөв ангилал">
                                <Check className="h-2 w-2" /> Шинэ
                              </span>
                            )}
                          </td>
                          <td className="p-2 text-center">
                            {!item.isDuplicate && (
                              <button
                                onClick={() => toggleIgnoreKey(item.key)}
                                className={`px-2 py-0.5 text-[9px] font-extrabold rounded-lg border transition-all cursor-pointer ${
                                  isIgnored
                                    ? "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                                    : "bg-rose-50 text-rose-700 border-rose-100 hover:bg-rose-100"
                                }`}
                              >
                                {isIgnored ? "Оруулах" : "Алгасах"}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Note info explaining duplicates */}
            <div className="bg-indigo-50/50 border border-indigo-100 p-3 rounded-xl flex gap-2">
              <Info className="h-4 w-4 text-indigo-500 mt-0.5 flex-shrink-0" />
              <p className="text-[10px] text-indigo-900 font-medium leading-normal">
                Баталгаажуулахын өмнө гүйлгээний ангиллыг солих буюу хүсэхгүй мөрөө <strong>"Алгасах"</strong> товчоор хасаж болно. Дубликат болон Алгассан гүйлгээ хадгалагдахгүй.
              </p>
            </div>

            {error && (
              <p className="p-3 text-xs font-bold text-rose-650 bg-rose-50 border border-rose-100 rounded-xl text-left">
                ⚠️ {error}
              </p>
            )}

            {/* Confirmation actions bar */}
            <div className="flex gap-3 justify-end">
              <button
                disabled={saving}
                onClick={handleCancelImport}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200/80 text-slate-700 font-bold border border-slate-200 text-xs rounded-xl transition-all cursor-pointer"
              >
                Буцъя / Цуцлах
              </button>
              
              <button
                disabled={saving || !hasNewItems}
                onClick={handleConfirmImport}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold text-xs rounded-xl tracking-wide uppercase transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                {saving ? (
                  <span>Хадгалж байна...</span>
                ) : (
                  <>
                    <Database className="h-4 w-4" />
                    <span>Импорт БАТЛАХ ({previewItems.filter(i => !i.isDuplicate && !ignoredKeys.has(i.key)).length})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
