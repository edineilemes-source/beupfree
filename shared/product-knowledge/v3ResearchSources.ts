/** Source discovery only. A link supplied by a feed is not verified model evidence.
 * No network access, no paid APIs, no implicit admission or identity merge.
 * Explicit official domains for the initial pilot; unknown brands remain queued.
 */
export const V3_OFFICIAL_SOURCE_DOMAINS:Readonly<Record<string,readonly string[]>>={
 "Olympikus":["olympikus.com.br"],"Fila":["fila.com.br"],"Nike":["nike.com.br","nike.com"],
 "Adidas":["adidas.com.br","adidas.com"],"Asics":["asics.com"],"Mizuno":["mizuno.com.br"],
 "Puma":["puma.com"],"New Balance":["newbalance.com.br","newbalance.com"],
 "On":["on.com"],"Reebok":["reebok.com"]
};
export type V3SourceLead={url:string;kind:"OFFICIAL_DOMAIN_FEED_LINK_UNVERIFIED";source:"AWIN_MERCHANT_DEEP_LINK"};
export function officialSourceLead(brand:string,rawUrl:unknown):V3SourceLead|null{
 if(typeof rawUrl!=="string"||rawUrl.length>2048)return null;
 const domains=Object.hasOwn(V3_OFFICIAL_SOURCE_DOMAINS,brand)?V3_OFFICIAL_SOURCE_DOMAINS[brand]:[];
 try{
  const u=new URL(rawUrl);
  if(u.protocol!=="https:"||u.username||u.password||u.port||u.pathname==="/"||!domains.some(d=>u.hostname===d||u.hostname.endsWith("."+d)))return null;
  // Never export tracking parameters, signed links, affiliate redirects or fragments.
  if(/\/(?:checkout|account|login|redirect|order|cart)(?:\/|$)/i.test(u.pathname))return null;
  u.search="";u.hash="";
  return {url:u.href,kind:"OFFICIAL_DOMAIN_FEED_LINK_UNVERIFIED",source:"AWIN_MERCHANT_DEEP_LINK"};
 }catch{return null;}
}
export function researchQueries(brand:string,expression:string){
 const clean=expression.replace(/[\u0000-\u001f\u007f"]/g," ").replace(/\s+/g," ").trim().slice(0,200);
 if(!clean)return [];
 const domains=Object.hasOwn(V3_OFFICIAL_SOURCE_DOMAINS,brand)?V3_OFFICIAL_SOURCE_DOMAINS[brand]:[];
 return domains.length?domains.map(domain=>({query: '"'+clean+'" site:'+domain,domain})):
 [{query:'"'+clean+'" site oficial fabricante',domain:null}];
}
