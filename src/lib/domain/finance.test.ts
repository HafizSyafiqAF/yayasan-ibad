import assert from "node:assert/strict";
import {
  computeYearlyLedger,
  ExpenseInputSchema,
  formatRupiah,
  parseRupiahInput,
  ReceiptPathSchema,
} from "./finance";

// 1. Currency formatting & parsing
assert.equal(formatRupiah(49041700), "Rp 49.041.700");
assert.equal(formatRupiah(-500000), "(Rp 500.000)");
assert.equal(formatRupiah(0), "Rp 0");
assert.equal(parseRupiahInput("Rp 2.250.000"), 2250000);
assert.equal(parseRupiahInput("abc"), 0);

// 2. Receipt path traversal defense
assert.equal(
  ReceiptPathSchema.safeParse(
    "expenses/2026/11111111-1111-4111-8111-111111111111.jpg"
  ).success,
  true
);
assert.equal(
  ReceiptPathSchema.safeParse("../secret/file.jpg").success,
  false,
  "path traversal must fail"
);
assert.equal(
  ReceiptPathSchema.safeParse(
    "expenses/2026/11111111-1111-4111-8111-111111111111.svg"
  ).success,
  false,
  "svg upload path must fail"
);

// 3. Expense validation
assert.equal(
  ExpenseInputSchema.safeParse({
    expense_date: "2026-02-31",
    category_id: "11111111-1111-4111-8111-111111111111",
    amount: 500000,
    recipient: "Fulan",
  }).success,
  false,
  "impossible date must fail"
);
assert.equal(
  ExpenseInputSchema.safeParse({
    expense_date: "2026-10-18",
    category_id: "11111111-1111-4111-8111-111111111111",
    amount: 0,
    recipient: "Fulan",
  }).success,
  false,
  "zero expense amount must fail"
);

// 4. Ledger calculation matches 2026 exact reconciliation
const overrides2026 = new Map([
  [1, { historical_amount: 2225000, use_override: true }],
  [2, { historical_amount: 2215000, use_override: true }],
  [3, { historical_amount: 2215000, use_override: true }],
  [4, { historical_amount: 2215000, use_override: true }],
  [5, { historical_amount: 2215000, use_override: true }],
  [6, { historical_amount: 2215000, use_override: true }],
  [7, { historical_amount: 2215000, use_override: true }],
  [8, { historical_amount: 2215000, use_override: true }],
  [9, { historical_amount: 2215000, use_override: true }],
  [10, { historical_amount: 2215000, use_override: true }],
  [11, { historical_amount: 2315000, use_override: true }],
]);
const expenses2026 = new Map([
  [1, 500000],
  [3, 2500000],
  [4, 1000000],
  [5, 500000],
  [6, 1000000],
  [7, 1000000],
  [8, 1000000],
  [10, 1500000],
]);
const ledger2026 = computeYearlyLedger({
  year: 2026,
  openingBalance: 33566700,
  detailIncomeByMonth: new Map(),
  overrideByMonth: overrides2026,
  expenseByMonth: expenses2026,
});
assert.equal(ledger2026.totalIncome, 24475000);
assert.equal(ledger2026.totalExpense, 9000000);
assert.equal(ledger2026.netChange, 15475000);
assert.equal(ledger2026.closingBalance, 49041700);
assert.equal(ledger2026.months[11].hasActivity, false, "Dec 2026 has no activity yet");

// 5. Partial detail backfill must NOT distort Balance while use_override=true
const ledgerPartial = computeYearlyLedger({
  year: 2026,
  openingBalance: 33566700,
  detailIncomeByMonth: new Map([[1, 800000]]),
  overrideByMonth: overrides2026,
  expenseByMonth: expenses2026,
});
assert.equal(ledgerPartial.months[0].income, 2225000, "active override stays intact during partial backfill");
assert.equal(ledgerPartial.months[0].detailIncome, 800000);
assert.equal(ledgerPartial.months[0].incomeSource, "historical");
assert.equal(ledgerPartial.closingBalance, 49041700);

console.log("finance domain self-check passed (all assertions OK)");
