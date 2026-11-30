"use client";

import { useState, type FormEvent } from "react";
import { PiggyBank, Plus, Trash2 } from "lucide-react";
import { money, shortDate, today } from "@/lib/format";
import type { Goal } from "@/lib/finance-types";

type Props = {
  goals: Goal[];
  busy: boolean;
  onCreate: (name: string, target: number, deadline: string) => Promise<void>;
  onDeposit: (goal: Goal, amount: number) => Promise<void>;
  onDelete: (goal: Goal) => Promise<void>;
};

/** How much to set aside per month to reach the goal by its deadline (whole months, at least one). */
export function monthlyNeed(goal: Goal, now = today()) {
  const remaining = goal.targetAmount - goal.savedAmount;
  if (remaining <= 0 || !goal.deadline) return null;
  const days = (Date.parse(`${goal.deadline}T00:00:00Z`) - Date.parse(`${now}T00:00:00Z`)) / 86400000;
  if (days < 0) return { late: true as const, perMonth: remaining };
  return { late: false as const, perMonth: Math.ceil(remaining / Math.max(1, Math.ceil(days / 30.44))) };
}

export function GoalsView({ goals, busy, onCreate, onDeposit, onDelete }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [deadline, setDeadline] = useState("");
  const [error, setError] = useState("");
  const [depositFor, setDepositFor] = useState<number | null>(null);
  const [deposit, setDeposit] = useState("");

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = Number(target);
    if (!name.trim() || !Number.isSafeInteger(value) || value < 1 || value > 1_000_000_000) { setError("Атауы мен мақсатты соманы дұрыс енгізіңіз"); return; }
    setError("");
    try { await onCreate(name.trim(), value, deadline); setOpen(false); setName(""); setTarget(""); setDeadline(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Мақсатты сақтау мүмкін болмады"); }
  };
  const addDeposit = async (goal: Goal, event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = Number(deposit);
    if (!Number.isSafeInteger(value) || value < 1) return;
    await onDeposit(goal, value);
    setDepositFor(null); setDeposit("");
  };
  const saved = goals.reduce((sum, goal) => sum + goal.savedAmount, 0);
  const total = goals.reduce((sum, goal) => sum + goal.targetAmount, 0);

  return <div className="goals-view">
    <div className="cards-intro"><PiggyBank size={21}/><p>Мақсат — жинақ бойынша жеке белгі. «Қосу» батырмасы тек есепке алады: ақша ешқайда аударылмайды және банкке қосылу жоқ.</p></div>
    <div className="panel goals-summary"><div><span>Жиналды</span><strong>{money(saved)}</strong></div><div><span>Барлық мақсат</span><strong>{money(total)}</strong></div><button className="primary-button" onClick={() => { setOpen(true); setError(""); }}><Plus size={18}/> Мақсат қосу</button></div>
    {open && <form className="panel goal-form" onSubmit={create}>
      <label>Атауы<input required maxLength={60} placeholder="Мысалы, ноутбук" value={name} onChange={event => setName(event.target.value)}/></label>
      <label>Мақсатты сома, ₸<input required type="number" min="1" max="1000000000" step="1" value={target} onChange={event => setTarget(event.target.value)}/></label>
      <label>Мерзімі (міндетті емес)<input type="date" min={today()} value={deadline} onChange={event => setDeadline(event.target.value)}/></label>
      <div className="goal-form-actions"><button className="primary-button" type="submit" disabled={busy}>{busy ? "Сақталуда…" : "Сақтау"}</button><button className="auth-text-button" type="button" onClick={() => setOpen(false)}>Бас тарту</button></div>
      {error && <p className="auth-error" role="alert">{error}</p>}
    </form>}
    <div className="goal-grid">
      {goals.map(goal => {
        const percent = Math.min(100, Math.round(goal.savedAmount / goal.targetAmount * 100));
        const need = monthlyNeed(goal);
        const done = goal.savedAmount >= goal.targetAmount;
        return <article className="panel goal-card" key={goal.id}>
          <div className="goal-head"><strong>{goal.name}</strong>{done && <span className="status active-status">Мақсатқа жетті</span>}</div>
          <div className="budget-amounts"><strong>{money(goal.savedAmount)}</strong><span>/ {money(goal.targetAmount)}</span></div>
          <div className="budget-progress" role="progressbar" aria-label={goal.name} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><span className={done ? "" : percent >= 50 ? "" : "low"} style={{ width: `${percent}%` }}/></div>
          <p className="goal-note">{percent}%{!done && ` · қалғаны ${money(goal.targetAmount - goal.savedAmount)}`}{goal.deadline && ` · мерзімі ${shortDate(goal.deadline)}`}</p>
          {need && <p className={need.late ? "budget-near" : "goal-note"}>{need.late ? "Мерзім өтіп кетті. Жаңа мерзім қойыңыз немесе қосымша жинаңыз." : `Мерзімге жету үшін айына шамамен ${money(need.perMonth)} жинау керек.`}</p>}
          {depositFor === goal.id
            ? <form className="goal-deposit" onSubmit={event => addDeposit(goal, event)}><input autoFocus type="number" min="1" step="1" required aria-label="Қосылатын сома, ₸" placeholder="Сома, ₸" value={deposit} onChange={event => setDeposit(event.target.value)}/><button className="primary-button small-button" type="submit" disabled={busy}>Қосу</button><button className="text-button muted-button" type="button" onClick={() => { setDepositFor(null); setDeposit(""); }}>Бас тарту</button></form>
            : <div className="goal-actions">{!done && <button className="text-button" disabled={busy} onClick={() => { setDepositFor(goal.id); setDeposit(""); }}>Жинаққа қосу</button>}<button className="text-button muted-button goal-delete" disabled={busy} onClick={() => { if (window.confirm("Мақсатты жою керек пе?")) void onDelete(goal); }}><Trash2 size={15}/> Жою</button></div>}
        </article>;
      })}
      {goals.length === 0 && !open && <div className="panel budget-empty"><h2>Әзірге мақсат жоқ</h2><p>Мысалы, ноутбук, демалыс немесе қор: атауы мен соманы қойып, жинағыңызды бақылаңыз.</p></div>}
    </div>
  </div>;
}
