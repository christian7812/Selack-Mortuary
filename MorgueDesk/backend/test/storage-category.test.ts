import test from "node:test";
import assert from "node:assert/strict";
import { isStorageCategory } from "../src/lib/storage-category.js";

test("accepts only the two supported storage categories", () => {
  assert.equal(isStorageCategory("VIP"), true);
  assert.equal(isStorageCategory("Standard"), true);
  assert.equal(isStorageCategory("standard"), false);
  assert.equal(isStorageCategory("Ward A"), false);
  assert.equal(isStorageCategory(undefined), false);
});
