import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, FileText, Home } from "lucide-react";
import { CrmShell } from "@/components/crm/shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ContractPaymentForm } from "@/components/crm/contract-payment-form";
import { ContractStagesEditor } from "@/components/crm/contract-stages-editor";
import { ContractEditForm } from "@/components/crm/contract-edit-form";
import { getCaseOptions, getContractWithFinance } from "@/lib/contracts/repository";
import { PAYMENT_METHOD_LABELS, STAGE_STATE_LABELS, formatTenge, type StageState } from "@/lib/contracts/finance";
import { contractStatusLabel } from "@/lib/contract-status";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ id: string }> };

const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const ru = (d: Date | null) => (d ? d.toLocaleDateString("ru-RU", { timeZone: "UTC" }) : "-");

const STAGE_COLORS: Record<StageState, string> = {
  PAID: "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300",
  PARTIAL: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  OVERDUE: "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  UPCOMING: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
  NO_DUE_DATE: "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400",
};

export default async function ContractDetailPage({ params }: PageProps) {
  const { id } = await params;
  const [contract, cases] = await Promise.all([getContractWithFinance(id), getCaseOptions()]);
  if (!contract) notFound();
  const f = contract.finance;

  return (
    <CrmShell pageContext={`Договор ${contract.number}, ${contract.counterparty}. Сумма ${formatTenge(f.total)}, оплачено ${formatTenge(f.paid)}, долг ${formatTenge(f.debt)}.`}>
      <header className="space-y-4 mb-8">
        <nav className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-500 uppercase tracking-wider">
          <Link href="/admin/dashboard" className="hover:text-zinc-900 flex items-center gap-1"><Home className="h-3 w-3" />Дашборд</Link>
          <ChevronRight className="h-3 w-3" />
          <Link href="/admin/contracts" className="hover:text-zinc-900 flex items-center gap-1"><FileText className="h-3 w-3" />Договоры</Link>
          <ChevronRight className="h-3 w-3" />
          <span className="text-zinc-900 dark:text-zinc-100">{contract.number}</span>
        </nav>
        <div className="flex flex-col gap-1">
          <h2 className="text-3xl font-bold tracking-tight">Договор {contract.number}</h2>
          <p className="text-sm text-zinc-500">
            {contract.type} · {contract.counterparty}
            {contract.bin_iin && ` · ${contract.bin_iin}`} · {contractStatusLabel(contract.status)}
          </p>
          <p className="text-sm text-zinc-500">
            {contract.client && <>Клиент: <Link className="underline" href={`/admin/clients/${contract.client.id}`}>{contract.client.name}</Link></>}
            {contract.legalCase && <> · Дело: <Link className="underline" href={`/admin/cases/${contract.legalCase.id}`}>{contract.legalCase.code} {contract.legalCase.title}</Link></>}
          </p>
        </div>
      </header>

      <div className="grid gap-4 md:grid-cols-4 mb-6">
        {[
          { label: "Сумма договора", value: formatTenge(f.total), color: "" },
          { label: "Оплачено", value: formatTenge(f.paid), color: "text-green-600" },
          { label: "Долг", value: formatTenge(f.debt), color: f.debt ? "text-amber-600" : "" },
          { label: "Просрочено", value: formatTenge(f.overdue), color: f.overdue ? "text-red-600" : "" },
        ].map(s => (
          <Card key={s.label} className="shadow-none dark:bg-zinc-900">
            <CardContent className="pt-6">
              <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
              <p className="text-xs text-zinc-500 mt-0.5">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      {f.overpaid > 0 && <p className="mb-4 text-sm text-blue-700">Переплата: {formatTenge(f.overpaid)}</p>}
      {f.scheduleMismatch && <p className="mb-4 text-sm text-amber-700">Сумма этапов графика не совпадает с суммой договора.</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-none dark:bg-zinc-900">
          <CardHeader><CardTitle className="text-lg">График платежей</CardTitle></CardHeader>
          <CardContent className="space-y-6">
            {f.stages.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Этап</TableHead><TableHead>Срок</TableHead><TableHead className="text-right">Сумма</TableHead><TableHead className="text-right">Остаток</TableHead><TableHead>Статус</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {f.stages.map(s => (
                    <TableRow key={s.id}>
                      <TableCell className="text-sm">{s.title}</TableCell>
                      <TableCell className="text-sm">{ru(s.dueDate)}</TableCell>
                      <TableCell className="text-right text-sm">{formatTenge(s.amount)}</TableCell>
                      <TableCell className="text-right text-sm">{formatTenge(s.remaining)}</TableCell>
                      <TableCell><Badge className={`${STAGE_COLORS[s.state]} border-0 shadow-none text-[10px]`}>{STAGE_STATE_LABELS[s.state]}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <ContractStagesEditor
              contractId={contract.id}
              contractAmount={contract.amount}
              initial={contract.stages.map(s => ({ title: s.title, dueDate: ymd(s.dueDate), amount: s.amount }))}
            />
          </CardContent>
        </Card>

        <Card className="shadow-none dark:bg-zinc-900">
          <CardHeader><CardTitle className="text-lg">Поступления</CardTitle></CardHeader>
          <CardContent className="space-y-6">
            {contract.payments.length === 0 ? (
              <p className="text-sm text-zinc-500 italic">Оплат пока нет.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Дата</TableHead><TableHead className="text-right">Сумма</TableHead><TableHead>Способ</TableHead><TableHead>Чек / комментарий</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {contract.payments.map(p => (
                    <TableRow key={p.id}>
                      <TableCell className="text-sm">{ru(p.paidAt)}</TableCell>
                      <TableCell className="text-right text-sm font-medium">{formatTenge(p.amount)}</TableCell>
                      <TableCell className="text-xs">{PAYMENT_METHOD_LABELS[p.method] ?? p.method}</TableCell>
                      <TableCell className="text-xs text-zinc-500">{[p.receiptNumber && `№ ${p.receiptNumber}`, p.description].filter(Boolean).join(" · ") || "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <ContractPaymentForm contractId={contract.id} suggestedAmount={f.nextStage?.remaining ?? null} />
          </CardContent>
        </Card>

        <Card className="shadow-none dark:bg-zinc-900 lg:col-span-2">
          <CardHeader><CardTitle className="text-lg">Реквизиты договора</CardTitle></CardHeader>
          <CardContent>
            <ContractEditForm
              contractId={contract.id}
              cases={cases}
              initial={{
                amount: contract.amount,
                signedAt: ymd(contract.signedAt),
                startDate: ymd(contract.startDate),
                endDate: ymd(contract.endDate),
                status: contract.status,
                legalCaseId: contract.legalCaseId,
                clientId: contract.clientId,
                subject: contract.subject,
                notes: contract.notes,
              }}
            />
          </CardContent>
        </Card>
      </div>
    </CrmShell>
  );
}
