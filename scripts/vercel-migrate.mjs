// Обновление структуры БД при выкладке на Vercel (npm run vercel-build).
//
// Запускается только для боевой выкладки (VERCEL_ENV=production) и только если
// заданы DATABASE_URL и DIRECT_URL. Предпросмотры веток базу не трогают.
// prisma db push без --accept-data-loss: если изменение грозит потерей данных
// (например, новое уникальное правило при дублях), выкладка падает, а на сайте
// остается прошлая рабочая версия. Тогда нужно разобрать дубли и выложить снова.
import { execSync } from "node:child_process";

const env = process.env.VERCEL_ENV ?? "";

if (env !== "production") {
  console.log(`[vercel-migrate] VERCEL_ENV=${env || "(нет)"}: обновление БД пропущено`);
  process.exit(0);
}
if (!process.env.DATABASE_URL || !process.env.DIRECT_URL) {
  console.log("[vercel-migrate] DATABASE_URL/DIRECT_URL не заданы (демо-режим): обновление БД пропущено");
  process.exit(0);
}

console.log("[vercel-migrate] prisma db push");
execSync("npx prisma db push --skip-generate", { stdio: "inherit" });
console.log("[vercel-migrate] структура БД обновлена");
