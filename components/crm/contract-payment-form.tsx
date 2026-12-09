"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PAYMENT_METHOD_LABELS } from "@/lib/contracts/finance";

const today = () => new Date().toISOString().slice(0, 10);

/** Форма поступления по договору. Для наличных обязателен номер чека reKassa. */
export function ContractPaymentForm({ contractId, suggestedAmount }: { contractId: string; suggestedAmount?: number | null }) {
  const router = useRouter();
  const [amount, setAmount] = useState(suggestedAmount ? String(suggestedAmount) : "");
  const [paidAt, setPaidAt] = useState(today());
  const [method, setMethod] = useState("BANK");
  const [receiptNumber, setReceiptNumber] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch(`/api/contracts/${contractId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount, paidAt, method, receiptNumber, description }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Ошибка сохранения");
        return;
      }
      setAmount("");
      setReceiptNumber("");
      setDescription("");
      router.refresh();
    } catch {
      setError("Ошибка подключения");
    } finally {
      setSaving(false);
    }
  }

  const selectClass = "w-full rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-sm";

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
          Сумма, теңге *
          <Input inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value)} placeholder="150 000" />
        </label>
        <label className="space-y-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
          Дата оплаты
          <Input type="date" value={paidAt} onChange={e => setPaidAt(e.target.value)} />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
          Способ
          <select className={selectClass} value={method} onChange={e => setMethod(e.target.value)}>
            {Object.entries(PAYMENT_METHOD_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="space-y-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
          {method === "CASH" ? "№ чека reKassa *" : "№ чека / платежки"}
          <Input value={receiptNumber} onChange={e => setReceiptNumber(e.target.value)} placeholder={method === "CASH" ? "Фискальный признак или № чека" : ""} />
        </label>
      </div>
      <label className="block space-y-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
        Комментарий
        <Input value={description} onChange={e => setDescription(e.target.value)} placeholder="Например: аванс по этапу 1" />
      </label>
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
        Внести оплату
      </Button>
    </form>
  );
}
