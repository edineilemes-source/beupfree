import {inspectTracking} from "./adapter";
// Independent evidence supplied by the operator from Rakuten Publisher Dashboard,
// Netshoes MID 43984, product link type=2, 14 Dec 2026. Store only a SHA256 of
// the publisher identifier, never the dashboard HTML or raw account ID.
// The feed uses type=15; do not rewrite the original feed URLs.
export const NETSHOES_DASHBOARD_ACCOUNT_SHA256="c4d656f523e8348eb7f4fc9e8322bb5598587e6c8c84ad41f4533d048af4e4c5";
export const NETSHOES_DASHBOARD_PRODUCT_LINK_ID="439849999703593524462201";
export function checkNetshoesAccount(value:unknown){
 const audit=inspectTracking(typeof value==="string"?value:null,"43984");
 return {structureValid:audit.structureValid,accountMatches:audit.structureValid&&audit.accountFingerprint===NETSHOES_DASHBOARD_ACCOUNT_SHA256};
}
