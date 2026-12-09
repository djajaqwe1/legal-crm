import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveWorkspaceId } from "@/lib/workspace-scope";
import { getContractWithFinance } from "@/lib/contracts/repository";
import { validateContractInput } from "@/lib/contracts/validate";
import { contractErrorResponse } from "@/lib/contracts/http";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const contract = await getContractWithFinance(id);
  if (!contract) return NextResponse.json({ error: "Договор не найден" }, { status: 404 });
  return NextResponse.json(contract);
}

/**
 * Изменение договора. Передаются только меняемые поля;
 * если передан stages, график платежей заменяется целиком.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const wid = await resolveWorkspaceId();
    if (!wid) return NextResponse.json({ error: "Workspace not configured." }, { status: 503 });

    const { id } = await params;
    const existing = await prisma.contract.findFirst({ where: { id, workspaceId: wid } });
    if (!existing) return NextResponse.json({ error: "Договор не найден" }, { status: 404 });

    const body = (await request.json()) as Record<string, unknown>;
    // Проверяем как полный договор: незаполненные поля берем из текущей записи
    const merged = {
      number: existing.number,
      counterparty: existing.counterparty,
      ...body,
    };
    const parsed = validateContractInput(merged);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const v = parsed.value;
    const has = (k: string) => Object.prototype.hasOwnProperty.call(body, k);

    if (has("legalCaseId") && v.legalCaseId) {
      const lc = await prisma.legalCase.findFirst({ where: { id: v.legalCaseId, workspaceId: wid }, select: { id: true } });
      if (!lc) return NextResponse.json({ error: "Дело не найдено" }, { status: 400 });
    }
    if (has("clientId") && v.clientId) {
      const c = await prisma.client.findFirst({ where: { id: v.clientId, workspaceId: wid }, select: { id: true } });
      if (!c) return NextResponse.json({ error: "Клиент не найден" }, { status: 400 });
    }

    await prisma.$transaction(async tx => {
      await tx.contract.update({
        where: { id },
        data: {
          ...(has("number") && { number: v.number }),
          ...(has("counterparty") && { counterparty: v.counterparty }),
          ...(has("type") && { type: v.type ?? existing.type }),
          ...(has("clientId") && { clientId: v.clientId }),
          ...(has("legalCaseId") && { legalCaseId: v.legalCaseId }),
          ...(has("bin_iin") && { bin_iin: v.bin_iin }),
          ...(has("amount") && { amount: v.amount }),
          ...(has("signedAt") && { signedAt: v.signedAt }),
          ...(has("startDate") && v.startDate && { startDate: v.startDate }),
          ...(has("endDate") && { endDate: v.endDate }),
          ...(has("subject") && { subject: v.subject }),
          ...(has("notes") && { notes: v.notes }),
          ...(has("status") && v.status && { status: v.status }),
        },
      });
      if (has("stages")) {
        await tx.contractPaymentStage.deleteMany({ where: { contractId: id } });
        if (v.stages?.length) {
          await tx.contractPaymentStage.createMany({
            data: v.stages.map(s => ({ ...s, contractId: id })),
          });
        }
      }
    });

    return NextResponse.json(await getContractWithFinance(id));
  } catch (error) {
    return contractErrorResponse(error);
  }
}
