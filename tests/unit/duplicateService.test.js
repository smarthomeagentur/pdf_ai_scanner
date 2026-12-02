const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeAlphaNum,
  findDuplicatesForJob,
  getDetailedDuplicatesForJob,
} = require("../../src/services/duplicateService");
const { sampleJob1, sampleJobDuplicate } = require("../helpers/mockData");

test("duplicateService - normalizeAlphaNum", async (t) => {
  await t.test("normalizes string to lowercase alphanumeric characters", () => {
    assert.equal(normalizeAlphaNum("RE-2026/01.A"), "re202601a");
    assert.equal(normalizeAlphaNum("  123-ABC_xyz  "), "123abcxyz");
  });

  await t.test("returns empty string for null, undefined or empty input", () => {
    assert.equal(normalizeAlphaNum(null), "");
    assert.equal(normalizeAlphaNum(undefined), "");
    assert.equal(normalizeAlphaNum(""), "");
  });
});

test("duplicateService - findDuplicatesForJob", async (t) => {
  await t.test("ignores comparison against the same job ID", () => {
    const allJobs = { [sampleJob1.id]: sampleJob1 };
    const duplicates = findDuplicatesForJob(sampleJob1, allJobs);
    assert.equal(duplicates.length, 0);
  });

  await t.test("returns empty array if job has duplicateDismissed set to true", () => {
    const dismissedJob = { ...sampleJobDuplicate, duplicateDismissed: true };
    const allJobs = { [sampleJob1.id]: sampleJob1 };
    const duplicates = findDuplicatesForJob(dismissedJob, allJobs);
    assert.equal(duplicates.length, 0);
  });

  await t.test("identifies duplicate by matching invoiceNumber and invoiceAmmount", () => {
    const allJobs = { [sampleJob1.id]: sampleJob1 };
    const duplicates = findDuplicatesForJob(sampleJobDuplicate, allJobs);
    assert.equal(duplicates.length, 1);
    assert.equal(duplicates[0].job.id, sampleJob1.id);
    assert.equal(duplicates[0].reason, "Gleiche Rechnungsnummer & Betrag");
  });

  await t.test("identifies duplicate by matching invoiceNumber and documentDate when amount differs", () => {
    const diffAmountJob = {
      ...sampleJobDuplicate,
      result: {
        ...sampleJobDuplicate.result,
        invoiceAmmount: 9999, // different amount
        full: "different generated filename 12345",
      },
      originalName: "completely_different_filename.pdf",
    };
    const allJobs = { [sampleJob1.id]: sampleJob1 };
    const duplicates = findDuplicatesForJob(diffAmountJob, allJobs);
    assert.equal(duplicates.length, 1);
    assert.equal(duplicates[0].reason, "Gleiche Rechnungsnummer & Datum");
  });

  await t.test("identifies duplicate by identical generated full name", () => {
    const matchingFullNameJob = {
      id: "job-full-name-match",
      originalName: "unique_orig.pdf",
      result: {
        invoiceNumber: "none",
        invoiceAmmount: null,
        full: sampleJob1.result.full,
      },
    };
    const allJobs = { [sampleJob1.id]: sampleJob1 };
    const duplicates = findDuplicatesForJob(matchingFullNameJob, allJobs);
    assert.equal(duplicates.length, 1);
    assert.equal(duplicates[0].reason, "Identischer generierter Dateiname");
  });

  await t.test("identifies duplicate by identical originalName when other fields are empty", () => {
    const matchingOrigNameJob = {
      id: "job-orig-match",
      originalName: sampleJob1.originalName,
      result: {
        invoiceNumber: "-",
        invoiceAmmount: null,
        documentDate: "unknown",
        full: "short",
      },
    };
    const allJobs = { [sampleJob1.id]: sampleJob1 };
    const duplicates = findDuplicatesForJob(matchingOrigNameJob, allJobs);
    assert.equal(duplicates.length, 1);
    assert.equal(duplicates[0].reason, "Identischer Original-Dateiname");
  });

  await t.test("ignores hidden/deleted jobs when searching duplicates", () => {
    const hiddenJob = { ...sampleJob1, isHidden: true };
    const allJobs = { [hiddenJob.id]: hiddenJob };
    const duplicates = findDuplicatesForJob(sampleJobDuplicate, allJobs);
    assert.equal(duplicates.length, 0);
  });
});

test("duplicateService - getDetailedDuplicatesForJob", async (t) => {
  await t.test("does not flag unrelated documents that only share the same date", () => {
    const sameDateOnly = {
      id: "job-same-date-only",
      originalName: "other_vendor_invoice.pdf",
      result: {
        invoiceNumber: "INV-999999",
        invoiceAmmount: 5500,
        documentDate: sampleJob1.result.documentDate,
        full: "2026-01-15 -Rechnungen- Other Vendor",
      },
    };
    const res = getDetailedDuplicatesForJob(sampleJob1, [sampleJob1, sameDateOnly]);
    assert.equal(res.length, 0);
  });

  await t.test("finds duplicates matched by generated full name or originalName and excludes hidden jobs", () => {
    const sameNameJob = {
      id: "job-same-name",
      originalName: "different_upload.pdf",
      result: {
        invoiceNumber: "none",
        invoiceAmmount: null,
        documentDate: "unknown",
        full: sampleJob1.result.full,
      },
    };
    const hiddenDup = { ...sampleJobDuplicate, isHidden: true };
    const res = getDetailedDuplicatesForJob(sampleJob1, [sampleJob1, sameNameJob, hiddenDup]);
    assert.equal(res.length, 1);
    assert.equal(res[0].job.id, "job-same-name");
    assert.ok(res[0].matchReasons.some((r) => r.includes("Identischer generierter Dateiname")));
  });
});
