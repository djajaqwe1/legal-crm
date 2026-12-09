"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatTenge, parseTengeInput } from "@/lib/contracts/finance";

type Row = { title: string; dueDate: string; amount: string };

/** Редактор графика платежей. Сохраняет график целиком (PATCH stages). */
export function ContractStagesEditor({
  contractId,
  contractAmount,
  initial,
}: {
  contractId: string;
  contractAmount: number | null;
  initial: { title: string; dueDate: string | null; amount: number }[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(
    initial.length
      ? initial.map(s => ({ title: s.title, dueDate: s.dueDate ?? "", amount: String(s.amount) }))
      : [{ title: "Аванс", dueDate: "", amount: "" }],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const sum = rows.reduce((acc, r) => acc + (parseTengeInput(r.amount) ?? 0), 0);
  const mismatch = contractAmount != null && sum !== contractAmount;

  function update(i: number, field: keyof Row, value: string) {
    setSaved(false);
    setRows(prev => prev.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)));
  }

  async function save() {
    setError("");
    setSaving(true);
    try {
      const stages = rows.filter(r => r.amount.trim()).map(r => ({ title: r.title, dueDate: r.dueDate || null, amount: r.amount }));
      const res = await fetch(`/api/contracts/${contractId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stages }),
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

  return (
    <div className="space-y-3">
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_9rem_9rem_2rem] gap-2 items-center">
          <Input value={r.title} onChange={e => update(i, "title", e.target.value)} placeholder="Этап" />
          <Input type="date" value={r.dueDate} onChange={e => update(i, "dueDate", e.target.value)} />
          <Input inputMode="numeric" value={r.amount} onChange={e => update(i, "amount", e.target.value)} placeholder="Сумма" />
          <button
            type="button"
            onClick={() => setRows(prev => prev.filter((_, idx) => idx !== i))}
            className="h-8 w-8 rounded-full flex items-center justify-center text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30"
            aria-label="Удалить этап"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={() => setRows(prev => [...prev, { title: `Этап ${prev.length + 1}`, dueDate: "", amount: "" }])}
          className="inline-flex items-center gap-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          <Plus className="h-3.5 w-3.5" /> Добавить этап
        </button>
        <span className={mismatch ? "text-amber-600 font-medium" : "text-zinc-500"}>
          Итого по графику: {formatTenge(sum)}
          {mismatch && ` (сумма договора ${formatTenge(contractAmount)})`}
        </span>
      </div>
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
      <Button type="button" variant="secondary" onClick={save} disabled={saving}>
        {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
        {saved ? "График сохранен" : "Сохранить график"}
      </Button>
    </div>
  );
}
