import type { Budget } from "@/components/budget-panel";

export type Tx = { id: number; merchant: string; category: string; amount: number; type: "income" | "expense"; txDate: string; cardId: number | null };
export type Sub = { id: number; merchant: string; monthlyAmount: number; nextPayment: string; status: "active" | "cancelled" };
export type Cancellation = { id: number; subscriptionId: number; status: "requested" | "completed" | "withdrawn"; createdAt: string; updatedAt?: string };
export type Goal = { id: number; name: string; targetAmount: number; savedAmount: number; deadline: string | null };
export type CustomCategory = { id: number; name: string; type: "income" | "expense" };
export type Card = { id: number; bankName: string; last4: string; status?: "active" | "inactive" };
export type Finance = { user: { name: string; email: string; phone?: string | null; provider?: "local" | "platform"; emailVerified?: boolean; paymentReminders?: boolean }; transactions: Tx[]; subscriptions: Sub[]; cards: Card[]; budgets: Budget[]; cancellations?: Cancellation[]; ignoredSubscriptions?: string[]; goals?: Goal[]; categories?: CustomCategory[]; transactionTotal?: number };
