import test from "node:test";
import assert from "node:assert/strict";
import { formatMortuaryId } from "../src/lib/mortuary-id.js";
test("formats year-based mortuary IDs with a padded sequence", () => {
  assert.equal(formatMortuaryId(2026, 1), "MD-2026-0001");
  assert.equal(formatMortuaryId(2026, 12004), "MD-2026-12004");
});
test("rejects invalid ID sequence values", () => {
  assert.throws(() => formatMortuaryId(1999, 1));
  assert.throws(() => formatMortuaryId(2026, 0));
  assert.throws(() => formatMortuaryId(2026, 1.5));
});
