import test from "node:test";
import assert from "node:assert/strict";
import { buildOperationalReportPdf } from "../src/lib/report-pdf.js";
import { buildDeceasedRegisterPdf, buildSingleDeceasedPdf } from "../src/lib/records-pdf.js";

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

test("builds a downloadable PDF for a single deceased member", async () => {
  const pdf = await buildSingleDeceasedPdf({
    facilityName: "Selack Mortuary",
    generatedBy: "Administrator",
    generatedAt: new Date("2026-12-10T15:30:00Z"),
    record: {
      mortuaryId: "MD-2026-0001",
      fullName: "Example Member",
      gender: "Female",
      age: 64,
      dateOfDeath: "2026-12-09",
      admissionAt: new Date("2026-12-09T10:00:00Z"),
      causeOfDeath: "Natural causes",
      referringInstitution: "City Hospital",
      nextOfKinName: "Jane Doe",
      nextOfKinContact: "+1 555-0100",
      receivedBy: "Administrator",
      status: "Stored",
      daysInCare: 2,
      notes: "Single member PDF test",
      createdAt: new Date("2026-12-09T10:00:00Z"),
      updatedAt: new Date("2026-12-09T10:00:00Z"),
    },
    assignments: [{
      category: "VIP",
      assignedBy: "Administrator",
      assignedAt: new Date("2026-12-09T10:05:00Z"),
      releasedAt: null,
    }],
    releases: [],
  });

  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.length > 500);
  assert.ok(pdf.toString("latin1").includes("%%EOF"));
});
