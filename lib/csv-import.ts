/** Reads a bank statement exported as CSV (the user's own file). Nothing is sent anywhere until the user confirms the preview. */
export type ImportRow = { txDate: string; merchant: string; amount: number; type: "income" | "expense"; category: string; line: number };
export type ImportResult = { rows: ImportRow[]; skipped: { line: number; reason: string }[]; error?: string };

const ALIASES: Record<"date" | "merchant" | "amount" | "debit" | "credit" | "type" | "category", string[]> = {
  date: ["дата", "дата операции", "дата транзакции", "date", "transaction date", "күні", "күн"],
  merchant: ["описание", "наименование", "назначение", "получатель", "контрагент", "детали", "details", "description", "merchant", "payee", "атауы", "сипаттама"],
  amount: ["сумма", "сумма операции", "amount", "сома"],
  debit: ["расход", "дебет", "debit", "списание", "шығыс"],
  credit: ["приход", "кредит", "credit", "зачисление", "кіріс"],
  type: ["тип", "тип операции", "type", "түрі"],
  category: ["категория", "category", "санат"],
};
const INCOME_WORDS = ["income", "credit", "доход", "приход", "пополнение", "кіріс", "зачисление"];
const EXPENSE_WORDS = ["expense", "debit", "расход", "покупка", "списание", "шығыс", "оплата"];

const INCOME_GUESS: [string, string[]][] = [
  ["Жалақы", ["зарплат", "жалақы", "salary", "аванс"]],
  ["Сыйлық", ["подар", "сыйлық", "gift"]],
  ["Қосымша табыс", ["фриланс", "freelance", "кэшбэк", "cashback", "процент"]],
];
const EXPENSE_GUESS: [string, string[]][] = [
  ["Азық-түлік", ["magnum", "small", "galmart", "ramstore", "супермаркет", "market", "маркет", "продукт", "дүкен", "магазин"]],
  ["Көлік", ["такси", "taxi", "yandex go", "indrive", "азс", "helios", "бензин", "парковк", "автобус", "метро"]],
  ["Тамақтану", ["cafe", "кафе", "ресторан", "restaurant", "kfc", "burger", "wolt", "glovo", "coffee", "кофе", "пицц"]],
  ["Денсаулық", ["аптек", "дәріхана", "pharm", "клиник", "медицин", "стоматолог"]],
  ["Ойын-сауық", ["netflix", "spotify", "youtube", "кино", "kino", "cinema", "steam", "playstation", "театр"]],
  ["Білім", ["курс", "школ", "universit", "coursera", "udemy", "университет"]],
  ["Тұрғын үй", ["аренда", "жалдау", "пәтер", "коммунал", "квартплат", "жкх"]],
];
const guessCategory = (merchant: string, type: "income" | "expense") => {
  const text = merchant.toLowerCase();
  return (type === "income" ? INCOME_GUESS : EXPENSE_GUESS).find(([, words]) => words.some(word => text.includes(word)))?.[0] ?? "Басқа";
};

/** Splits CSV text into rows of cells; quotes may hold the delimiter, a line break or a doubled quote. */
export function splitCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const push = () => { row.push(cell); cell = ""; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) push();
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; push(); rows.push(row); row = []; }
    else cell += ch;
  }
  if (cell || row.length) { push(); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ""));
}

const detectDelimiter = (firstLine: string) => [";", "\t", ","].map(d => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];

export function parseDate(raw: string): string | null {
  const text = raw.trim().replace(/[T ]\d{1,2}:\d{2}(:\d{2})?.*$/, "");
  let y: number, m: number, d: number;
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})$/))) [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3].length === 2 ? `20${match[3]}` : match[3])];
  else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** "1 234,50", "1,234.50", "-5 000 ₸", "(300)" → signed whole tenge, or null. */
