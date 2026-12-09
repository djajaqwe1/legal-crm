// Модульный тест расчетов по договору: npx tsx scripts/contract-finance-unit.ts
import assert from "node:assert/strict";
import {
  computeContractFinance,
  formatTenge,
  parseTengeInput,
} from "../lib/contracts/finance";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const now = d("2026-12-09");

// 1. Договор 300 000, три этапа, оплачено 150 000: первый закрыт, второй частично, просрочен
{
  const f = computeContractFinance(
    300000,
    [
      { id: "s3", title: "Третий", dueDate: d("2027-01-15"), amount: 100000 },
      { id: "s1", title: "Аванс", dueDate: d("2026-11-01"), amount: 100000 },
      { id: "s2", title: "Второй", dueDate: d("2026-12-01"), amount: 100000 },
    ],
    [
      { amount: 100000, paidAt: d("2026-11-01") },
      { amount: 50000, paidAt: d("2026-12-05") },
    ],
    now,
  );
  assert.equal(f.paid, 150000);
  assert.equal(f.debt, 150000);
  assert.equal(f.overdue, 50000);
  assert.deepEqual(f.stages.map(s => s.id), ["s1", "s2", "s3"]);
  assert.deepEqual(f.stages.map(s => s.state), ["PAID", "OVERDUE", "UPCOMING"]);
  assert.equal(f.nextStage?.id, "s2");
  assert.equal(f.scheduleMismatch, false);
}

// 2. Срок сегодня - не просрочка
{
  const f = computeContractFinance(100000, [{ id: "a", title: "A", dueDate: d("2026-12-09"), amount: 100000 }], [], now);
  assert.equal(f.stages[0].state, "UPCOMING");
  assert.equal(f.overdue, 0);
}

// 3. Без суммы договора берется сумма этапов; без этапов и суммы долг неизвестен
{
  const f = computeContractFinance(null, [{ id: "a", title: "A", dueDate: null, amount: 70000 }], [], now);
  assert.equal(f.total, 70000);
  assert.equal(f.stages[0].state, "NO_DUE_DATE");
  const g = computeContractFinance(null, [], [{ amount: 5000, paidAt: now }], now);
  assert.equal(g.total, null);
  assert.equal(g.debt, null);
  assert.equal(g.paid, 5000);
}

// 4. Переплата и несовпадение графика с суммой
{
  const f = computeContractFinance(100000, [{ id: "a", title: "A", dueDate: null, amount: 80000 }], [{ amount: 120000, paidAt: now }], now);
  assert.equal(f.debt, 0);
  assert.equal(f.overpaid, 20000);
  assert.equal(f.scheduleMismatch, true);
}

// 5. Формат и разбор сумм
assert.equal(formatTenge(1250000), "1 250 000 теңге");
assert.equal(formatTenge(500), "500 теңге");
assert.equal(formatTenge(null), "-");
assert.equal(parseTengeInput("1 250 000"), 1250000);
assert.equal(parseTengeInput("1 250 000,00"), 1250000);
assert.equal(parseTengeInput("abc"), null);
assert.equal(parseTengeInput(""), null);

console.log("contract-finance-unit: OK");
