import assert from "node:assert/strict";
import { detectAllowedReceiptType } from "./receipt-magic";

// Valid JPEG
assert.deepEqual(
  detectAllowedReceiptType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])),
  { mime: "image/jpeg", ext: "jpg" }
);

// Valid PNG
assert.deepEqual(
  detectAllowedReceiptType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])),
  { mime: "image/png", ext: "png" }
);

// Valid WebP
assert.deepEqual(
  detectAllowedReceiptType(new TextEncoder().encode("RIFF0000WEBPextra")),
  { mime: "image/webp", ext: "webp" }
);

// Valid PDF
assert.deepEqual(
  detectAllowedReceiptType(new TextEncoder().encode("%PDF-1.7\n1 0 obj")),
  { mime: "application/pdf", ext: "pdf" }
);

// Blocked malicious uploads (SVG, HTML, EXE, truncated)
assert.equal(detectAllowedReceiptType(new TextEncoder().encode("<svg onload=alert(1)></svg>")), null);
assert.equal(detectAllowedReceiptType(new TextEncoder().encode("<!DOCTYPE html><script>")), null);
assert.equal(detectAllowedReceiptType(new Uint8Array([0x4d, 0x5a, 0x90, 0, 0, 0, 0, 0, 0, 0, 0, 0])), null);
assert.equal(detectAllowedReceiptType(new Uint8Array([0xff, 0xd8, 0xff])), null);

console.log("receipt-magic security self-check passed (all assertions OK)");
