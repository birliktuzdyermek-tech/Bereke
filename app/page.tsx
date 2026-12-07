"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { AlertTriangle, PiggyBank, Lock, CreditCard, Ellipsis, Info, Target, LayoutDashboard, LogOut, Pencil, Plus, ReceiptText, RefreshCw, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { AuthDialog, type AuthMode } from "@/components/auth-dialog";
import { BudgetPanel } from "@/components/budget-panel";
import { Overview } from "@/components/overview";
import { CategoryBadge } from "@/components/category-badge";
import { Welcome } from "@/components/welcome";
import { CardsView } from "@/components/cards-view";
import { daysAgo, money, shortDate, today } from "@/lib/format";
import { analyticsFromRows, periodBounds, type Analytics } from "@/lib/analytics";
import type { Finance, Goal, Sub, Tx } from "@/lib/finance-types";
import { SubscriptionSuggestions } from "@/components/subscription-suggestions";
import { checkConfirmed, detectSubscriptions, type Candidate } from "@/lib/recurring";
import { buildInsights, type Insight } from "@/lib/insights";
import { formatKzPhone } from "@/lib/phone";
import { GoalsView } from "@/components/goals-view";
import { WakeSplash } from "@/components/wake-splash";
import { ImportDialog } from "@/components/import-dialog";
import type { ImportRow } from "@/lib/csv-import";
import { PreferencesControls } from "@/components/preferences-provider";
import { apiFetch } from "@/lib/api-fetch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Modal = "transaction" | "subscription" | "card" | null;
const incomeCategories = ["Жалақы", "Қосымша табыс", "Сыйлық", "Басқа"];
const categories = ["Азық-түлік", "Көлік", "Тамақтану", "Тұрғын үй", "Денсаулық", "Ойын-сауық", "Білім", "Сауда", "Басқа"];
const monthsAgo = (months: number, day: number) => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth() - months, day)).toISOString().slice(0, 10); };
const sampleTx: [string, string, number, Tx["type"], number, number, number | null][] = [
  ["Жалақы", "Жалақы", 480000, "income", 0, 1, null], ["Magnum", "Азық-түлік", 28500, "expense", 0, 2, 1], ["Такси", "Көлік", 6800, "expense", 0, 3, 1],
  ["Кафе", "Тамақтану", 12500, "expense", 0, 3, 1], ["Фриланс", "Қосымша табыс", 85000, "income", 0, 4, null], ["Кино", "Ойын-сауық", 7900, "expense", 0, 4, 1],
  ["Жалақы", "Жалақы", 480000, "income", 1, 1, null], ["Пәтер жалы", "Тұрғын үй", 150000, "expense", 1, 5, null], ["Magnum", "Азық-түлік", 64200, "expense", 1, 9, 1], ["Дәріхана", "Денсаулық", 9800, "expense", 1, 14, 1],
  ["Жалақы", "Жалақы", 480000, "income", 2, 1, null], ["Пәтер жалы", "Тұрғын үй", 150000, "expense", 2, 5, null], ["Киім дүкені", "Сауда", 58000, "expense", 2, 17, 1], ["Фриланс", "Қосымша табыс", 120000, "income", 2, 20, null],
  ["Жалақы", "Жалақы", 450000, "income", 3, 1, null], ["Пәтер жалы", "Тұрғын үй", 150000, "expense", 3, 5, null], ["Magnum", "Азық-түлік", 71300, "expense", 3, 11, 1],
  ["Жалақы", "Жалақы", 450000, "income", 4, 1, null], ["Пәтер жалы", "Тұрғын үй", 150000, "expense", 4, 5, null], ["Курс", "Білім", 45000, "expense", 4, 12, null],
  ["Жалақы", "Жалақы", 450000, "income", 5, 1, null], ["Пәтер жалы", "Тұрғын үй", 150000, "expense", 5, 5, null], ["Такси", "Көлік", 21400, "expense", 5, 18, 1],
  // recurring payments for the 12th lesson: clean series, price change, skipped month, and a confirmed subscription with a new price
  ["Netflix", "Ойын-сауық", 3990, "expense", 0, 8, 1], ["NETFLIX *4421", "Ойын-сауық", 3990, "expense", 1, 8, 1], ["Netflix", "Ойын-сауық", 3990, "expense", 2, 9, 1], ["Netflix", "Ойын-сауық", 3990, "expense", 3, 8, 1],
  ["Yandex Plus", "Ойын-сауық", 1990, "expense", 1, 15, 1], ["Yandex Plus", "Ойын-сауық", 1990, "expense", 2, 15, 1], ["Yandex Plus", "Ойын-сауық", 1990, "expense", 3, 15, 1], ["Yandex Plus", "Ойын-сауық", 2490, "expense", 0, 15, 1],
  ["Fitness Club", "Денсаулық", 15000, "expense", 0, 3, 1], ["Fitness Club", "Денсаулық", 15000, "expense", 1, 3, 1], ["Fitness Club", "Денсаулық", 15000, "expense", 3, 3, 1], ["Fitness Club", "Денсаулық", 15000, "expense", 4, 3, 1],
  ["YouTube Premium", "Ойын-сауық", 2990, "expense", 0, 12, 1], ["YouTube Premium", "Ойын-сауық", 2690, "expense", 1, 12, 1], ["YouTube Premium", "Ойын-сауық", 2690, "expense", 2, 12, 1],
];
const sample: Finance = { cancellations: [], goals: [], categories: [], user: { name: "Ерасыл", email: "Үлгі кабинет" }, budgets: [], cards: [{ id: 1, bankName: "Kaspi Gold", last4: "2486" }, { id: 2, bankName: "Halyk Bank", last4: "7310" }],
  transactions: sampleTx.map(([merchant, category, amount, type, ago, day, cardId], i) => ({ id: i + 1, merchant, category, amount, type, txDate: monthsAgo(ago, day) > today() ? today() : monthsAgo(ago, day), cardId })),
  subscriptions: [{ id: 1, merchant: "YouTube Premium", monthlyAmount: 2690, nextPayment: today(), status: "active" }, { id: 2, merchant: "Spotify", monthlyAmount: 2390, nextPayment: today(), status: "active" }] };

