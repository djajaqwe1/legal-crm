/**
 * Расчеты по договору: сколько оплачено, долг, состояние каждого этапа графика.
 * Чистые функции без БД, чтобы их можно было проверить тестом.
 *
 * Поступления распределяются по этапам в порядке сроков (FIFO):
 * сначала закрывается самый ранний этап, остаток идет на следующий.
 */

export type StageInput = {
  id: string;
  title: string;
  dueDate: Date | null;
  amount: number;
};

export type PaymentInput = {
  amount: number;
  paidAt: Date;
};

export type StageState = "PAID" | "PARTIAL" | "OVERDUE" | "UPCOMING" | "NO_DUE_DATE";

export type StageView = StageInput & {
  paid: number;
  remaining: number;
  state: StageState;
};

export type ContractFinance = {
  /** Сумма договора; если не указана, сумма этапов */
  total: number | null;
  paid: number;
  /** Долг по договору в целом (не меньше 0) */
  debt: number | null;
  /** Переплата, если внесено больше суммы договора */
  overpaid: number;
  /** Просроченная сумма на дату расчета */
  overdue: number;
  stages: StageView[];
  /** Ближайший неоплаченный этап */
  nextStage: StageView | null;
  /** Сумма этапов не совпадает с суммой договора */
  scheduleMismatch: boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(d: Date): number {
  return Math.floor(d.getTime() / DAY_MS) * DAY_MS;
}

export function computeContractFinance(
  contractAmount: number | null | undefined,
  stages: StageInput[],
  payments: PaymentInput[],
  now: Date = new Date(),
): ContractFinance {
  const paid = payments.reduce((sum, p) => sum + (Number.isFinite(p.amount) ? p.amount : 0), 0);
  const stagesTotal = stages.reduce((sum, s) => sum + s.amount, 0);
  const total = contractAmount ?? (stages.length ? stagesTotal : null);

  const ordered = [...stages].sort((a, b) => {
    if (a.dueDate && b.dueDate) return a.dueDate.getTime() - b.dueDate.getTime();
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return 0;
  });

  let pool = paid;
  const today = startOfDay(now);
  const views: StageView[] = ordered.map(stage => {
    const covered = Math.min(pool, stage.amount);
    pool -= covered;
    const remaining = stage.amount - covered;
    let state: StageState;
    if (remaining <= 0) state = "PAID";
    else if (!stage.dueDate) state = covered > 0 ? "PARTIAL" : "NO_DUE_DATE";
    else if (startOfDay(stage.dueDate) < today) state = "OVERDUE";
    else state = covered > 0 ? "PARTIAL" : "UPCOMING";
    return { ...stage, paid: covered, remaining, state };
  });

  const overdue = views
    .filter(v => v.state === "OVERDUE")
    .reduce((sum, v) => sum + v.remaining, 0);

  return {
    total,
    paid,
    debt: total === null ? null : Math.max(total - paid, 0),
    overpaid: total === null ? 0 : Math.max(paid - total, 0),
    overdue,
    stages: views,
    nextStage: views.find(v => v.remaining > 0) ?? null,
    scheduleMismatch: contractAmount != null && stages.length > 0 && stagesTotal !== contractAmount,
  };
}

/** 1250000 -> «1 250 000 теңге» (пробел между разрядами, целое число) */
export function formatTenge(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  const rounded = Math.round(value);
  const sign = rounded < 0 ? "-" : "";
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${sign}${digits} теңге`;
}

/** Разбор суммы из формы: «1 250 000», «1250000,00» -> 1250000 */
export function parseTengeInput(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(String(raw).replace(/[\s  ]/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

export const STAGE_STATE_LABELS: Record<StageState, string> = {
  PAID: "Оплачен",
  PARTIAL: "Оплачен частично",
  OVERDUE: "Просрочен",
  UPCOMING: "Ожидается",
  NO_DUE_DATE: "Без срока",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  BANK: "Безнал (счет ТОО)",
  CASH: "Наличные (чек reKassa)",
  KASPI: "Kaspi",
  CARD: "Карта",
  OTHER: "Иное",
};
