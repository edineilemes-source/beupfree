/** Immutable raw price replay contract. This is pure planning, not permission to write.
 * All non-price fields, including stock and validity, must remain byte-equivalent.
 * The source timestamp may be recorded verbatim but never proves catalog freshness.
 */
import {createHash} from "node:crypto";
import type {NormalizedAwinItem} from "./types";
export const RAW_PRICE_FIELDS=["search_price","store_price","product_price_old","saving","savings_percent","last_updated"] as const;
type PriceField=typeof RAW_PRICE_FIELDS[number];
const allowed=new Set<string>(RAW_PRICE_FIELDS);
const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
function entries(raw:Record<string,string>){return Object.keys(raw).sort().map(k=>[k,raw[k]] as const);}
export function rawPriceContentHash(raw:Record<string,string>){return digest(entries(raw).map(([k,v])=>k+"\0"+v).join("\0"));}
export function nonPriceFingerprint(raw:Record<string,string>){return digest(JSON.stringify(entries(raw).filter(([k])=>!allowed.has(k))));}
export type RawPriceReplay={identityHash:string;expectedContentHash:string;nextContentHash:string;nonPriceFingerprint:string;fields:Record<PriceField,string|null>};
export function prepareRawPriceReplay(previous:{identityHash:string;contentHash:string;nonPriceFingerprint:string;verifiedStoredHash:boolean},next:NormalizedAwinItem):RawPriceReplay|null{
 if(!previous.verifiedStoredHash||previous.identityHash!==next.raw.identityHash||previous.nonPriceFingerprint!==nonPriceFingerprint(next.raw.payload)||previous.contentHash===next.raw.contentHash)return null;
 const fields=Object.fromEntries(RAW_PRICE_FIELDS.map(k=>[k,Object.hasOwn(next.raw.payload,k)?next.raw.payload[k]:null])) as RawPriceReplay["fields"];
 return {identityHash:previous.identityHash,expectedContentHash:previous.contentHash,nextContentHash:next.raw.contentHash,nonPriceFingerprint:previous.nonPriceFingerprint,fields};
}
export function verifyRawPriceReplay(current:Record<string,string>,identityHash:string,storedContentHash:string,replay:RawPriceReplay){
 if(identityHash!==replay.identityHash||storedContentHash!==replay.expectedContentHash||rawPriceContentHash(current)!==storedContentHash||nonPriceFingerprint(current)!==replay.nonPriceFingerprint)throw Error("PRICE_REPLAY_STALE_BASELINE");
 if(Object.keys(replay.fields).length!==RAW_PRICE_FIELDS.length||RAW_PRICE_FIELDS.some(k=>!Object.hasOwn(replay.fields,k)||(replay.fields[k]!==null&&typeof replay.fields[k]!=="string")))throw Error("PRICE_REPLAY_FIELDS_INVALID");
 const next={...current};
 for(const k of RAW_PRICE_FIELDS){const v=replay.fields[k];if(v===null)delete next[k];else next[k]=v;}
 if(nonPriceFingerprint(next)!==replay.nonPriceFingerprint||rawPriceContentHash(next)!==replay.nextContentHash)throw Error("PRICE_REPLAY_CONTENT_MISMATCH");
 return next;
}
