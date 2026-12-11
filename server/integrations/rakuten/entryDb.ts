import pg from "pg";
import {createHash} from "node:crypto";
import {createReadStream,readFileSync,statSync} from "node:fs";
import {createInterface} from "node:readline";
import {join} from "node:path";
const hex=/^[a-f0-9]{64}$/;
export function validatePreproductionUrl(url:string){
 const u=new URL(url);
 if(!["postgres:","postgresql:"].includes(u.protocol)||u.pathname!=="/uppulse_preproduction"||u.username!=="uppulse_stage_writer"||!u.hostname||!u.port||u.port==="5436"||u.search||u.hash||!u.password)throw Error("ENTRY_PREPRODUCTION_URL_REQUIRED");
 return u;
}
export async function persistEntry(dir:string,url:string){
 validatePreproductionUrl(url);
 const mp=join(dir,"manifest.json"),fp=join(dir,"offers.jsonl");
 if(statSync(mp).size>1024*1024||statSync(fp).size>1024**3)throw Error("ENTRY_FILE_LIMIT");
 const m=JSON.parse(readFileSync(mp,"utf8"));
 if(m.status!=="ENTRY_PLAN_READY"||m.version!=="rakuten-entry-v1"||!hex.test(m.batchId)||!hex.test(m.offersHash)||!Number.isSafeInteger(m.rows)||m.rows<1||m.rows>200000||m.publicationAllowed!==false||m.affiliateAccountVerified!==false)throw Error("ENTRY_MANIFEST_INVALID");
 const client=new pg.Client({connectionString:url,connectionTimeoutMillis:10000,application_name:"uppulse-rakuten-stage-only"});
 await client.connect();
 let input:ReturnType<typeof createReadStream>|undefined;
 try{
  await client.query("BEGIN");await client.query("SET LOCAL statement_timeout='45s'");
  const guard=(await client.query("SELECT current_database() db,current_user usr,session_user session,rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls FROM pg_roles WHERE rolname=current_user")).rows[0];
  if(guard?.db!=="uppulse_preproduction"||guard.usr!=="uppulse_stage_writer"||guard.session!==guard.usr||[guard.rolsuper,guard.rolcreatedb,guard.rolcreaterole,guard.rolreplication,guard.rolbypassrls].some(x=>x!==false))throw Error("ENTRY_PREPRODUCTION_ROLE_REQUIRED");
  if((await client.query("SELECT to_regclass('public.products') IS NOT NULL AS live")).rows[0]?.live!==false)throw Error("ENTRY_COMMERCIAL_DATABASE_FORBIDDEN");
  const inserted=await client.query("INSERT INTO uppulse_stage.rakuten_batches(batch_id,offers_hash,row_count,manifest) VALUES($1,$2,$3,$4) ON CONFLICT(batch_id) DO NOTHING RETURNING batch_id",[m.batchId,m.offersHash,m.rows,m]);
  const fresh=inserted.rowCount===1;
  const prior=(await client.query("SELECT offers_hash,row_count FROM uppulse_stage.rakuten_batches WHERE batch_id=$1",[m.batchId])).rows[0];
  if(prior?.offers_hash!==m.offersHash||prior?.row_count!==m.rows)throw Error("ENTRY_BATCH_CONFLICT");
  const sha=createHash("sha256");input=createReadStream(fp);input.on("data",b=>sha.update(b));
  const lines=createInterface({input,crlfDelay:Infinity});let count=0;
  const ids=new Set<string>();let chunk:Array<{identity_key:string;payload:unknown}>=[];
  async function flush(){
   if(!chunk.length)return;
   const args=[m.batchId,JSON.stringify(chunk)];
   if(fresh)await client.query("INSERT INTO uppulse_stage.rakuten_offers(batch_id,identity_key,payload) SELECT $1,x.identity_key,x.payload FROM jsonb_to_recordset($2::jsonb) AS x(identity_key text,payload jsonb)",args);
   else {const matched=(await client.query("SELECT count(*)::int n FROM jsonb_to_recordset($2::jsonb) AS x(identity_key text,payload jsonb) JOIN uppulse_stage.rakuten_offers o ON o.batch_id=$1 AND o.identity_key=x.identity_key AND o.payload=x.payload",args)).rows[0]?.n;if(matched!==chunk.length)throw Error("ENTRY_REPLAY_PAYLOAD_MISMATCH");}
   chunk=[];
  }
  for await(const line of lines){
   if(!line||line.length>256*1024||++count>m.rows)throw Error("ENTRY_ROW_LIMIT");
   const row=JSON.parse(line);
   if(!hex.test(row.identityKey)||ids.has(row.identityKey)||row.provider!=="rakuten"||row.mid!=="43984"||row.sid!=="4787117"||row.status!=="STAGED_REVIEW"||row.publicationAllowed!==false||row.affiliateAccountVerified!==false||row.productMasterId!==null||row.size!==null)throw Error("ENTRY_PAYLOAD_INVALID");
   ids.add(row.identityKey);chunk.push({identity_key:row.identityKey,payload:row});if(chunk.length>=500)await flush();
  }
  await flush();
  if(count!==m.rows||sha.digest("hex")!==m.offersHash)throw Error("ENTRY_HASH_OR_COUNT_MISMATCH");
  const actual=Number((await client.query("SELECT count(*)::int n FROM uppulse_stage.rakuten_offers WHERE batch_id=$1",[m.batchId])).rows[0]?.n);
  if(actual!==m.rows)throw Error("ENTRY_DB_COUNT_MISMATCH");
  await client.query("COMMIT");return {status:fresh?"PREPRODUCTION_STAGED":"PREPRODUCTION_ALREADY_STAGED",batchId:m.batchId,rows:actual,commercialWrites:0,masterWrites:0,published:0,publicationAllowed:false};
 }catch(e){await client.query("ROLLBACK").catch(()=>{});throw e;}finally{input?.destroy();await client.end();}
}
