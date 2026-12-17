import pg from "pg";
import {createHash} from "node:crypto";
import {readVariantPrices} from "../server/catalogComparison/source";
import {appendPriceBatch,buildPriceBatch} from "../server/priceHistory/ledger";
/** Explicit preview baseline only. Production publishers must append from
 * verified immutable batch manifests. Never enable as a web startup job. */
async function main(){
 if(process.argv.length!==3||process.argv[2]!=="--capture-private-preview"||process.env.CODESPACES!=="true")throw Error("PRICE_HISTORY_EXPLICIT_SCOPE");
 const a=new URL(process.env.AWIN_CURATOR_DATABASE_URL??""),b=new URL(process.env.UPPULSE_RAKUTEN_PREVIEW_DATABASE_URL??""),h=new URL(process.env.UPPULSE_PRICE_HISTORY_DATABASE_URL??"");
 if(a.protocol!=="postgresql:"||a.hostname!=="127.0.0.1"||a.port!=="5436"||a.pathname!=="/uppulse_catalog"||
 b.protocol!=="postgresql:"||b.hostname!=="127.0.0.1"||b.port!=="5437"||b.pathname!=="/uppulse_rakuten_catalog_preview"||b.username!=="uppulse_rakuten_preview_writer"||
 h.protocol!=="postgresql:"||h.hostname!=="127.0.0.1"||h.port!=="5438"||h.pathname!=="/uppulse_price_history"||h.username!=="uppulse_history_writer")throw Error("PRICE_HISTORY_DATABASE_SCOPE");
 const read=(u:URL)=>new pg.Pool({connectionString:u.href,max:1,options:"-c default_transaction_read_only=on -c statement_timeout=120000"});
 const awin=read(a),net=read(b),history=new pg.Pool({connectionString:h.href,max:1,options:"-c statement_timeout=120000 -c lock_timeout=5000"});
 try{
  const observedAt=new Date().toISOString();
  // Sequential reads constrain memory/CPU on the small Codespace. All rows
  // are observed from current approved preview snapshots, not fresh feed fetches.
  const sources=[await readVariantPrices(awin,observedAt),await readVariantPrices(net,observedAt)];
  if(sources.some(s=>!s.observations.length))throw Error("PRICE_HISTORY_EMPTY_SOURCE");
  const reports=sources.map((s,i)=>{
   const origin=i===0?"awin-preview":"rakuten-preview";
   const manifestSha=createHash("sha256").update(JSON.stringify([origin,observedAt,s.observations])).digest("hex");
   return {origin,sourceRows:s.sourceRows,rejected:s.rejected,batch:buildPriceBatch({manifestSha,observedAt,rows:s.observations})};
  });
  const client=await history.connect();
  try{
   await client.query("BEGIN");
   const identity=(await client.query("SELECT current_user AS role,current_database() AS db,rolsuper FROM pg_roles WHERE rolname=current_user")).rows[0];
   if(identity?.role!=="uppulse_history_writer"||identity?.db!=="uppulse_price_history"||identity?.rolsuper!==false)throw Error("PRICE_HISTORY_DESTINATION_IDENTITY");
   const persisted=[];
   for(const r of reports){
    const result=await appendPriceBatch({query:(sql,params)=>client.query(sql,params)},r.batch);
    persisted.push({origin:r.origin,sourceRows:r.sourceRows,rejected:r.rejected,observations:r.batch.rows.length,...result});
   }
   await client.query("COMMIT");
   console.log(JSON.stringify({status:"PRIVATE_HISTORY_CAPTURED",observedAt,persisted,sourceDbWrites:0,published:0}));
  }catch(error){await client.query("ROLLBACK");throw error}finally{client.release()}
 }finally{await Promise.all([awin.end(),net.end(),history.end()])}
}
main().catch(()=>{console.error("PRIVATE_HISTORY_CAPTURE_BLOCKED");process.exitCode=1});