export function parseAmount(raw: string): number | null {
  let text = raw.trim().replace(/[\s ₸]|kzt/gi, "").replace(/−|–/g, "-");
  if (!text) return null;
  let negative = false;
  if (/^\(.*\)$/.test(text)) { negative = true; text = text.slice(1, -1); }
  if (text.startsWith("-")) { negative = true; text = text.slice(1); }
  else if (text.startsWith("+")) text = text.slice(1);
  if (!/^[\d.,]+$/.test(text)) return null;
  const lastComma = text.lastIndexOf(","), lastDot = text.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) text = lastComma > lastDot ? text.replace(/\./g, "").replace(",", ".") : text.replace(/,/g, "");
  else if (lastComma >= 0) text = /,\d{1,2}$/.test(text) ? text.replace(",", ".") : text.replace(/,/g, "");
  else if (lastDot >= 0 && !/\.\d{1,2}$/.test(text)) text = text.replace(/\./g, "");
  const value = Math.round(Number(text));
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

export function parseCsvImport(input: string): ImportResult {
  const text = input.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/).find(line => line.trim()) ?? "";
  if (!firstLine) return { rows: [], skipped: [], error: "Файл бос" };
  const table = splitCsv(text, detectDelimiter(firstLine));
  const header = table[0].map(cell => cell.trim().toLowerCase());
  const find = (key: keyof typeof ALIASES) => header.findIndex(cell => ALIASES[key].includes(cell));
  const col = { date: find("date"), merchant: find("merchant"), amount: find("amount"), debit: find("debit"), credit: find("credit"), type: find("type"), category: find("category") };
  const hasMoney = col.amount >= 0 || col.debit >= 0 || col.credit >= 0;
  if (col.date < 0 || col.merchant < 0 || !hasMoney) {
    return { rows: [], skipped: [], error: "Бағандар танылмады. Бірінші жолда «Дата», «Описание» және «Сумма» (немесе «Расход»/«Приход») болуы керек." };
  }
  const rows: ImportRow[] = [], skipped: ImportResult["skipped"] = [];
  table.slice(1).forEach((cells, index) => {
    const line = index + 2;
    const cell = (i: number) => (i >= 0 ? cells[i] ?? "" : "").trim();
    const txDate = parseDate(cell(col.date));
    const merchant = cell(col.merchant).slice(0, 80);
    if (!txDate) return void skipped.push({ line, reason: "күні танылмады" });
    if (!merchant) return void skipped.push({ line, reason: "атауы бос" });
    let type: "income" | "expense" | null = null;
    let amount: number | null = null;
    if (col.debit >= 0 || col.credit >= 0) {
      const debit = Math.abs(parseAmount(cell(col.debit)) ?? 0), credit = Math.abs(parseAmount(cell(col.credit)) ?? 0);
      if (debit > 0 && credit === 0) { type = "expense"; amount = debit; }
      else if (credit > 0 && debit === 0) { type = "income"; amount = credit; }
    }
    if (amount === null && col.amount >= 0) {
      const signed = parseAmount(cell(col.amount));
      if (signed !== null && signed !== 0) {
        amount = Math.abs(signed);
        const word = cell(col.type).toLowerCase();
        type = INCOME_WORDS.some(w => word.includes(w)) ? "income" : EXPENSE_WORDS.some(w => word.includes(w)) ? "expense" : signed < 0 ? "expense" : "income";
      }
    }
    if (amount === null || type === null || amount < 1 || amount > 1_000_000_000) return void skipped.push({ line, reason: "сома танылмады" });
    const given = cell(col.category);
    const known = type === "income" ? ["Жалақы", "Қосымша табыс", "Сыйлық", "Басқа"] : ["Азық-түлік", "Көлік", "Тамақтану", "Тұрғын үй", "Денсаулық", "Ойын-сауық", "Білім", "Сауда", "Басқа"];
    rows.push({ txDate, merchant, amount, type, category: known.includes(given) ? given : guessCategory(merchant, type), line });
  });
  return { rows, skipped };
}
