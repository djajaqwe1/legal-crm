import { NextResponse } from "next/server";
import { Prisma } from "@/lib/generated-client";

/** Ответ API на ошибку сохранения договора */
export function contractErrorResponse(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return NextResponse.json(
      { error: "Договор с таким номером уже есть в реестре" },
      { status: 409 },
    );
  }
  const msg = error instanceof Error ? error.message : "Unknown error";
  return NextResponse.json({ error: msg }, { status: 500 });
}
