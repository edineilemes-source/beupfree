import test from "node:test";
import assert from "node:assert/strict";
import {planMerchantPresence,type PresenceRow} from "./merchantPresence";
const merchant="17697",a="53075",b="53089",c="53091";
const r=(feed:string,awId:string,merchantSku:string):PresenceRow=>({merchant,feed,awId,merchantSku});
const baseline=[r(a,"A","a"),r(a,"B","b"),r(a,"C","c"),r(a,"D","d"),r(b,"E","e"),r(c,"","f")];
const incoming=[r(a,"A","a"),r(b,"B","b"),r(a,"C","c"),r(c,"C","c"),r(b,"D","different"),r(c,"unrelated","unrelated")];
const sources=[{merchant,feed:a,count:2},{merchant,feed:b,count:2},{merchant,feed:c,count:2}];
test("complete merchant feed set distinguishes migration, duplicates, conflicts and absence",async()=>{
 const x=await planMerchantPresence(merchant,sources,baseline,incoming);
 assert.deepEqual(x.counts,{presentSameFeed:1,presentOtherFeed:1,presentMultipleFeeds:1,identifierConflict:1,insufficientIdentity:1,absentFromAllVerifiedFeeds:1});
 assert.equal(x.automaticDeactivationAllowed,false);assert.equal(x.catalogWrites,0);
});
test("never infer absence from incomplete, wrong source or duplicate baseline",async()=>{
 await assert.rejects(planMerchantPresence(merchant,sources,baseline,incoming.slice(0,-1)),/COUNT_MISMATCH/);
 await assert.rejects(planMerchantPresence(merchant,sources,baseline,[...incoming,{...r(a,"x","x"),merchant:"99999"}]),/ROW_SCOPE_INVALID/);
 await assert.rejects(planMerchantPresence(merchant,sources,[...baseline,baseline[0]],incoming),/BASELINE_AMBIGUOUS/);
 await assert.rejects(planMerchantPresence(merchant,[...sources,sources[0]],baseline,incoming),/SCOPE_INVALID/);
});
test("merchant SKU conflict prevents absence even when AWIN ID changed",async()=>{
 const x=await planMerchantPresence(merchant,[{merchant,feed:a,count:1}],[r(a,"old","sku")],[r(a,"new","sku")]);
 assert.equal(x.counts.identifierConflict,1);assert.equal(x.counts.absentFromAllVerifiedFeeds,0);
});