export default function Home() {
  const [data, setData] = useState<Finance | null>(null);
  const [demo, setDemo] = useState(false);
  const [guest, setGuest] = useState(false);
  // A free Render API sleeps after 15 minutes; its first answer is a 502/503 while it wakes. Retry quietly instead of showing an error.
  const [waking, setWaking] = useState(false);
  const wakeTries = useRef(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("overview");
  const [period, setPeriod] = useState("3");
  const [modal, setModal] = useState<Modal>(null);
  const [editingTransaction, setEditingTransaction] = useState<Tx | null>(null);
  const [formError, setFormError] = useState("");
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [profileName, setProfileName] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<Sub | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [form, setForm] = useState({ merchant: "", category: "Азық-түлік", amount: "", type: "expense", txDate: today(), cardId: "", monthlyAmount: "", nextPayment: today(), bankName: "", last4: "" });
  const load = useCallback(async () => { setLoading(true); try { const r = await fetch("/api/finance", { cache: "no-store" }); if ([502, 503, 504].includes(r.status) && wakeTries.current < 12) { wakeTries.current += 1; setWaking(true); setError(""); window.setTimeout(() => { void load(); }, 5000); return; } wakeTries.current = 0; setWaking(false); if (r.status === 401) { if (["127.0.0.1", "localhost"].includes(location.hostname)) { setDemo(true); setData(sample); setGuest(false); setError(""); } else { setData(null); setDemo(false); setGuest(true); setError(""); } return; } if (!r.ok) throw new Error("Деректерді жүктеу мүмкін болмады."); const next = await r.json() as Finance; setData(next); setProfileName(next.user.name); setDemo(false); setGuest(false); setError(""); } catch (e) { if (e instanceof TypeError && wakeTries.current < 12) { wakeTries.current += 1; setWaking(true); setError(""); window.setTimeout(() => { void load(); }, 5000); } else { setWaking(false); setError(e instanceof Error ? e.message : "Қате пайда болды"); } } finally { setLoading(false); } }, []);
  useEffect(() => { load(); }, [load]);
  const change = async (method: string, body?: Record<string, unknown>, url = "/api/finance") => { setBusy(true); setNotice(""); setFormError(""); try { if (demo && data) {
    if (method === "DELETE") { const query = new URL(url, location.origin).searchParams; const removeId = Number(query.get("id")); const removeKind = query.get("kind") || "transaction"; setData(removeKind === "goal" ? { ...data, goals: (data.goals || []).filter(x => x.id !== removeId) } : removeKind === "category" ? { ...data, categories: (data.categories || []).filter(x => x.id !== removeId) } : { ...data, transactions: data.transactions.filter(x => x.id !== removeId) }); }
    else if (method === "PATCH" && body?.kind === "transaction") setData({ ...data, transactions: data.transactions.map(x => x.id === body.id ? { ...x, merchant: String(body.merchant), category: String(body.category), amount: Number(body.amount), type: body.type as Tx["type"], txDate: String(body.txDate), cardId: body.cardId ? Number(body.cardId) : null } : x) });
    else if (method === "POST" && body?.kind === "cancellation") setData({ ...data, cancellations: [{ id: Date.now(), subscriptionId: Number(body.subscriptionId), status: "requested", createdAt: new Date().toISOString() }, ...(data.cancellations || [])] });
    else if (method === "POST" && body?.kind === "goal") setData({ ...data, goals: [{ id: Date.now(), name: String(body.name), targetAmount: Number(body.targetAmount), savedAmount: 0, deadline: body.deadline ? String(body.deadline) : null }, ...(data.goals || [])] });
    else if (method === "PATCH" && body?.kind === "goal") setData({ ...data, goals: (data.goals || []).map(x => x.id === body.id ? { ...x, savedAmount: Math.min(x.targetAmount, x.savedAmount + Number(body.deposit)) } : x) });
    else if (method === "POST" && body?.kind === "category") setData({ ...data, categories: [...(data.categories || []), { id: Date.now(), name: String(body.name), type: body.type as "income" | "expense" }] });
    else if (method === "PATCH" && body?.kind === "subscription") setData({ ...data, subscriptions: data.subscriptions.map(x => x.id === body.id ? { ...x, merchant: String(body.merchant), monthlyAmount: Number(body.monthlyAmount), nextPayment: String(body.nextPayment) } : x) });
    else if (method === "PATCH" && body?.kind === "card") setData({ ...data, cards: data.cards.map(x => x.id === body.id ? { ...x, status: body.status as "active" | "inactive" } : x) });
    else if (method === "PATCH" && body?.kind === "cancellation") { const target = (data.cancellations || []).find(x => x.id === body.id); setData({ ...data, cancellations: (data.cancellations || []).map(x => x.id === body.id ? { ...x, status: body.status as "completed" | "withdrawn" } : x), subscriptions: body.status === "completed" ? data.subscriptions.map(x => x.id === target?.subscriptionId ? { ...x, status: "cancelled" } : x) : data.subscriptions }); }
    else if (method === "PATCH") setData({ ...data, subscriptions: data.subscriptions.map(x => x.id === body?.id ? { ...x, status: body.status as Sub["status"] } : x) });
    else if (body?.kind === "transaction") setData({ ...data, transactions: [{ id: Date.now(), merchant: String(body.merchant), category: String(body.category), amount: Number(body.amount), type: body.type as Tx["type"], txDate: String(body.txDate), cardId: body.cardId ? Number(body.cardId) : null }, ...data.transactions] });
    else if (body?.kind === "subscription") setData({ ...data, subscriptions: [{ id: Date.now(), merchant: String(body.merchant), monthlyAmount: Number(body.monthlyAmount), nextPayment: String(body.nextPayment), status: "active" }, ...data.subscriptions] });
    else if (body?.kind === "card") setData({ ...data, cards: [{ id: Date.now(), bankName: String(body.bankName), last4: String(body.last4) }, ...data.cards] });
  } else { const r = await apiFetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); const result = await r.json() as { error?: string }; if (!r.ok) throw new Error(result.error || "Әрекет орындалмады"); await load(); } setModal(null); setEditingTransaction(null); setNotice("Өзгеріс сақталды"); } catch (e) { const message = e instanceof Error ? e.message : "Қате пайда болды"; if (modal) setFormError(message); else setNotice(message); } finally { setBusy(false); } };
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 4000); return () => window.clearTimeout(timer); }, [notice]);
  useEffect(() => { setNotice(""); }, [tab]);
  const rows = useMemo(() => data?.transactions || [], [data]);
  const customCategories = data?.categories || [];
  const incomeAll = useMemo(() => [...incomeCategories, ...customCategories.filter(x => x.type === "income").map(x => x.name)], [customCategories]);
  const expenseAll = useMemo(() => [...categories, ...customCategories.filter(x => x.type === "expense").map(x => x.name)], [customCategories]);
  // the most repeated expenses, one tap to fill the form
  const templates = useMemo(() => {
    const seen = new Map<string, { merchant: string; category: string; amount: number; count: number }>();
    for (const x of rows) if (x.type === "expense") { const key = `${x.merchant.toLowerCase()}|${x.category}`; const known = seen.get(key); if (known) known.count++; else seen.set(key, { merchant: x.merchant, category: x.category, amount: x.amount, count: 1 }); }
    return [...seen.values()].filter(x => x.count >= 2).sort((a, b) => b.count - a.count).slice(0, 5);
  }, [rows]);
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [moreLoading, setMoreLoading] = useState(false);
  const months = Number(period);
  // One dataset per period: signed-in users get it from SQL (/api/analytics), the demo account computes it locally.
  const [fetched, setFetched] = useState<{ source: Finance; months: number; value: Analytics } | null>(null);
  const [statsError, setStatsError] = useState(false);
  useEffect(() => {
    if (!data || demo) return;
    let live = true;
    fetch(`/api/analytics?months=${months}`, { cache: "no-store" })
      .then(r => r.ok ? r.json() as Promise<Analytics> : Promise.reject(new Error("analytics")))
      .then(value => { if (live) { setFetched({ source: data, months, value }); setStatsError(false); } })
      .catch(() => { if (live) setStatsError(true); });
    return () => { live = false; };
  }, [data, demo, months]);
  const localStats = useMemo(() => demo ? analyticsFromRows(rows, months) : null, [demo, rows, months]);
  const stats: Analytics | null = demo ? localStats : fetched && fetched.source === data && fetched.months === months ? fetched.value : null;
  const bounds = periodBounds(months);
  const visible = useMemo(() => rows.filter(x => x.txDate >= bounds.from && x.txDate <= bounds.to), [rows, bounds.from, bounds.to]);
  const income = stats?.income ?? 0;
  const expense = stats?.expense ?? 0;
  const byCategory = useMemo<[string, number][]>(() => (stats?.categories || []).map(item => [item.category, item.total]), [stats]);
  // Lesson 12: likely subscriptions come from the user's own expenses; "ignore" is remembered in this browser only.
  const ignoreKey = `bereke-ignored-subs:${data?.user.email ?? ""}`;
  const [localIgnored, setLocalIgnored] = useState<string[]>([]);
  useEffect(() => { try { setLocalIgnored(JSON.parse(localStorage.getItem(ignoreKey) || "[]") as string[]); } catch { setLocalIgnored([]); } }, [ignoreKey]);
  const ignored = demo ? localIgnored : data?.ignoredSubscriptions || [];
  const candidates = useMemo(() => data ? detectSubscriptions(data.transactions, data.subscriptions, ignored, today()) : [], [data, ignored]);
  const subWarnings = useMemo(() => new Map((data?.subscriptions || []).map(x => [x.id, checkConfirmed(x, data?.transactions || [], today())])), [data]);
  const saveLocalIgnored = (next: string[]) => { setLocalIgnored(next); try { localStorage.setItem(ignoreKey, JSON.stringify(next)); } catch { /* private mode: remembered for this visit only */ } };
  const ignoreCandidate = (item: Candidate) => { if (demo) saveLocalIgnored([...localIgnored, item.key]); else void change("POST", { kind: "ignore_subscription", key: item.key }); };
  const restoreIgnored = () => { if (demo) saveLocalIgnored([]); else void Promise.all(ignored.map(key => change("POST", { kind: "unignore_subscription", key }))); };
  const confirmCandidate = (item: Candidate) => { void change("POST", { kind: "subscription", merchant: item.merchant, monthlyAmount: item.amount, nextPayment: item.nextPayment }); };
  const openRequestFor = (subscriptionId: number) => (data?.cancellations || []).find(x => x.subscriptionId === subscriptionId && x.status === "requested");
  const doneRequestFor = (subscriptionId: number) => (data?.cancellations || []).find(x => x.subscriptionId === subscriptionId && x.status === "completed");
  const activeSubs = (data?.subscriptions || []).filter(x => x.status === "active");
  const monthlySubs = activeSubs.reduce((s, x) => s + x.monthlyAmount, 0);
  const dateFiltered = dateFrom || dateTo; // an own date range overrides the period and searches all loaded rows
  const filtered = (dateFiltered ? rows : visible).filter(x => (!dateFrom || x.txDate >= dateFrom) && (!dateTo || x.txDate <= dateTo) && (categoryFilter === "all" || x.category === categoryFilter) && `${x.merchant} ${x.category}`.toLowerCase().includes(query.toLowerCase()));
  // Lesson 13: rule-based tips. Signed-in users get them (and their stored history) from /api/insights, the sample account computes them locally.
  const [tips, setTips] = useState<{ source: Finance; months: number; items: Insight[] } | null>(null);
  useEffect(() => {
    if (!data || demo) return;
    let live = true;
    fetch(`/api/insights?months=${months}`, { cache: "no-store" })
      .then(r => r.ok ? r.json() as Promise<{ items: Insight[] }> : Promise.reject(new Error("insights")))
      .then(value => { if (live) setTips({ source: data, months, items: value.items }); })
      .catch(() => { if (live) setTips(null); });
    return () => { live = false; };
  }, [data, demo, months]);
  const tipsReady = demo ? Boolean(stats) : Boolean(tips && tips.source === data && tips.months === months);
  const insights: Insight[] = demo ? (stats ? buildInsights(stats, monthlySubs) : []) : tipsReady && tips ? tips.items : [];
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); if (modal === "transaction") change(editingTransaction ? "PATCH" : "POST", { kind: "transaction", id: editingTransaction?.id, merchant: form.merchant, category: form.category, amount: Number(form.amount), type: form.type, txDate: form.txDate, cardId: form.cardId || null }); if (modal === "subscription") change(editingSub ? "PATCH" : "POST", { kind: "subscription", id: editingSub?.id, merchant: form.merchant, monthlyAmount: Number(form.monthlyAmount), nextPayment: form.nextPayment }); if (modal === "card") change("POST", { kind: "card", bankName: form.bankName, last4: form.last4 }); };
  const guestView = guest && !data && !demo;
  const startSample = () => { setDemo(true); setData(sample); setGuest(false); setError(""); };
  const openNewTransaction = () => { setEditingTransaction(null); setFormError(""); setForm(previous => ({ ...previous, merchant: "", category: "Азық-түлік", amount: "", type: "expense", txDate: today(), cardId: "" })); setModal("transaction"); };
  const importRows = async (importing: ImportRow[]) => {
    const payload = importing.map(({ txDate, merchant, amount, type, category }) => ({ txDate, merchant, amount, type, category }));
    const summary = (imported: number, duplicates: number, invalid: number) => `Қосылды: ${imported}. Қайталанған: ${duplicates}. Қате: ${invalid}.`;
    setBusy(true);
    try {
      if (demo && data) { // the sample account keeps everything in the page, with the same repeat rule as the server
        const seen = new Set(data.transactions.map(x => `${x.txDate}|${x.merchant.toLowerCase()}|${x.amount}|${x.type}`));
        const fresh: Tx[] = []; let duplicates = 0;
        payload.forEach((row, index) => { const key = `${row.txDate}|${row.merchant.toLowerCase()}|${row.amount}|${row.type}`; if (seen.has(key)) { duplicates++; return; } seen.add(key); fresh.push({ id: Date.now() + index, merchant: row.merchant, category: row.category, amount: row.amount, type: row.type, txDate: row.txDate, cardId: null }); });
        setData({ ...data, transactions: [...fresh, ...data.transactions].sort((a, b) => (a.txDate < b.txDate ? 1 : -1)) });
        return summary(fresh.length, duplicates, 0);
      }
      const response = await apiFetch("/api/finance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "import_transactions", rows: payload }) });
      const result = await response.json() as { error?: string; imported?: number; duplicates?: number; invalid?: number };
      if (!response.ok) return result.error || "Импорт орындалмады";
      await load();
      return summary(result.imported ?? 0, result.duplicates ?? 0, result.invalid ?? 0);
    } catch { return "Импорт орындалмады. Қайталап көріңіз."; }
    finally { setBusy(false); }
  };
  const downloadExport = async () => {
    try {
      const response = await fetch("/api/export", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url; link.download = `tengerim-operations-${today()}.csv`; link.click();
      URL.revokeObjectURL(url);
      setNotice("Файл жүктелді");
    } catch { setNotice("Файлды жүктеу мүмкін болмады"); }
  };
  const deleteAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileBusy(true);
    try {
      const response = await apiFetch("/api/profile", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: deletePassword }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Аккаунтты жою мүмкін болмады");
      setDeleting(false); setDeletePassword(""); setTab("overview"); setNotice("Аккаунт жойылды");
      await load();
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Аккаунтты жою мүмкін болмады"); }
    finally { setProfileBusy(false); }
  };
  const addCategory = async () => {
    const name = (newCategory || "").trim().replace(/\s+/g, " ");
    if (name.length < 2) { setFormError("Санат атауы кемінде 2 таңба болуы керек"); return; }
    const type = form.type === "income" ? "income" : "expense";
    setFormError("");
    try {
      if (demo && data) {
        if ([...incomeCategories, ...categories, ...customCategories.map(x => x.name)].some(x => x.toLowerCase() === name.toLowerCase())) { setFormError("Мұндай санат бұрыннан бар"); return; }
        setData({ ...data, categories: [...customCategories, { id: Date.now(), name, type }] });
      } else {
        const response = await apiFetch("/api/finance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "category", name, type }) });
        const result = await response.json() as { error?: string };
        if (!response.ok) { setFormError(result.error || "Санатты сақтау мүмкін болмады"); return; }
        await load();
      }
      setForm(previous => ({ ...previous, category: name })); setNewCategory(null);
    } catch { setFormError("Санатты сақтау мүмкін болмады"); }
  };
  const removeCategory = async (id: number) => {
    if (!window.confirm("Жеке санатты жою керек пе? Бұрынғы операциялар сақталады.")) return;
    await change("DELETE", undefined, `/api/finance?kind=category&id=${id}`);
  };
  const createGoal = async (name: string, targetAmount: number, deadline: string) => { await change("POST", { kind: "goal", name, targetAmount, deadline: deadline || null }); };
  const depositGoal = async (goal: Goal, deposit: number) => { await change("PATCH", { kind: "goal", id: goal.id, deposit }); };
  const deleteGoal = async (goal: Goal) => { await change("DELETE", undefined, `/api/finance?kind=goal&id=${goal.id}`); };
  const loadMoreTransactions = async () => {
    if (!data) return;
    setMoreLoading(true);
    try {
      const response = await fetch(`/api/finance?transactionsOffset=${data.transactions.length}`, { cache: "no-store" });
      if (!response.ok) throw new Error();
      const result = await response.json() as { transactions: Tx[]; transactionTotal: number };
      const known = new Set(data.transactions.map(x => x.id));
      setData({ ...data, transactions: [...data.transactions, ...result.transactions.filter(x => !known.has(x.id))], transactionTotal: result.transactionTotal });
    } catch { setNotice("Қосымша операцияларды жүктеу мүмкін болмады"); }
    finally { setMoreLoading(false); }
  };
  const setReminders = async (enabled: boolean) => {
    setProfileBusy(true);
    try {
      const response = await apiFetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentReminders: enabled }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Баптауды сақтау мүмкін болмады");
      await load(); setNotice(enabled ? "Еске салу хаттары қосылды" : "Еске салу хаттары өшірілді");
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Баптауды сақтау мүмкін болмады"); }
    finally { setProfileBusy(false); }
  };
  const openEditTransaction = (item: Tx) => { setEditingTransaction(item); setFormError(""); setForm(previous => ({ ...previous, merchant: item.merchant, category: item.category, amount: String(item.amount), type: item.type, txDate: item.txDate, cardId: item.cardId ? String(item.cardId) : "" })); setModal("transaction"); };
  const signOut = async () => {
    if (data?.user.provider === "platform") { location.href = "/signout-with-chatgpt?return_to=/"; return; }
    try { const response = await apiFetch("/api/auth", { method: "DELETE" }); if (!response.ok) throw new Error("Шығу мүмкін болмады"); setTab("overview"); await load(); }
    catch (cause) { setNotice(cause instanceof Error ? cause.message : "Қате пайда болды"); }
  };
  const saveBudget = async (category: string, monthlyLimit: number) => {
    if (demo && data) {
      const existing = data.budgets.find(item => item.category === category);
      const next = { id: existing?.id || Date.now(), category, monthlyLimit, spent: 0 };
      setData({ ...data, budgets: existing ? data.budgets.map(item => item.id === existing.id ? next : item) : [...data.budgets, next] });
    } else {
      const response = await apiFetch("/api/budgets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category, monthlyLimit }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Сақтау мүмкін болмады");
      await load();
    }
    setNotice("Бюджет сақталды");
  };
  const deleteBudget = async (id: number) => {
    if (demo && data) setData({ ...data, budgets: data.budgets.filter(item => item.id !== id) });
    else {
      const response = await apiFetch(`/api/budgets?id=${id}`, { method: "DELETE" });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Бюджетті жою мүмкін болмады");
      await load();
    }
    setNotice("Бюджет жойылды");
  };
  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setProfileBusy(true); setNotice("");
    try {
      const response = await apiFetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: profileName }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Профиль сақталмады");
      await load(); setNotice("Профиль сақталды");
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Қате пайда болды"); }
    finally { setProfileBusy(false); }
  };
  const resendVerification = async () => {
    setProfileBusy(true); setNotice("");
    try {
      const response = await apiFetch("/api/email-verification", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Хатты жіберу мүмкін болмады");
      setNotice("Растау сілтемесі email арқылы жіберілді");
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Қате пайда болды"); }
    finally { setProfileBusy(false); }
  };
  useEffect(() => {
    type WebContext = { registerTool: (tool: { name: string; title: string; description: string; inputSchema: object; annotations: object; execute: (input: unknown) => Promise<object> }, options: { signal: AbortSignal }) => void | Promise<void> };
    const context = (document as Document & { modelContext?: WebContext }).modelContext;
    if (!context?.registerTool || !data || demo) return;
    const lifecycle = new AbortController();
    const register = (tool: Parameters<WebContext["registerTool"]>[0]) => { try { void Promise.resolve(context.registerTool(tool, { signal: lifecycle.signal })).catch(() => {}); } catch {} };
    register({ name: "get_finance_summary", title: "Қаржы жиынтығын оқу", description: "Ағымдағы кезеңнің кіріс, шығыс және жазылым жиынтығын қайтарады.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true }, execute: async () => ({ income, expense, balance: income - expense, monthlySubscriptions: monthlySubs, periodMonths: Number(period) }) });
    register({ name: "create_transaction", title: "Операция қосу", description: "Қолданушының қаржы жазбасына жаңа кіріс не шығыс операциясын қосады.", inputSchema: { type: "object", properties: { merchant: { type: "string" }, category: { type: "string" }, amount: { type: "integer", minimum: 1 }, type: { type: "string", enum: ["income", "expense"] }, txDate: { type: "string", format: "date" } }, required: ["merchant", "category", "amount", "type", "txDate"], additionalProperties: false }, annotations: { readOnlyHint: false }, execute: async (input) => { const x = input as Record<string, unknown>; if (typeof x?.merchant !== "string" || !x.merchant.trim() || typeof x.category !== "string" || !x.category.trim() || !Number.isSafeInteger(x.amount) || Number(x.amount) < 1 || !["income", "expense"].includes(String(x.type)) || typeof x.txDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x.txDate)) throw new Error("Операция деректері қате"); const r = await apiFetch("/api/finance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "transaction", ...x }) }); const result = await r.json() as { error?: string; item?: { id: number } }; if (!r.ok || !result.item) throw new Error(result.error || "Сақтау мүмкін болмады"); await load(); return { id: result.item.id, saved: true }; } });
    return () => lifecycle.abort();
  }, [data, demo, income, expense, monthlySubs, period, load]);
  const menu = [{ id: "overview", label: "Шолу", icon: LayoutDashboard }, { id: "transactions", label: "Операциялар", icon: ReceiptText }, { id: "budgets", label: "Бюджеттер", icon: Target }, { id: "goals", label: "Мақсаттар", icon: PiggyBank }, { id: "subscriptions", label: "Жазылымдар", icon: RefreshCw }, { id: "cards", label: "Карталар", icon: CreditCard }, { id: "profile", label: "Профиль", icon: UserRound }];
  return <div className="app-shell"><aside className="sidebar"><Link className="brand" href="/about"><BrandLogo /></Link><p className="sidebar-label">ЖЕКЕ КАБИНЕТ</p><nav aria-label="Негізгі бөлімдер" className="side-nav">{menu.map(item => <button key={item.id} className={tab === item.id ? "nav-item active" : "nav-item"} onClick={() => setTab(item.id)}><item.icon size={19} strokeWidth={1.8}/>{item.label}</button>)}</nav><div className="side-bottom"><Link className="about-side-link" href="/about">Жоба туралы</Link><div className="privacy-note"><ShieldCheck size={21}/><strong>Деректеріңіз қорғалған</strong><span>Тек картаның соңғы 4 саны сақталады.</span></div><div className="side-user"><span className="avatar">{(data?.user.name || "Б").slice(0, 1).toUpperCase()}</span><span><strong>{data?.user.name || "Қолданушы"}</strong><small>{data?.user.email || "Жеке кабинет"}</small></span></div></div></aside>
  <div className="main-area"><header className="topbar"><div className="mobile-brand"><BrandLogo compact /></div><span className="topbar-title">Жеке қаржы кеңістігі</span><div className="topbar-actions"><PreferencesControls/><span className="secure-label"><ShieldCheck size={16}/> Қауіпсіз кабинет</span>{demo || !data ? <div className="auth-actions"><button className="auth-text-button" onClick={() => setAuthMode("login")}>Кіру</button><button className="primary-button auth-header-button" onClick={() => setAuthMode("register")}>Тіркелу</button></div> : null}</div></header><main className="content">
  {guestView ? <Welcome onRegister={() => setAuthMode("register")} onLogin={() => setAuthMode("login")} onSample={startSample}/> : <>
  {waking && !data && <WakeSplash/>}{demo && <div className="demo-banner">Алдын ала қарау: үлгі деректер. Өзгерістер бұл бетте ғана сақталады. <button onClick={() => setAuthMode("register")}>Тіркеліп, жеке кабинет ашу</button></div>}{error && <div className="error-banner" role="alert">{error} {error.includes("кіру") ? <button onClick={() => setAuthMode("login")}>Кіру</button> : <button onClick={() => { wakeTries.current = 0; void load(); }}>Қайталау</button>}</div>}{notice && <div className="notice toast" role="status" aria-live="polite">{notice}<button onClick={() => setNotice("")} aria-label="Жабу">×</button></div>}
  <div className="page-heading"><div><p className="eyebrow">{({ profile: "ЖЕКЕ КАБИНЕТ", budgets: "АЙЛЫҚ БЮДЖЕТ", goals: "ЖИНАҚ МАҚСАТТАРЫ", transactions: "ҚАРЖЫ ОПЕРАЦИЯЛАРЫ", subscriptions: "ТҰРАҚТЫ ТӨЛЕМДЕР", cards: "КАРТА БЕЛГІЛЕРІ" } as Record<string, string>)[tab] || "ҚАРЖЫ ШОЛУЫ"}</p><h1>{tab === "overview" ? "Қайырлы күн!" : tab === "transactions" ? "Операциялар" : tab === "budgets" ? "Бюджеттер" : tab === "goals" ? "Мақсаттар" : tab === "subscriptions" ? "Жазылымдар" : tab === "cards" ? "Карталар" : "Менің профилім"}</h1><p className="heading-sub">{tab === "overview" ? "Ақшаңыздың қозғалысын бір жерден бақылаңыз." : tab === "transactions" ? "Кіріс пен шығысты тіркеп, керегін тез табыңыз." : tab === "budgets" ? "Әр санатқа айлық лимит қойып, шығынды бақылаңыз." : tab === "goals" ? "Жинақ мақсатын қойып, алға жылжуды көріңіз." : tab === "subscriptions" ? "Ай сайынғы төлемдерді қадағалаңыз." : tab === "cards" ? "Карталарыңызды қауіпсіз түрде белгілеңіз." : "Тіркелгі деректеріңізді қараңыз және өзгертіңіз."}</p></div>{tab !== "profile" && tab !== "budgets" && tab !== "goals" && <div className="heading-actions">{["overview", "transactions"].includes(tab) && <Select value={period} onValueChange={setPeriod}><SelectTrigger className="period-select" aria-label="Талдау кезеңі"><SelectValue/></SelectTrigger><SelectContent>{[["1","1 ай"],["3","3 ай"],["6","6 ай"],["12","12 ай"]].map(([v,t]) => <SelectItem key={v} value={v}>{t}</SelectItem>)}</SelectContent></Select>}{tab !== "cards" && <button className="primary-button" onClick={() => tab === "subscriptions" ? (setEditingSub(null), setModal("subscription")) : openNewTransaction()}><Plus size={18}/>{tab === "subscriptions" ? "Жазылым қосу" : "Операция қосу"}</button>}</div>}</div>
  {(loading || waking) && !data ? <div className="ov-skeleton" role="status" aria-label="Деректер жүктелуде…"><span className="sk sk-hero"/><span className="sk sk-stat"/><span className="sk sk-stat"/><span className="sk sk-wide"/></div> : !data ? null : <Tabs value={tab} onValueChange={setTab} className="main-tabs"><TabsList className="mobile-nav" aria-label="Бөлімдер">{menu.map(item => <TabsTrigger key={item.id} value={item.id}>{item.label}</TabsTrigger>)}</TabsList>
  <TabsContent value="overview"><Overview stats={stats} statsError={statsError} visible={visible} period={period} activeSubs={activeSubs} monthlySubs={monthlySubs} insights={insights} insightsReady={tipsReady} canSeed={rows.length === 0 && !demo} busy={busy} onSeed={() => change("POST", { kind: "seed" })} onShowTransactions={() => setTab("transactions")} onShowSubscriptions={() => setTab("subscriptions")}/></TabsContent>
  <TabsContent value="transactions"><div className="panel full-panel"><div className="list-toolbar"><input className="search-input" aria-label="Операцияларды іздеу" placeholder="Атауы немесе санат бойынша іздеу" value={query} onChange={e => setQuery(e.target.value)}/><Select value={categoryFilter} onValueChange={setCategoryFilter}><SelectTrigger className="filter-select" aria-label="Санат сүзгісі"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Барлық санат</SelectItem>{Array.from(new Set(rows.map(x => x.category))).map(x => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select><button className="text-button import-open" onClick={() => setImportOpen(true)}>CSV импорт</button><label className="date-filter">Күннен<input type="date" value={dateFrom} max={dateTo || undefined} onChange={e => setDateFrom(e.target.value)}/></label><label className="date-filter">Күнге<input type="date" value={dateTo} min={dateFrom || undefined} onChange={e => setDateTo(e.target.value)}/></label>{(dateFrom || dateTo) && <button className="text-button" onClick={() => { setDateFrom(""); setDateTo(""); }}>Күнді тазалау</button>}</div><div className="table-wrap"><table><thead><tr><th>Операция</th><th>Санат</th><th>Күні</th><th className="right">Сома</th><th className="right">Әрекет</th></tr></thead><tbody>{filtered.map(x => <tr key={x.id}><td><CategoryBadge name={x.category}/><strong>{x.merchant}</strong></td><td>{x.category}</td><td>{shortDate(x.txDate)}</td><td className={x.type === "income" ? "right positive" : "right"}>{x.type === "income" ? "+" : "−"}{money(x.amount)}</td><td className="right"><button className="row-action" aria-label={`${x.merchant} операциясын өзгерту`} title="Өзгерту" onClick={() => openEditTransaction(x)}><Pencil size={16}/></button><button className="row-action" aria-label={`${x.merchant} операциясын жою`} title="Жою" onClick={() => { if (window.confirm("Операцияны жою керек пе?")) change("DELETE", undefined, `/api/finance?id=${x.id}`); }}><Trash2 size={16}/></button></td></tr>)}</tbody></table>{filtered.length === 0 && <p className="empty-small">Операция табылмады.</p>}</div>{!demo && (data.transactionTotal ?? 0) > data.transactions.length && <div className="load-more"><button className="text-button" disabled={moreLoading} onClick={() => void loadMoreTransactions()}>{moreLoading ? "Жүктелуде…" : `Тағы жүктеу (${(data.transactionTotal ?? 0) - data.transactions.length})`}</button></div>}</div></TabsContent>
  <TabsContent value="budgets"><BudgetPanel budgets={data.budgets || []} transactions={rows} categories={expenseAll} demo={demo} onSave={saveBudget} onDelete={deleteBudget}/></TabsContent>
  <TabsContent value="goals"><GoalsView goals={data.goals || []} busy={busy} onCreate={createGoal} onDeposit={depositGoal} onDelete={deleteGoal}/></TabsContent>
  <TabsContent value="subscriptions"><div className="subscriptions-head"><div><span>Ай сайынғы төлем</span><strong>{money(monthlySubs)}</strong></div><p>Тоқтату сұрауы тек қолданба ішінде тіркеледі: провайдердегі жазылымды өзіңіз тоқтатасыз, қолданба төлемді тоқтатпайды.</p></div><SubscriptionSuggestions candidates={candidates} busy={busy} onConfirm={confirmCandidate} onIgnore={ignoreCandidate} ignoredCount={ignored.length} onRestore={restoreIgnored} onSeed={demo ? undefined : () => { void change("POST", { kind: "seed_recurring" }); }}/><div className="subscription-grid">{data.subscriptions.map(x => <div className="panel subscription-card" key={x.id}><div className="service-dot large">{x.merchant.slice(0,1)}</div><div><strong>{x.merchant}</strong><span className={x.status === "active" ? "status active-status" : "status"}>{x.status === "active" ? "Белсенді" : "Тоқтатылды"}</span></div><p className="sub-price">{money(x.monthlyAmount)}<small> / ай</small></p><p>Келесі төлем: {shortDate(x.nextPayment)}</p>{subWarnings.get(x.id)?.kind === "changed" && <p className="sub-warning"><AlertTriangle size={14}/>Соңғы төлем {money(subWarnings.get(x.id)?.amount ?? 0)} — сома өзгерген</p>}{subWarnings.get(x.id)?.kind === "missed" && <p className="sub-warning"><AlertTriangle size={14}/>Соңғы төлем {shortDate(subWarnings.get(x.id)?.lastDate ?? "")} — ай өткізіліп кеткен</p>}<div className="subscription-footer"><button className="text-button" disabled={busy} onClick={() => { setEditingSub(x); setForm(previous => ({ ...previous, merchant: x.merchant, monthlyAmount: String(x.monthlyAmount), nextPayment: x.nextPayment })); setFormError(""); setModal("subscription"); }}>Өзгерту</button>{x.status === "active" ? (openRequestFor(x.id) ? null : <button className="text-button" disabled={busy} onClick={() => change("POST", { kind: "cancellation", subscriptionId: x.id })}>Тоқтату сұрауын жасау</button>) : <button className="text-button" disabled={busy} onClick={() => change("PATCH", { id: x.id, status: "active" })}>Қайта белсендіру</button>}</div>{openRequestFor(x.id) && <div className="cancel-note" role="status"><p><strong>Сұрау тіркелді</strong> · {shortDate((openRequestFor(x.id)?.createdAt || "").slice(0, 10))}</p><p>Қолданба төлемді тоқтатпайды. Жазылымды провайдер қызметінде өзіңіз тоқтатыңыз, содан кейін осында растаңыз.</p><div className="cancel-actions"><button className="text-button" disabled={busy} onClick={() => change("PATCH", { kind: "cancellation", id: openRequestFor(x.id)?.id, status: "completed" })}>Провайдерде тоқтаттым</button><button className="text-button muted-button" disabled={busy} onClick={() => change("PATCH", { kind: "cancellation", id: openRequestFor(x.id)?.id, status: "withdrawn" })}>Сұрауды қайтару</button></div></div>}{x.status !== "active" && doneRequestFor(x.id) && <p className="cancel-done">Провайдерде тоқтатқаныңызды өзіңіз растадыңыз ({shortDate((doneRequestFor(x.id)?.updatedAt || doneRequestFor(x.id)?.createdAt || "").slice(0, 10))}). Қолданба мұны банктен тексермейді.</p>}</div>)}{data.subscriptions.length === 0 && <div className="panel empty-panel">Жазылым әзірге жоқ. Ай сайынғы төлемді қосып бастаңыз.</div>}</div></TabsContent>
  <TabsContent value="cards"><CardsView cards={data.cards} transactions={rows} busy={busy} onAdd={() => setModal("card")} onToggle={card => { void change("PATCH", { kind: "card", id: card.id, status: card.status === "inactive" ? "active" : "inactive" }); }}/></TabsContent>
  <TabsContent value="profile"><div className="panel profile-panel">{demo ? <div className="profile-guest"><span className="profile-avatar"><UserRound size={30}/></span><h2>Жеке профиліңізді ашыңыз</h2><p>Тіркелген соң қаржы деректеріңіз жеке кабинетіңізде сақталады.</p><div className="profile-guest-actions"><button className="primary-button" onClick={() => setAuthMode("register")}>Тіркелу</button><button className="auth-text-button" onClick={() => setAuthMode("login")}>Кіру</button></div></div> : <><div className="profile-heading"><span className="profile-avatar">{data.user.name.slice(0, 1).toUpperCase()}</span><div><h2>{data.user.name}</h2><p>{data.user.email}</p></div></div><form className="profile-form" onSubmit={saveProfile}><label>Аты-жөніңіз<input required minLength={2} maxLength={80} disabled={data.user.provider !== "local" || profileBusy} value={profileName} onChange={event => setProfileName(event.target.value)}/></label><label className="locked-field">Email<span className="locked-wrap"><input value={data.user.email} readOnly disabled aria-readonly="true"/><Lock size={15} aria-hidden="true"/></span></label>{data.user.provider === "local" && <div className="email-verification"><strong>{data.user.emailVerified ? "Email расталды" : "Email расталмаған"}</strong>{!data.user.emailVerified && <button type="button" className="auth-link-button" disabled={profileBusy} onClick={resendVerification}>Растау хатын қайта жіберу</button>}</div>}{data.user.phone && <label className="locked-field">Телефон нөмірі<span className="locked-wrap"><input value={formatKzPhone(data.user.phone)} readOnly disabled aria-readonly="true"/><Lock size={15} aria-hidden="true"/></span></label>}{data.user.provider === "local" ? <button className="primary-button" disabled={profileBusy || profileName.trim() === data.user.name} type="submit">{profileBusy ? "Сақталуда…" : "Өзгерісті сақтау"}</button> : <p className="form-help">Бұл профильдің деректері сыртқы тіркелгі арқылы басқарылады.</p>}</form><div className="profile-data"><h3>Хабарламалар</h3><label className="check-row"><input type="checkbox" checked={Boolean(data.user.paymentReminders)} disabled={profileBusy || !data.user.emailVerified} onChange={e => void setReminders(e.target.checked)}/><span>Жазылым төлемінің алдында email-ге еске салу</span></label><p className="form-help">{data.user.emailVerified ? "Төлемге бір күн қалғанда бір хат келеді. Қолданба төлемді тоқтатпайды." : "Бұл баптау үшін алдымен email-ді растаңыз."}</p></div>
  <div className="profile-data"><h3>Жеке санаттар</h3>{customCategories.length ? <ul className="custom-cats">{customCategories.map(x => <li key={x.id}><CategoryBadge name={x.name} size={16}/><span>{x.name}</span><small>{x.type === "income" ? "кіріс" : "шығыс"}</small><button type="button" className="row-action" aria-label={`${x.name} санатын жою`} title="Жою" onClick={() => void removeCategory(x.id)}><Trash2 size={15}/></button></li>)}</ul> : <p className="form-help">Операция қосқанда «Жаңа санат» батырмасымен өз санатыңызды қосуға болады.</p>}</div>
  <div className="profile-data"><h3>Деректер</h3><p className="form-help">Барлық операцияларыңызды CSV-файл ретінде жүктеп алуға болады.</p><button className="text-button" onClick={downloadExport}>Операцияларды жүктеу (CSV)</button></div>
  <div className="profile-danger"><h3>Аккаунтты жою</h3><p className="form-help">Аккаунт пен оның барлық деректері (операциялар, карталар, бюджеттер, жазылымдар) біржола жойылады. Қайтару мүмкін емес.</p>{deleting ? <form className="delete-form" onSubmit={deleteAccount}><label>Растау үшін құпиясөзді енгізіңіз<input type="password" autoComplete="current-password" required value={deletePassword} onChange={e => setDeletePassword(e.target.value)}/></label><div className="delete-actions"><button type="submit" className="danger-button" disabled={profileBusy || !deletePassword}>{profileBusy ? "Жойылуда…" : "Аккаунтты біржола жою"}</button><button type="button" className="text-button" onClick={() => { setDeleting(false); setDeletePassword(""); }}>Бас тарту</button></div></form> : <button className="danger-button" onClick={() => setDeleting(true)}>Аккаунтты жою</button>}</div>
  <button className="profile-signout" onClick={signOut}><LogOut size={17}/> Шығу</button></>}</div></TabsContent></Tabs>}
  </>}
  </main></div>
  {data && !guestView && <nav className="bottom-nav" aria-label="Негізгі бөлімдер">
    <button className={tab === "overview" ? "on" : ""} onClick={() => setTab("overview")}><LayoutDashboard size={21}/><span>Шолу</span></button>
    <button className={tab === "transactions" ? "on" : ""} onClick={() => setTab("transactions")}><ReceiptText size={21}/><span>Операциялар</span></button>
    <button className="bn-plus" onClick={openNewTransaction} aria-label="Операция қосу"><Plus size={26}/></button>
    <button className={tab === "budgets" ? "on" : ""} onClick={() => setTab("budgets")}><Target size={21}/><span>Бюджеттер</span></button>
    <button className={["goals", "subscriptions", "cards", "profile"].includes(tab) ? "on" : ""} onClick={() => setMoreOpen(true)}><Ellipsis size={21}/><span>Тағы</span></button>
  </nav>}
  <ImportDialog open={importOpen} busy={busy} onClose={() => setImportOpen(false)} onImport={importRows}/>
  <Dialog open={moreOpen} onOpenChange={setMoreOpen}><DialogContent className="more-dialog"><DialogHeader><DialogTitle>Тағы</DialogTitle></DialogHeader><div className="more-list">
    {[["goals", "Мақсаттар", PiggyBank], ["subscriptions", "Жазылымдар", RefreshCw], ["cards", "Карталар", CreditCard], ["profile", "Профиль", UserRound]].map(([id, label, Icon]) => { const I = Icon as typeof RefreshCw; return <button key={id as string} className={tab === id ? "on" : ""} onClick={() => { setTab(id as string); setMoreOpen(false); }}><I size={20}/>{label as string}</button>; })}
    <Link href="/about" onClick={() => setMoreOpen(false)}><Info size={20}/>Жоба туралы</Link>
  </div></DialogContent></Dialog>
  <Dialog open={modal !== null} onOpenChange={open => { if (!open) { setModal(null); setEditingTransaction(null); setEditingSub(null); setFormError(""); } }}><DialogContent className="form-dialog"><DialogHeader><DialogTitle>{modal === "transaction" ? (editingTransaction ? "Операцияны өзгерту" : "Операция қосу") : modal === "subscription" ? (editingSub ? "Жазылымды өзгерту" : "Жазылым қосу") : "Карта белгісін қосу"}</DialogTitle></DialogHeader><form onSubmit={submit} className="entry-form">
  {modal === "transaction" && <>{!editingTransaction && templates.length > 0 && <div className="tpl-chips" role="group" aria-label="Жиі операциялар"><span>Жиі:</span>{templates.map(x => <button type="button" key={`${x.merchant}|${x.category}`} onClick={() => setForm({ ...form, type: "expense", merchant: x.merchant, category: x.category, amount: String(x.amount) })}>{x.merchant} · {money(x.amount)}</button>)}</div>}<div className="type-switch" data-type={form.type}><button type="button" className={form.type === "expense" ? "chosen" : ""} onClick={() => setForm({ ...form, type: "expense", category: "Азық-түлік" })}>Шығыс</button><button type="button" className={form.type === "income" ? "chosen" : ""} onClick={() => setForm({ ...form, type: "income", category: "Жалақы" })}>Кіріс</button></div>
  <label className="amount-field"><span className="sr-only">Сома, ₸</span><span className="amount-box"><input required type="number" inputMode="numeric" min="1" max="1000000000" step="1" placeholder="0" autoFocus value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })}/><b>₸</b></span></label>
  <div className="cat-chips" role="group" aria-label="Санат">{Array.from(new Set([form.category, ...(form.type === "income" ? incomeAll : expenseAll)])).map(x => <button type="button" key={x} className="cat-chip" aria-pressed={form.category === x} onClick={() => setForm({ ...form, category: x })}><CategoryBadge name={x}/><span>{x}</span></button>)}{newCategory === null ? <button type="button" className="cat-chip cat-chip-add" onClick={() => setNewCategory("")}><Plus size={16}/><span>Жаңа санат</span></button> : <span className="cat-new"><input autoFocus maxLength={30} aria-label="Жаңа санат атауы" placeholder="Атауы" value={newCategory} onChange={e => setNewCategory(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void addCategory(); } }}/><button type="button" className="text-button" onClick={() => void addCategory()}>Қосу</button><button type="button" className="text-button muted-button" onClick={() => setNewCategory(null)}>×</button></span>}</div>
  <div className="date-chips" role="group" aria-label="Күні"><button type="button" aria-pressed={form.txDate === today()} onClick={() => setForm({ ...form, txDate: today() })}>Бүгін</button><button type="button" aria-pressed={form.txDate === daysAgo(1)} onClick={() => setForm({ ...form, txDate: daysAgo(1) })}>Кеше</button><label className="date-pick"><span className="sr-only">Күні</span><input required type="date" value={form.txDate} onChange={e => setForm({ ...form, txDate: e.target.value })}/></label></div>
  <label>Атауы<input required maxLength={80} placeholder="Мысалы, азық-түлік" value={form.merchant} onChange={e => setForm({ ...form, merchant: e.target.value })}/></label>{data?.cards.length ? <label>Карта<select value={form.cardId} onChange={e => setForm({ ...form, cardId: e.target.value })}><option value="">Картасыз</option>{data.cards.map(x => <option key={x.id} value={x.id}>{x.bankName} •••• {x.last4}</option>)}</select></label> : null}</>}
  {modal === "subscription" && <><label>Сервис атауы<input required maxLength={80} placeholder="Мысалы, музыка сервисі" value={form.merchant} onChange={e => setForm({ ...form, merchant: e.target.value })}/></label><div className="form-pair"><label>Айлық төлем, ₸<input required type="number" min="1" max="1000000000" step="1" value={form.monthlyAmount} onChange={e => setForm({ ...form, monthlyAmount: e.target.value })}/></label><label>Келесі төлем<input required type="date" value={form.nextPayment} onChange={e => setForm({ ...form, nextPayment: e.target.value })}/></label></div><p className="form-help">Жазылымды бақылау үшін қолмен қосасыз.</p></>}
  {modal === "card" && <><label>Банк немесе карта атауы<input required maxLength={50} placeholder="Мысалы, Kaspi Gold" value={form.bankName} onChange={e => setForm({ ...form, bankName: e.target.value })}/></label><label>Картаның соңғы 4 саны<input required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="1234" value={form.last4} onChange={e => setForm({ ...form, last4: e.target.value })}/></label><p className="form-help">Толық карта нөмірін, CVV немесе SMS кодын енгізбеңіз.</p></>}
  {formError && <p className="auth-error" role="alert">{formError}</p>}<button className="primary-button submit-button" disabled={busy} type="submit">{busy ? "Сақталуда…" : "Сақтау"}</button></form></DialogContent></Dialog><AuthDialog mode={authMode} onModeChange={setAuthMode} onSuccess={() => { setTab("profile"); void load(); }}/></div>;
}
