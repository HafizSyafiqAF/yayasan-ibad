import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { buildWhatsAppSummaryText } from "./whatsapp";
import {
  buildAdminExcelBuffer,
  buildPortalExcelBuffer,
} from "./workbooks";

async function run() {
  const balance = {
    year: 2026,
    foundationName: "Yayasan Ibad el Rahman",
    chairpersonName: "Hj. Lisda Novita Zahara Lu'lu",
    treasurerName: "Hj. Dani Rosdiani",
    openingBalance: 33_566_700,
    totalIncome: 24_475_000,
    totalExpense: 9_000_000,
    closingBalance: 49_041_700,
    months: Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const isNov = m === 11;
      return {
        month: m,
        monthLabel: `M${m}-26`,
        openingBalance: 33_566_700,
        income: isNov ? 24_475_000 : 0,
        expense: isNov ? 9_000_000 : 0,
        closingBalance: isNov ? 49_041_700 : 33_566_700,
        hasActivity: isNov,
        expenseSummary: isNov ? "Pengeluaran Dana Sehat" : "",
      };
    }),
  };

  const expenses = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      expense_date: "2026-11-10",
      month: 11,
      category_name: "Dana Sehat",
      amount: 9_000_000,
      recipient: "Keluarga B & C",
      description: "Bantuan pengobatan =rawat",
      has_public_receipt: false,
      is_historical_recap: false,
    },
  ];

  // 1. WhatsApp summary text checks (privacy & accuracy)
  const waText = buildWhatsAppSummaryText({
    ...balance,
    portalUrl: "https://yayasan.example.com",
  });
  assert.ok(waText.includes("Rp 49.041.700"));
  assert.ok(waText.includes("November 2026"));
  assert.ok(waText.includes("Hj. Dani Rosdiani"));
  assert.ok(!waText.includes("donatur_rahasia"));

  // 2. Portal Excel workbook (MUST have ONLY 2 sheets, NO In Infaq / Data Anggota)
  const portalBuf = buildPortalExcelBuffer({ balance, expenses });
  const portalWb = new ExcelJS.Workbook();
  await portalWb.xlsx.load(portalBuf as unknown as ArrayBuffer);
  const portalSheetNames = portalWb.worksheets.map((ws) => ws.name);
  assert.deepEqual(portalSheetNames, ["Balance Infaq", "Out Infaq"]);

  const balWs = portalWb.getWorksheet("Balance Infaq")!;
  assert.equal(balWs.getCell("C5").value, 33_566_700);
  const f5Val = balWs.getCell("F5").value as { formula?: string; result?: number };
  assert.equal(f5Val.formula, "C5+D5-E5");
  const totalIn = balWs.getCell("D17").value as { formula?: string; result?: number };
  assert.equal(totalIn.formula, "SUM(D5:D16)");
  assert.equal(totalIn.result, 24_475_000);

  // Verify special XML chars and potential formula-looking text stays plain string
  const expWs = portalWb.getWorksheet("Out Infaq")!;
  assert.equal(expWs.getCell("D5").value, "Keluarga B & C");
  assert.equal(expWs.getCell("E5").value, "Bantuan pengobatan =rawat");

  // 3. Admin Excel workbook (MUST have 4 sheets)
  const adminBuf = buildAdminExcelBuffer({
    balance,
    expenses,
    incomes: {
      year: 2026,
      members: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          member_number: 1,
          branch_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          branch_name: "Cabang 1",
          generation: "I",
          full_name: "H. Contoh Donatur",
          status: "aktif",
          birth_date: "1970-05-10",
          death_date: null,
          paired_with_member_id: null,
          paired_with_name: null,
          sort_order: 1,
          has_transactions: true,
        },
      ],
      incomes: [
        {
          member_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          month: 11,
          amount: 500_000,
        },
      ],
      overrides: [],
    },
  });
  const adminWb = new ExcelJS.Workbook();
  await adminWb.xlsx.load(adminBuf as unknown as ArrayBuffer);
  assert.deepEqual(
    adminWb.worksheets.map((ws) => ws.name),
    ["Balance Infaq", "In Infaq", "Out Infaq", "Data Anggota"]
  );
  const inWs = adminWb.getWorksheet("In Infaq")!;
  assert.equal(inWs.getCell("B5").value, "H. Contoh Donatur");
  assert.equal(inWs.getCell("N5").value, 500_000);

  console.log("export.test.ts: all assertions passed");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
