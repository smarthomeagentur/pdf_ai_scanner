/**
 * Utility to normalize strings for robust comparison.
 */
function normalizeAlphaNum(str) {
  if (!str) return "";
  return String(str).toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Checks if a job has a matching duplicate in the existing jobs collection.
 */
function findDuplicatesForJob(job, allJobs = {}) {
  if (!job || job.duplicateDismissed) return [];
  const jobId = job.id;
  const sortedName = job.result || {};

  const normInvNum =
    sortedName.invoiceNumber &&
    sortedName.invoiceNumber !== "none" &&
    sortedName.invoiceNumber !== "-"
      ? normalizeAlphaNum(sortedName.invoiceNumber)
      : null;
  const normAmount = sortedName.invoiceAmmount || null;
  const normDate =
    sortedName.documentDate && sortedName.documentDate !== "unknown"
      ? sortedName.documentDate
      : null;
  const normFull = (sortedName.full || "").trim().toLowerCase();
  const normOrigName = (job.originalName || "").trim().toLowerCase();

  const duplicates = [];

  for (const otherId in allJobs) {
    if (otherId === jobId) continue;
    const j = allJobs[otherId];
    if (!j || j.isHidden) continue;
    const oRes = j.result || {};

    const otherInvNum =
      oRes.invoiceNumber &&
      oRes.invoiceNumber !== "none" &&
      oRes.invoiceNumber !== "-"
        ? normalizeAlphaNum(oRes.invoiceNumber)
        : null;
    const otherAmount = oRes.invoiceAmmount || null;
    const otherDate =
      oRes.documentDate && oRes.documentDate !== "unknown"
        ? oRes.documentDate
        : null;
    const otherFull = (oRes.full || "").trim().toLowerCase();
    const otherOrig = (j.originalName || "").trim().toLowerCase();

    // 1. Exact match by invoice number + amount
    if (
      normInvNum &&
      otherInvNum &&
      normInvNum.length >= 4 &&
      normInvNum === otherInvNum
    ) {
      if (normAmount && otherAmount && normAmount === otherAmount) {
        duplicates.push({ job: j, reason: "Gleiche Rechnungsnummer & Betrag" });
        continue;
      }
      if (normDate && otherDate && normDate === otherDate) {
        duplicates.push({ job: j, reason: "Gleiche Rechnungsnummer & Datum" });
        continue;
      }
    }

    // 2. Exact match by generated name
    if (normFull && otherFull && normFull === otherFull && normFull.length > 10) {
      duplicates.push({ job: j, reason: "Identischer generierter Dateiname" });
      continue;
    }

    // 3. Exact match by original filename
    if (
      normOrigName &&
      otherOrig &&
      normOrigName === otherOrig &&
      normOrigName.length > 5
    ) {
      duplicates.push({ job: j, reason: "Identischer Original-Dateiname" });
      continue;
    }
  }

  return duplicates;
}

/**
 * Returns detailed duplicate candidates with match reasons & scores for the Duplicate Compare Viewer.
 * Consistent with findDuplicatesForJob (never flags unrelated documents just by date).
 */
function getDetailedDuplicatesForJob(job, jobsList = []) {
  if (!job) return [];
  const res = job.result || {};
  const curInv =
    res.invoiceNumber && res.invoiceNumber !== "none" && res.invoiceNumber !== "-"
      ? normalizeAlphaNum(res.invoiceNumber)
      : null;
  const curAmount = res.invoiceAmmount || null;
  const curDate = res.documentDate && res.documentDate !== "unknown" && res.documentDate !== "-" ? res.documentDate : null;
  const curFull = (res.full || "").trim().toLowerCase();
  const curOrig = (job.originalName || "").trim().toLowerCase();

  const duplicates = [];

  for (const j of jobsList) {
    if (!j || j.id === job.id || j.isHidden) continue;
    const oRes = j.result || {};

    const jInv =
      oRes.invoiceNumber && oRes.invoiceNumber !== "none" && oRes.invoiceNumber !== "-"
        ? normalizeAlphaNum(oRes.invoiceNumber)
        : null;
    const jAmount = oRes.invoiceAmmount || null;
    const jDate = oRes.documentDate && oRes.documentDate !== "unknown" && oRes.documentDate !== "-" ? oRes.documentDate : null;
    const jFull = (oRes.full || "").trim().toLowerCase();
    const jOrig = (j.originalName || "").trim().toLowerCase();

    const sameInv = !!(curInv && jInv && curInv.length >= 4 && curInv === jInv);
    const sameAmount = !!(curAmount && jAmount && curAmount === jAmount);
    const sameDate = !!(curDate && jDate && curDate === jDate);
    const sameFull = !!(curFull && jFull && curFull === jFull && curFull.length > 10);
    const sameOrig = !!(curOrig && jOrig && curOrig === jOrig && curOrig.length > 5);
    const isLinkedRef = job.duplicateOf === j.id || j.duplicateOf === job.id;

    // Require strong match criteria (matching findDuplicatesForJob) or explicit linked reference
    const isStrongMatch =
      (sameInv && (sameAmount || sameDate)) ||
      sameFull ||
      sameOrig ||
      (sameAmount && sameDate) ||
      isLinkedRef;

    if (!isStrongMatch) continue;

    const reasons = [];
    let score = 0;
    if (sameInv) {
      reasons.push(`Gleiche Rechnungsnummer (${oRes.invoiceNumber})`);
      score += 10;
    }
    if (sameAmount) {
      reasons.push("Gleicher Betrag");
      score += 5;
    }
    if (sameDate) {
      reasons.push(`Gleiches Datum (${jDate})`);
      score += 3;
    }
    if (sameFull) {
      reasons.push("Identischer generierter Dateiname");
      score += 8;
    }
    if (sameOrig) {
      reasons.push("Identischer Original-Dateiname");
      score += 6;
    }
    if (reasons.length === 0 && isLinkedRef) {
      reasons.push(job.duplicateReason || "Als Duplikat verknüpft");
      score += 4;
    }

    duplicates.push({ job: j, matchReasons: reasons, score });
  }

  duplicates.sort((a, b) => b.score - a.score);
  return duplicates;
}

module.exports = {
  normalizeAlphaNum,
  findDuplicatesForJob,
  getDetailedDuplicatesForJob,
};
