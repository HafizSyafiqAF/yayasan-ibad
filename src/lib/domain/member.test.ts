import assert from "node:assert/strict";
import {
  calculateMemberAge,
  formatShortDateId,
  MemberInputSchema,
} from "./member";

// 1. Exact age calculation
const ref = new Date(2026, 11, 27); // 27 Dec 2026
assert.equal(calculateMemberAge("1944-05-15", "almarhum", ref), "Alm.");
assert.equal(calculateMemberAge("1945-02-05", "aktif", ref), "81");
assert.equal(calculateMemberAge("1993-12-27", "gabung_kk", ref), "33", "exact birthday");
assert.equal(calculateMemberAge("1993-12-28", "gabung_kk", ref), "32", "day before birthday");
assert.equal(calculateMemberAge("2020-08-14", "anak", ref), "6");
assert.equal(calculateMemberAge(null, "aktif", ref), "-");
assert.equal(calculateMemberAge("bad-date", "aktif", ref), "-");

// 2. Date formatting
assert.equal(formatShortDateId("2026-10-18"), "18 Okt 2026");
assert.equal(formatShortDateId(null), "-");

// 3. Zod validation guardrails
const valid = MemberInputSchema.safeParse({
  branch_id: "11111111-1111-4111-8111-111111111111",
  generation: "II",
  full_name: "  Fulan Ahmad  ",
  status: "aktif",
  birth_date: "2000-05-10",
  death_date: "",
  paired_with_member_id: "",
});
assert.equal(valid.success, true);
if (valid.success) {
  assert.equal(valid.data.full_name, "Fulan Ahmad");
  assert.equal(valid.data.death_date, null);
  assert.equal(valid.data.paired_with_member_id, null);
}

const invalid = MemberInputSchema.safeParse({
  branch_id: "not-a-uuid",
  generation: "V",
  full_name: "A",
  status: "unknown",
});
assert.equal(invalid.success, false);

const impossibleDate = MemberInputSchema.safeParse({
  branch_id: "11111111-1111-4111-8111-111111111111",
  generation: "II",
  full_name: "Fulan Ahmad",
  status: "aktif",
  birth_date: "2026-02-31",
});
assert.equal(impossibleDate.success, false, "impossible calendar date must fail");

const deathBeforeBirth = MemberInputSchema.safeParse({
  branch_id: "11111111-1111-4111-8111-111111111111",
  generation: "I",
  full_name: "Fulan Ahmad",
  status: "almarhum",
  birth_date: "1970-05-10",
  death_date: "1969-01-01",
});
assert.equal(deathBeforeBirth.success, false, "death date before birth date must fail");

console.log("member domain self-check passed (all assertions OK)");
