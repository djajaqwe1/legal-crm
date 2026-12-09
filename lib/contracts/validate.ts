import { ContractStatus, PaymentMethod } from "@/lib/generated-client";
import type { ContractDraft, PaymentDraft, StageDraft } from "./repository";
import { parseTengeInput } from "./finance";

/** Разбор даты из формы (YYYY-MM-DD или ISO). Пустое значение -> null */
export function parseDateInput(raw: unknown): Date | null | "invalid" {
  if (raw === null || raw === undefined || raw === "") return null;
  const s = String(raw).trim();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : new Date(s);
  return Number.isNaN(d.getTime()) ? "invalid" : d;
}

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function validateStages(raw: unknown): Result<StageDraft[]> {
  if (raw === undefined || raw === null) return { ok: true, value: [] };
  if (!Array.isArray(raw)) return { ok: false, error: "stages должен быть списком" };
  const stages: StageDraft[] = [];
  for (const [i, item] of raw.entries()) {
    const r = (item ?? {}) as Record<string, unknown>;
    const amount = parseTengeInput(r.amount);
    if (!amount) return { ok: false, error: `Этап ${i + 1}: укажите сумму` };
    const dueDate = parseDateInput(r.dueDate);
    if (dueDate === "invalid") return { ok: false, error: `Этап ${i + 1}: неверная дата` };
    stages.push({ title: str(r.title) || `Этап ${i + 1}`, dueDate, amount });
  }
  return { ok: true, value: stages };
}

export function validateContractInput(raw: unknown): Result<ContractDraft> {
  const r = (raw ?? {}) as Record<string, unknown>;
  const number = str(r.number);
  const counterparty = str(r.counterparty);
  if (!number || !counterparty) return { ok: false, error: "Номер и контрагент обязательны" };

  const amount = r.amount === undefined || r.amount === "" ? null : parseTengeInput(r.amount);
  if (r.amount !== undefined && r.amount !== "" && amount === null) return { ok: false, error: "Неверная сумма договора" };

  const dates: Record<string, Date | null> = {};
  for (const key of ["signedAt", "startDate", "endDate"] as const) {
    const d = parseDateInput(r[key]);
    if (d === "invalid") return { ok: false, error: `Неверная дата: ${key}` };
    dates[key] = d;
  }
  if (dates.startDate && dates.endDate && dates.endDate < dates.startDate) {
    return { ok: false, error: "Дата окончания раньше даты начала" };
  }

  const stages = validateStages(r.stages);
  if (!stages.ok) return stages;

  const status = str(r.status);
  if (status && !(status in ContractStatus)) return { ok: false, error: "Неизвестный статус" };

  return {
    ok: true,
    value: {
      number,
      counterparty,
      type: str(r.type) || undefined,
      clientId: str(r.clientId) || null,
      legalCaseId: str(r.legalCaseId) || null,
      bin_iin: str(r.bin_iin) || null,
      amount,
      signedAt: dates.signedAt,
      startDate: dates.startDate,
      endDate: dates.endDate,
      subject: str(r.subject) || null,
      notes: str(r.notes) || null,
      status: status ? (status as ContractStatus) : undefined,
      stages: stages.value,
    },
  };
}

export function validatePaymentInput(raw: unknown): Result<PaymentDraft> {
  const r = (raw ?? {}) as Record<string, unknown>;
  const amount = parseTengeInput(r.amount);
  if (!amount) return { ok: false, error: "Укажите сумму платежа" };
  const paidAt = parseDateInput(r.paidAt);
  if (paidAt === "invalid") return { ok: false, error: "Неверная дата платежа" };
  const method = str(r.method) || "BANK";
  if (!(method in PaymentMethod)) return { ok: false, error: "Неизвестный способ оплаты" };
  const receiptNumber = str(r.receiptNumber) || null;
  if (method === "CASH" && !receiptNumber) {
    return { ok: false, error: "Для наличных укажите номер чека reKassa" };
  }
  return {
    ok: true,
    value: {
      amount,
      paidAt: paidAt ?? new Date(),
      method: method as PaymentMethod,
      receiptNumber,
      description: str(r.description) || null,
    },
  };
}
