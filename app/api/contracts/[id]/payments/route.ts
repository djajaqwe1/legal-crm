import { NextResponse } from "next/server";
import { Prisma } from "@/lib/generated-client";
import { resolveWorkspaceId } from "@/lib/workspace-scope";
import { addContractPayment } from "@/lib/contracts/repository";
import { validatePaymentInput } from "@/lib/contracts/validate";

export const dynamic = "force-dynamic";

/** Внести поступление по договору (безнал, наличные с чеком reKassa, Kaspi) */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const wid = await resolveWorkspaceId();
    if (!wid) return NextResponse.json({ error: "Workspace not configured." }, { status: 503 });

    const { id } = await params;
    const parsed = validatePaymentInput(await request.json());
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    const payment = await addContractPayment(wid, id, parsed.value);
    if (!payment) return NextResponse.json({ error: "Договор не найден" }, { status: 404 });
    return NextResponse.json(payment, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "Чек с таким номером уже внесен" }, { status: 409 });
    }
    const msg = error instanceof Error ? error.message : "Payment failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
