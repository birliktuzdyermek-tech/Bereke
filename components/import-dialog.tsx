"use client";

import { useState, type ChangeEvent } from "react";
import { FileUp } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { money, shortDate } from "@/lib/format";
import { parseCsvImport, type ImportResult, type ImportRow } from "@/lib/csv-import";

const MAX_ROWS = 500;
const MAX_BYTES = 1_000_000;

type Props = { open: boolean; busy: boolean; onClose: () => void; onImport: (rows: ImportRow[]) => Promise<string> };

/** CSV import: the file is read in the browser, the user sees a preview and confirms; nothing is uploaded before that. */
export function ImportDialog({ open, busy, onClose, onImport }: Props) {
  const [result, setResult] = useState<ImportResult | null>(null);
  const [fileName, setFileName] = useState("");
  const [message, setMessage] = useState("");
  const reset = () => { setResult(null); setFileName(""); setMessage(""); };

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    setMessage("");
    if (!file) return;
    if (file.size > MAX_BYTES) { setResult({ rows: [], skipped: [], error: "Файл тым үлкен (1 МБ-тан аспауы керек)." }); setFileName(file.name); input.value = ""; return; }
    setFileName(file.name);
    const text = await file.text();
    input.value = ""; // choosing the same file again must still trigger a change
    setResult(parseCsvImport(text));
  };

  const rows = result?.rows.slice(0, MAX_ROWS) ?? [];
  const confirm = async () => { setMessage(await onImport(rows)); setResult(null); };

  return <Dialog open={open} onOpenChange={next => { if (!next) { reset(); onClose(); } }}>
    <DialogContent className="form-dialog import-dialog">
      <DialogHeader><DialogTitle>Операцияларды CSV-дан импорттау</DialogTitle></DialogHeader>
      <p className="form-help">Банктен жүктеген өз CSV-файлыңызды таңдаңыз. Бірінші жолда «Дата», «Описание» және «Сумма» (немесе «Расход»/«Приход») бағандары болуы керек. Файл браузерде оқылады: растағанша ештеңе жіберілмейді. Қайталанған операциялар өткізіліп кетеді.</p>
      <label className="file-pick"><FileUp size={18}/><span>{fileName || "CSV-файлды таңдау"}</span><input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={pick}/></label>
      {result?.error && <p className="auth-error" role="alert">{result.error}</p>}
      {result && !result.error && <>
        <p className="import-summary" role="status"><b>{rows.length}</b> операция табылды{result.rows.length > MAX_ROWS ? ` (бірінші ${MAX_ROWS} жол алынады)` : ""}{result.skipped.length ? `, ${result.skipped.length} жол өткізілді` : ""}.</p>
        {rows.length > 0 && <div className="table-wrap import-preview"><table><thead><tr><th>Күні</th><th>Атауы</th><th>Санат</th><th className="right">Сома</th></tr></thead><tbody>{rows.slice(0, 5).map(row => <tr key={row.line}><td>{shortDate(row.txDate)}</td><td>{row.merchant}</td><td>{row.category}</td><td className={row.type === "income" ? "right positive" : "right"}>{row.type === "income" ? "+" : "−"}{money(row.amount)}</td></tr>)}</tbody></table></div>}
        {result.skipped.length > 0 && <details className="import-skipped"><summary>Өткізілген жолдар</summary><ul>{result.skipped.slice(0, 20).map(item => <li key={item.line}>{item.line}-жол: {item.reason}</li>)}</ul></details>}
        <button className="primary-button submit-button" disabled={busy || rows.length === 0} onClick={confirm}>{busy ? "Импортталуда…" : `${rows.length} операцияны импорттау`}</button>
      </>}
      {message && <p className="auth-success" role="status">{message}</p>}
    </DialogContent>
  </Dialog>;
}
