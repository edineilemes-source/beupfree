import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {ProductKnowledgeShadow} from "../shared/product-knowledge/shadow";

/** Historical identity cohort already versioned in this repository.
 * Real recorded titles; this test does not connect to the live catalog. */
test("V2 reads the historic Fila cross-store cohort as evidence, without inventing KR7 family", () => {
  const fixture = JSON.parse(readFileSync(
    new URL("../server/productIdentity/v15-real-regression-fixture.json", import.meta.url), "utf8"
  )) as {rows: Array<{name: string;brand: string;merchant: string}>;
         competitors: Array<{name: string;brand: string;merchant: string}>};
  const rows = [...fixture.rows, ...fixture.competitors];
  assert.equal(rows.length, 154);
  const shadow = new ProductKnowledgeShadow();
  for (const row of rows) {
    shadow.add({productName: row.name, sourceBrand: row.brand, source: row.merchant});
  }
  const result = shadow.report();
  assert.equal(result.scanned, 154);
  assert.equal(result.recognizedBrands.find(entry => entry.brand === "Fila")?.count, 154);
  assert.equal(result.candidateSignatures, 0);
  assert.equal(result.statuses.CANDIDATE, 0);
  assert.equal(result.statuses.PARTIAL, 0);
  assert.equal(result.statuses.UNRECOGNIZED + result.statuses.REVIEW, 154);
  assert.ok(result.statuses.REVIEW > 0, "Ambiguous catalog text must stay in REVIEW");
  assert.ok(result.unreviewedTokenHypotheses.some(entry => entry.value === "kr7"));
  assert.equal(result.multiSourceSignatureObservations, 0);
  assert.equal(result.proofOfSameProduct, false);
  assert.equal(result.changesToMaster, 0);
});
