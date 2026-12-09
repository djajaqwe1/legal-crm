"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CONTRACT_STATUS_LABELS } from "@/lib/contract-status";

type CaseOpt = { id: string; code: string; title: string; clientId: string };

export type ContractEditValues = {
  amount: number | null;
  signedAt: string | null;
  startDate: string | null;
  endDate: string | null;
  status: string;
  legalCaseId: string | null;
  clientId: string | null;
  subject: string | null;
  notes: string | null;
};

/** Реквизиты договора: сумма, даты, статус, привязка к делу */
export function ContractEditForm({ contractId, initial, cases }: { contractId: string; initial: ContractEditValues; cases: CaseOpt[] }) {
  const router = useRouter();
  const [v, setV] = useState({
    amount: initial.amount != null ? String(initial.amount) : "",
    signedAt: initial.signedAt ?? "",
    startDate: initial.startDate ?? "",
    endDate: initial.endDate ?? "",
    status: initial.status,
    legalCaseId: initial.legalCaseId ?? "",
    subject: initial.subject ?? "",
    notes: initial.notes ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setSaved(false);
    setV(prev => ({ ...prev, [k]: e.target.value }));
  };

  // Дела только этого клиента, если клиент указан
  const caseOptions = initial.clientId ? cases.filter(c => c.clientId === initial.clientId) : cases;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch(`/api/contracts/${contractId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(v),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Ошибка сохранения");
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError("Ошибка подключения");
    } finally {
      setSaving(false);
    }
  }

  const label = "space-y-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400";
  const select = "w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-sm";

  return (
    <form onSubmit={save} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <label className={label}>Сумма договора, теңге<Input inputMode="numeric" value={v.amount} onChange={set("amount")} placeholder="300 000" /></label>
        <label className={label}>Статус
          <select className={select} value={v.status} onChange={set("status")}>
            {Object.entries(CONTRACT_STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <label className={label}>Подписан<Input type="date" value={v.signedAt} onChange={set("signedAt")} /></label>
        <label className={label}>Действует с<Input type="date" value={v.startDate} onChange={set("startDate")} /></label>
        <label className={label}>Действует до<Input type="date" value={v.endDate} onChange={set("endDate")} /></label>
      </div>
      <label className={`block ${label}`}>Дело
        <select className={select} value={v.legalCaseId} onChange={set("legalCaseId")}>
          <option value="">Не привязан</option>
          {caseOptions.map(c => <option key={c.id} value={c.id}>{c.code} · {c.title}</option>)}
        </select>
      </label>
      <label className={`block ${label}`}>Предмет<Input value={v.subject} onChange={set("subject")} placeholder="Представительство в суде первой инстанции" /></label>
      <label className={`block ${label}`}>Заметки
        <textarea className={`${select} min-h-16`} value={v.notes} onChange={set("notes")} />
      </label>
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
      <Button type="submit" variant="secondary" disabled={saving}>
        {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
        {saved ? "Сохранено" : "Сохранить"}
      </Button>
    </form>
  );
}
