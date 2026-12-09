import test from "node:test";
import assert from "node:assert/strict";
import {
  csvCell,
  idParam,
  optionalText,
  paginationParams,
  reportRange,
  requiredText,
  validDate,
  validIsoDate,
} from "../src/lib/request-data.js";

test("report ranges include the full end date and reject invalid dates", () => {
  const range = reportRange({ from: "2026-03-01", to: "2026-03-31" });
  assert.equal(range.from.toISOString(), "2026-03-01T00:00:00.000Z");
  assert.equal(range.to.toISOString(), "2026-03-31T23:59:59.999Z");
  assert.throws(() => reportRange({ from: "2026-02-31" }), /valid date range/);
  assert.throws(() => reportRange({ from: ["2026-03-01"] }), /valid date range/);
  assert.throws(() => reportRange({ from: "2026-04-01", to: "2026-03-31" }), /valid date range/);
});

test("CSV cells quote values and neutralize formula prefixes after whitespace", () => {
  assert.equal(csvCell('Normal, "text"'), '"Normal, ""text"""');
  assert.equal(csvCell("=1+1"), "\"'=1+1\"");
  assert.equal(csvCell("  =1+1"), "\"'  =1+1\"");
  assert.equal(csvCell("Normal text"), '"Normal text"');
});

test("requiredText and optionalText validate types, trimming, and length limits", () => {
  assert.equal(requiredText("  Jane Doe  ", "Full name"), "Jane Doe");
  assert.throws(() => requiredText("", "Full name"), /required/);
  assert.throws(() => requiredText(123, "Full name"), /required/);
  assert.throws(() => requiredText("x".repeat(201), "Full name"), /at most 200/);

  assert.equal(optionalText(undefined, "Notes"), null);
  assert.equal(optionalText("   ", "Notes"), null);
  assert.equal(optionalText("  Hospital transfer  ", "Referring"), "Hospital transfer");
  assert.throws(() => optionalText({ bad: true }, "Notes"), /must be text/);
  assert.throws(() => optionalText("x".repeat(501), "Cause"), /at most 500/);
});

test("validDate, validIsoDate, idParam, and paginationParams validate inputs", () => {
  assert.equal(validDate("2026-03-15", "Date").toISOString(), "2026-03-15T00:00:00.000Z");
  assert.throws(() => validDate(null, "Date"), /valid date/);
  assert.throws(() => validDate(12345, "Date"), /valid date/);
  assert.throws(() => validDate("not-a-date", "Date"), /valid date/);

  assert.equal(validIsoDate("2026-02-28"), true);
  assert.equal(validIsoDate("2026-02-30"), false);
  assert.equal(validIsoDate("2026-2-8"), false);

  assert.equal(idParam("42"), 42);
  assert.throws(() => idParam("0"), /Invalid record ID/);
  assert.throws(() => idParam("-5"), /Invalid record ID/);
  assert.throws(() => idParam("abc"), /Invalid record ID/);

  assert.deepEqual(paginationParams({}), { limit: 300, offset: 0 });
  assert.deepEqual(paginationParams({ limit: "9999", offset: "50" }), { limit: 500, offset: 50 });
  assert.deepEqual(paginationParams({ limit: "-1", offset: "bad" }), { limit: 300, offset: 0 });
});
