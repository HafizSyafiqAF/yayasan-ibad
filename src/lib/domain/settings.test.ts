import assert from "node:assert/strict";
import {
  CategoryCreateSchema,
  CategoryUpdateSchema,
  ChangeFamilyPinSchema,
  FiscalYearCreateSchema,
  FoundationSettingsSchema,
  nextPinVersion,
} from "./settings";

function run() {
  // Foundation settings validation
  assert.equal(
    FoundationSettingsSchema.safeParse({
      foundation_name: "Yayasan Ibad el Rahman",
      chairperson_name: "Hj. Lisda Novita Zahara Lu'lu",
      treasurer_name: "Hj. Dani Rosdiani",
    }).success,
    true
  );
  assert.equal(
    FoundationSettingsSchema.safeParse({
      foundation_name: "A",
      chairperson_name: "Ketua",
      treasurer_name: "Bendahara",
    }).success,
    false
  );

  // PIN change validation
  assert.equal(
    ChangeFamilyPinSchema.safeParse({
      new_pin: "123456",
      confirm_pin: "123456",
      revoke_existing_sessions: true,
    }).success,
    true
  );
  assert.equal(
    ChangeFamilyPinSchema.safeParse({
      new_pin: "123456",
      confirm_pin: "654321",
      revoke_existing_sessions: true,
    }).success,
    false
  );
  assert.equal(
    ChangeFamilyPinSchema.safeParse({
      new_pin: "12ab56",
      confirm_pin: "12ab56",
    }).success,
    false
  );
  assert.equal(
    ChangeFamilyPinSchema.safeParse({
      new_pin: "12345",
      confirm_pin: "12345",
    }).success,
    false
  );

  // Category & fiscal year validation
  assert.equal(CategoryCreateSchema.safeParse({ name: "Dana Pendidikan" }).success, true);
  assert.equal(CategoryUpdateSchema.safeParse({}).success, false);
  assert.equal(CategoryUpdateSchema.safeParse({ is_active: false }).success, true);
  assert.equal(FiscalYearCreateSchema.safeParse({ year: 2028 }).success, true);
  assert.equal(FiscalYearCreateSchema.safeParse({ year: 1999 }).success, false);

  // PIN version increment
  assert.equal(nextPinVersion("1"), "2");
  assert.equal(nextPinVersion("9"), "10");
  assert.equal(nextPinVersion("invalid"), "2");

  console.log("settings.test.ts: all assertions passed");
}

run();
