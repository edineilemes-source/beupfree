import assert from "node:assert/strict";
import test from "node:test";
import {ProductKnowledgeShadow} from "./shadow";
import {PRODUCT_KNOWLEDGE_VERSION} from "./vocabulary";

test("different merchant titles become proposals but never a confirmed Master merge", () => {
  const audit = new ProductKnowledgeShadow();
  audit.add({productName: "Tênis Nike Precision 8 Low Preto Tamanho 40", sourceBrand: "Nike", source: "feed-A"});
  audit.add({productName: "Precision 8 Low Black - Nike 40 BR", sourceBrand: "Nike", source: "feed-B"});
  audit.add({productName: "Tênis Nike Precision 8 Mid Preto Tam 40", source: "feed-B"});
  const report = audit.report();
  assert.equal(report.mode, "READ_ONLY_SHADOW");
  assert.equal(report.vocabularyVersion, PRODUCT_KNOWLEDGE_VERSION);
  assert.equal(report.scanned, 3);
  assert.equal(report.statuses.CANDIDATE, 3);
  assert.equal(report.candidateSignatures, 2);
  assert.equal(report.multiSourceSignatureObservations, 1);
  assert.equal(report.repeatedSignatureExamples[0]?.records, 2);
  assert.equal(report.repeatedSignatureExamples[0]?.distinctSources, 2);
  assert.equal(report.proofOfSameProduct, false);
  assert.equal(report.merged, 0);
  assert.equal(report.published, 0);
  assert.equal(report.changesToMaster, 0);
});

test("conflicts remain visible and unknown families are only statistical hypotheses", () => {
  const audit = new ProductKnowledgeShadow();
  audit.add({productName: "Nike Precision 8 Low", sourceBrand: "Adidas"});
  audit.add({productName: "Tênis Adidas FuturePulse 12 Preto", sourceBrand: "Adidas"});
  audit.add({productName: "Tênis Adidas FuturePulse 13 Preto", sourceBrand: "Adidas"});
  audit.add({productName: ""});
  const report = audit.report();
  assert.equal(report.scanned, 4);
  assert.equal(report.emptyNames, 1);
  assert.equal(report.statuses.REVIEW, 1);
  assert.equal(report.statuses.UNRECOGNIZED, 2);
  assert.ok(report.warnings.some(x => x.value === "BRAND_CONFLICT_WITH_SOURCE" && x.count === 1));
  assert.ok(report.unreviewedTokenHypotheses.some(x => x.value === "futurepulse" && x.count === 2));
  assert.equal(report.candidateSignatures, 0);
  assert.equal(report.proofOfSameProduct, false);
});

test("no merchant or affiliate identifiers appear in statistical output", () => {
  const audit = new ProductKnowledgeShadow();
  audit.add({productName: "Nike Precision 8 Low", source: "specific-source-123", sourceBrand: "Nike"});
  audit.add({productName: "Nike Precision 8 Low", source: "second-private-source-123", sourceBrand: "Nike"});
  const output = JSON.stringify(audit.report());
  assert.ok(!output.includes("specific-source-123"));
  assert.ok(!output.includes("second-private-source-123"));
});
