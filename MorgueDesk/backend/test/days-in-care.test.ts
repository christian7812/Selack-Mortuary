import test from "node:test";
import assert from "node:assert/strict";
import { calculateDaysInCare } from "../src/lib/days-in-care.js";

test("counts from day 1 on admission and increments every 24 hours until collection", () => {
  assert.equal(calculateDaysInCare(new Date("2026-12-07T08:00:00Z"), new Date("2026-12-07T18:00:00Z")), 1);
  assert.equal(calculateDaysInCare(new Date("2026-12-07T23:00:00Z"), new Date("2026-12-08T00:01:00Z")), 1);
  assert.equal(calculateDaysInCare(new Date("2026-12-07T08:00:00Z"), new Date("2026-12-08T08:00:00Z")), 2);
  assert.equal(calculateDaysInCare(new Date("2026-12-07T10:00:00Z"), new Date("2026-12-10T09:00:00Z")), 3);
  assert.equal(calculateDaysInCare(new Date("2026-12-07T10:00:00Z"), new Date("2026-12-10T10:00:00Z")), 4);
});

test("rejects invalid or before-admission collection dates", () => {
  assert.throws(() => calculateDaysInCare(new Date("invalid"), new Date()));
  assert.throws(() => calculateDaysInCare(new Date("2026-12-08T10:00:00Z"), new Date("2026-12-07T10:00:00Z")));
});
