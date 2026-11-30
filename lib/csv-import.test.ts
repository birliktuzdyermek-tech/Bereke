// Run with: pnpm test.
import test from "node:test";
import assert from "node:assert/strict";
import { parseAmount, parseCsvImport, parseDate, splitCsv } from "./csv-import.ts";

test("dates in common bank formats", () => {
  assert.equal(parseDate("2026-11-05"), "2026-11-05");
  assert.equal(parseDate("05.11.2026"), "2026-11-05");
  assert.equal(parseDate("5/11/2026"), "2026-11-05");
  assert.equal(parseDate("05-11-26"), "2026-11-05");
  assert.equal(parseDate("05.11.2026 14:32:10"), "2026-11-05");
  assert.equal(parseDate("2026-11-05T09:00:00"), "2026-11-05");
  assert.equal(parseDate("30.02.2026"), null);
  assert.equal(parseDate("вчера"), null);
});

test("amounts: separators, signs, currency", () => {
  assert.equal(parseAmount("12500"), 12500);
  assert.equal(parseAmount("1 234,56"), 1235);
  assert.equal(parseAmount("1,234.56"), 1235);
  assert.equal(parseAmount("1.234,56"), 1235);
  assert.equal(parseAmount("1,234"), 1234);
  assert.equal(parseAmount("5.000"), 5000);
  assert.equal(parseAmount("-5 000 ₸"), -5000);
  assert.equal(parseAmount("−300"), -300);
  assert.equal(parseAmount("(300)"), -300);
  assert.equal(parseAmount("+450 000"), 450000);
  assert.equal(parseAmount("abc"), null);
  assert.equal(parseAmount(""), null);
});

test("splitCsv keeps quoted delimiters, line breaks and quotes", () => {
  assert.deepEqual(splitCsv('a;"b;c";"d ""q"" e"\n1;2;3\n', ";"), [["a", "b;c", 'd "q" e'], ["1", "2", "3"]]);
  assert.deepEqual(splitCsv('a;"x\ny"\r\nb;c', ";"), [["a", "x\ny"], ["b", "c"]]);
});

test("signed amount column: negative is an expense, positive an income", () => {
  const result = parseCsvImport("Дата;Описание;Сумма\n05.11.2026;Magnum;-12 500,00\n01.11.2026;Зарплата;450 000\n");
  assert.deepEqual(result.rows.map(r => [r.txDate, r.merchant, r.amount, r.type, r.category]), [
    ["2026-11-05", "Magnum", 12500, "expense", "Азық-түлік"],
    ["2026-11-01", "Зарплата", 450000, "income", "Жалақы"],
  ]);
  assert.deepEqual(result.skipped, []);
});

test("debit and credit columns, comma delimiter, BOM, English headers", () => {
  const result = parseCsvImport("﻿Date,Description,Debit,Credit\n2026-11-05,Yandex Go,2500,\n2026-11-06,Gift from friend,,10000\n");
  assert.deepEqual(result.rows.map(r => [r.type, r.amount, r.category]), [["expense", 2500, "Көлік"], ["income", 10000, "Сыйлық"]]);
});

test("type column and given category are respected when valid", () => {
  const result = parseCsvImport("Дата;Описание;Сумма;Тип;Категория\n05.11.2026;Кино;7900;Расход;Ойын-сауық\n06.11.2026;Что-то;1000;Приход;Көлік\n");
  assert.deepEqual(result.rows.map(r => [r.type, r.category]), [["expense", "Ойын-сауық"], ["income", "Басқа"]]);
});

test("bad lines are skipped with a reason, good ones stay", () => {
  const result = parseCsvImport("Дата;Описание;Сумма\n05.11.2026;Ok;100\nвчера;Bad date;100\n06.11.2026;;100\n07.11.2026;No sum;abc\n08.11.2026;Zero;0\n");
  assert.equal(result.rows.length, 1);
  assert.deepEqual(result.skipped, [{ line: 3, reason: "күні танылмады" }, { line: 4, reason: "атауы бос" }, { line: 5, reason: "сома танылмады" }, { line: 6, reason: "сома танылмады" }]);
});

test("unknown headers and empty files give a clear error", () => {
  assert.match(parseCsvImport("a;b;c\n1;2;3").error ?? "", /Бағандар танылмады/);
  assert.equal(parseCsvImport("").error, "Файл бос");
  assert.equal(parseCsvImport("\n\n").error, "Файл бос");
});
