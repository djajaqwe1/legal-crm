import { ContractStatus, PaymentMethod } from "@/lib/generated-client";
import { prisma } from "@/lib/prisma";
import { invalidateDatabaseReachability, isDatabaseReachable } from "@/lib/db-health";
import { resolveWorkspaceId } from "@/lib/workspace-scope";
import { computeContractFinance } from "./finance";

const contractInclude = {
  client: { select: { id: true, name: true } },
  legalCase: { select: { id: true, title: true, code: true } },
  stages: { orderBy: { dueDate: "asc" as const } },
  payments: { orderBy: { paidAt: "desc" as const } },
};

function withFinance<
  T extends {
    amount: number | null;
    stages: { id: string; title: string; dueDate: Date | null; amount: number }[];
    payments: { amount: number; paidAt: Date }[];
  },
>(contract: T) {
  return {
    ...contract,
    finance: computeContractFinance(contract.amount, contract.stages, contract.payments),
  };
}

/** Реестр договоров с расчетом оплат и долга */
export async function getContractsWithFinance() {
  if (!(await isDatabaseReachable())) return [];
  try {
    const wid = await resolveWorkspaceId();
    if (!wid) return [];
    const contracts = await prisma.contract.findMany({
      where: { workspaceId: wid },
      include: contractInclude,
      orderBy: { createdAt: "desc" },
    });
    return contracts.map(withFinance);
  } catch (error) {
    invalidateDatabaseReachability();
    console.error("Failed to get contracts:", error);
    return [];
  }
}

export type ContractWithFinance = Awaited<ReturnType<typeof getContractsWithFinance>>[number];

export async function getContractWithFinance(id: string) {
  if (!(await isDatabaseReachable())) return null;
  const wid = await resolveWorkspaceId();
  if (!wid) return null;
  const contract = await prisma.contract.findFirst({
    where: { id, workspaceId: wid },
    include: contractInclude,
  });
  return contract ? withFinance(contract) : null;
}

export type StageDraft = { title: string; dueDate: Date | null; amount: number };

export type ContractDraft = {
  number: string;
  counterparty: string;
  type?: string;
  clientId?: string | null;
  legalCaseId?: string | null;
  bin_iin?: string | null;
  amount?: number | null;
  signedAt?: Date | null;
  startDate?: Date | null;
  endDate?: Date | null;
  subject?: string | null;
  notes?: string | null;
  status?: ContractStatus;
  stages?: StageDraft[];
};

export async function createContract(workspaceId: string, draft: ContractDraft) {
  return prisma.contract.create({
    data: {
      workspaceId,
      number: draft.number,
      counterparty: draft.counterparty,
      type: draft.type || "Оказание юридических услуг",
      clientId: draft.clientId || null,
      legalCaseId: draft.legalCaseId || null,
      bin_iin: draft.bin_iin || null,
      amount: draft.amount ?? null,
      signedAt: draft.signedAt ?? null,
      startDate: draft.startDate ?? draft.signedAt ?? new Date(),
      endDate: draft.endDate ?? null,
      subject: draft.subject || null,
      notes: draft.notes || null,
      status: draft.status ?? (draft.signedAt ? ContractStatus.SIGNED : ContractStatus.DRAFT),
      stages: draft.stages?.length ? { create: draft.stages } : undefined,
    },
  });
}

export type PaymentDraft = {
  amount: number;
  paidAt: Date;
  method: PaymentMethod;
  receiptNumber?: string | null;
  description?: string | null;
};

/**
 * Поступление по договору. Пишется в общий журнал платежей с привязкой
 * к договору, клиенту и делу; сумма дела (paidAmount) пересчитывается.
 */
export async function addContractPayment(workspaceId: string, contractId: string, p: PaymentDraft) {
  const contract = await prisma.contract.findFirst({
    where: { id: contractId, workspaceId },
    select: { id: true, clientId: true, legalCaseId: true },
  });
  if (!contract) return null;

  const source = p.method === PaymentMethod.CASH ? "rekassa" : p.method === PaymentMethod.BANK ? "bank" : p.method.toLowerCase();

  return prisma.$transaction(async tx => {
    const payment = await tx.paymentTransaction.create({
      data: {
        workspaceId,
        contractId: contract.id,
        clientId: contract.clientId,
        legalCaseId: contract.legalCaseId,
        amount: p.amount,
        paidAt: p.paidAt,
        method: p.method,
        source,
        receiptNumber: p.receiptNumber || null,
        // Номер чека reKassa уникален в пределах кассы: повторный ввод того же чека отклоняется
        externalId: p.method === PaymentMethod.CASH && p.receiptNumber ? p.receiptNumber : null,
        description: p.description || null,
      },
    });
    if (contract.legalCaseId) {
      const agg = await tx.paymentTransaction.aggregate({
        where: { legalCaseId: contract.legalCaseId },
        _sum: { amount: true },
      });
      await tx.legalCase.update({
        where: { id: contract.legalCaseId },
        data: { paidAmount: agg._sum.amount ?? 0 },
      });
    }
    return payment;
  });
}

/** Дела для выбора в форме договора */
export async function getCaseOptions() {
  if (!(await isDatabaseReachable())) return [];
  try {
    const wid = await resolveWorkspaceId();
    if (!wid) return [];
    return await prisma.legalCase.findMany({
      where: { workspaceId: wid },
      select: { id: true, code: true, title: true, clientId: true },
      orderBy: { code: "asc" },
    });
  } catch {
    invalidateDatabaseReachability();
    return [];
  }
}

export type CaseOption = Awaited<ReturnType<typeof getCaseOptions>>[number];
