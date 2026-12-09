import test from "node:test";
import assert from "node:assert/strict";
import { buildOperationalReportPdf } from "../src/lib/report-pdf.js";
import { buildDeceasedRegisterPdf } from "../src/lib/records-pdf.js";

test("builds a downloadable PDF report with no admissions", async () => {
  const pdf = await buildOperationalReportPdf({
    facilityName: "Selack Mortuary",
    generatedBy: "Administrator",
    generatedAt: new Date("2026-12-08T10:00:00Z"),
    from: new Date("2026-12-01T00:00:00Z"),
    to: new Date("2026-12-08T23:59:59Z"),
    totals: {
      admissions: 0,
      stored: 0,
      released: 0,
      vipAssignments: 0,
      standardAssignments: 0,
      completedReleases: 0,
    },
    records: [],
  });

  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.length > 500);
  assert.ok(pdf.toString("latin1").includes("%%EOF"));
});

test("builds a PDF containing admission rows", async () => {
  const pdf = await buildOperationalReportPdf({
    facilityName: "Selack Mortuary",
    generatedBy: "Administrator",
    generatedAt: new Date("2026-12-08T10:00:00Z"),
    from: new Date("2026-12-01T00:00:00Z"),
    to: new Date("2026-12-08T23:59:59Z"),
    totals: {
      admissions: 1,
      stored: 1,
      released: 0,
      vipAssignments: 1,
      standardAssignments: 0,
      completedReleases: 0,
    },
    records: [{
      mortuaryId: "MD-2026-0001",
      fullName: "Example Record",
      gender: "Unknown",
      age: null,
      dateOfDeath: "2026-12-07",
      admissionAt: new Date("2026-12-08T08:30:00Z"),
      status: "Stored",
    }],
  });

  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.toString("latin1").includes("%%EOF"));
});

test("builds a downloadable complete-register PDF after records are entered", async () => {
  const pdf = await buildDeceasedRegisterPdf({
    facilityName: "Selack Mortuary",
    generatedBy: "Administrator",
    generatedAt: new Date("2026-12-08T10:00:00Z"),
    records: [{
      mortuaryId: "MD-2026-0001",
      fullName: "Example Record",
      gender: "Unknown",
      age: null,
      dateOfDeath: "2026-12-07",
      admissionAt: new Date("2026-12-08T08:30:00Z"),
      causeOfDeath: null,
      broughtBy: "Example Contact",
      referringInstitution: null,
      receivedBy: "Administrator",
      notes: "Register PDF test record",
      status: "Stored",
      createdAt: new Date("2026-12-08T08:30:00Z"),
      updatedAt: new Date("2026-12-08T08:30:00Z"),
    }],
  });

  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.length > 500);
  assert.ok(pdf.toString("latin1").includes("%%EOF"));
});
