import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveWorkspaceId } from "@/lib/workspace-scope";
import { createContract, type ContractDraft } from "@/lib/contracts/repository";
import { validateContractInput } from "@/lib/contracts/validate";
import { contractErrorResponse } from "@/lib/contracts/http";

/** Проверяет, что клиент и дело принадлежат этой практике и дело относится к этому клиенту */
async function checkLinks(wid: string, draft: ContractDraft): Promise<string | null> {
  if (draft.clientId) {
    const client = await prisma.client.findFirst({ where: { id: draft.clientId, workspaceId: wid }, select: { id: true } });
    if (!client) return "Клиент не найден";
  }
  if (draft.legalCaseId) {
    const legalCase = await prisma.legalCase.findFirst({
      where: { id: draft.legalCaseId, workspaceId: wid },
      select: { clientId: true },
    });
    if (!legalCase) return "Дело не найдено";
    if (draft.clientId && legalCase.clientId !== draft.clientId) return "Дело относится к другому клиенту";
    draft.clientId = draft.clientId || legalCase.clientId;
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const wid = await resolveWorkspaceId();
    if (!wid) {
      return NextResponse.json({ error: "Workspace not configured." }, { status: 503 });
    }

    const body: unknown = await request.json();
    // Один договор или список договоров
    const items = Array.isArray(body) ? body : [body];
    if (items.length === 0) {
      return NextResponse.json({ error: "No contracts provided" }, { status: 400 });
    }

    const drafts: ContractDraft[] = [];
    for (const [i, item] of items.entries()) {
      const parsed = validateContractInput(item);
      if (!parsed.ok) {
        const prefix = items.length > 1 ? `Договор ${i + 1}: ` : "";
        return NextResponse.json({ error: prefix + parsed.error }, { status: 400 });
      }
      const linkError = await checkLinks(wid, parsed.value);
      if (linkError) return NextResponse.json({ error: linkError }, { status: 400 });
      drafts.push(parsed.value);
    }

    if (drafts.length === 1) {
      const contract = await createContract(wid, drafts[0]);
      return NextResponse.json(contract, { status: 201 });
    }

    const created = await prisma.$transaction(async () => {
      const out = [];
      for (const d of drafts) out.push(await createContract(wid, d));
      return out;
    });
    return NextResponse.json({ created: created.length, contracts: created }, { status: 201 });
  } catch (error: unknown) {
    return contractErrorResponse(error);
  }
}
