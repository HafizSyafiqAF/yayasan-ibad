import assert from "node:assert/strict";
import {
  formatAxisCompact,
  projectPortalExpenseItem,
  projectPortalMonthlyRow,
  selectPortalDisplayYear,
} from "./portal";

function run() {
  const years = [
    { year: 2024, is_closed: true },
    { year: 2025, is_closed: true },
    { year: 2026, is_closed: false },
    { year: 2027, is_closed: false },
  ];

  // Default picks current calendar year when it exists and is open
  assert.equal(
    selectPortalDisplayYear({ fiscalYears: years, currentYear: 2026 }),
    2026
  );
  assert.equal(
    selectPortalDisplayYear({ fiscalYears: years, currentYear: 2027 }),
    2027
  );

  // Explicit valid requested year wins
  assert.equal(
    selectPortalDisplayYear({
      fiscalYears: years,
      requestedYear: 2024,
      currentYear: 2026,
    }),
    2024
  );

  // Non-existent requested year: strict mode returns null (API 404), non-strict falls back
  assert.equal(
    selectPortalDisplayYear({
      fiscalYears: years,
      requestedYear: 2020,
      currentYear: 2026,
      strictRequestedYear: true,
    }),
    null
  );
  assert.equal(
    selectPortalDisplayYear({
      fiscalYears: years,
      requestedYear: 2020,
      currentYear: 2026,
      strictRequestedYear: false,
    }),
    2026
  );

  // When current calendar year is not in DB yet, pick first open year
  assert.equal(
    selectPortalDisplayYear({ fiscalYears: years, currentYear: 2028 }),
    2026
  );

  // When all years are closed, pick latest year
  assert.equal(
    selectPortalDisplayYear({
      fiscalYears: [
        { year: 2024, is_closed: true },
        { year: 2025, is_closed: true },
      ],
      currentYear: 2026,
    }),
    2025
  );

  // Privacy invariant: projectPortalMonthlyRow strips internal fields
  const monthlyProjected = projectPortalMonthlyRow(
    {
      month: 11,
      monthLabel: "Nov-26",
      openingBalance: 47_541_700,
      income: 2_500_000,
      detailIncome: 0,
      historicalIncome: 2_500_000,
      incomeSource: "historical",
      expense: 1_000_000,
      closingBalance: 49_041_700,
      hasActivity: true,
    },
    ["Dana Sehat"]
  );
  assert.equal("detailIncome" in monthlyProjected, false);
  assert.equal("historicalIncome" in monthlyProjected, false);
  assert.equal("incomeSource" in monthlyProjected, false);
  assert.equal(monthlyProjected.expenseSummary, "Pengeluaran Dana Sehat");

  // Privacy invariant: projectPortalExpenseItem strips receipt_path & created_by
  const expPrivate = projectPortalExpenseItem(
    {
      id: "11111111-1111-4111-8111-111111111111",
      expense_date: "2026-06-15",
      month: 6,
      amount: 1_500_000,
      recipient: "Ibu X",
      description: "Bantuan rawat inap",
      receipt_path: "expenses/2026/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.jpg",
      is_receipt_public: false,
      is_historical_recap: false,
      created_by: "admin-user-uuid",
    },
    "Dana Sehat"
  );
  assert.equal("receipt_path" in expPrivate, false);
  assert.equal("created_by" in expPrivate, false);
  assert.equal(expPrivate.has_public_receipt, false);

  const expPublic = projectPortalExpenseItem(
    {
      id: "22222222-2222-4222-8222-222222222222",
      expense_date: "2026-07-01",
      month: 7,
      amount: 500_000,
      recipient: "Anak Yatim",
      description: "Santunan",
      receipt_path: "expenses/2026/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.pdf",
      is_receipt_public: true,
      is_historical_recap: false,
    },
    "Dana Sosial"
  );
  assert.equal("receipt_path" in expPublic, false);
  assert.equal(expPublic.has_public_receipt, true);

  // Compact axis formatting strips trailing ",0"
  assert.equal(formatAxisCompact(0), "0");
  assert.equal(formatAxisCompact(49_041_700), "49 jt");
  assert.equal(formatAxisCompact(15_206_700), "15,2 jt");
  assert.equal(formatAxisCompact(500_000), "500 rb");
  assert.equal(formatAxisCompact(-2_500_000), "-2,5 jt");

  console.log("portal.test.ts: all assertions passed");
}

run();
