import pg from "pg";
import {createHash} from "node:crypto";
import {createReadStream,readFileSync,statSync} from "node:fs";
import {createInterface} from "node:readline";
import {join} from "node:path";
import {assessRakuten,inspectTracking,type RakutenRecord} from "./adapter";
import {validatePreproductionUrl} from "./entryDb";
const hex=/^[a-f0-9]{64}$/;
const kinds=["INSERT_CANDIDATE","COMMERCIAL_CHANGE_CANDIDATE","METADATA_CHANGE_CANDIDATE","REVIEW_NO_LONGER_ADMITTED","REVIEW_NOT_SEEN"] as const;
type Kind=typeof kinds[number];
type Change={identityKey:string;kind:Kind;priorContentHash:string|null;currentContentHash?:string;candidate?:RakutenRecord|null;publicationAllowed:false};
export function validateChange(r:Change){
 if(!r||!hex.test(r.identityKey)||!kinds.includes(r.kind)||r.publicationAllowed!==false)throw Error("REHEARSAL_CHANGE_INVALID");
 if(r.kind==="INSERT_CANDIDATE"?r.priorContentHash!==null:!hex.test(r.priorContentHash??""))throw Error("REHEARSAL_PRIOR_INVALID");
 if(r.kind.startsWith("REVIEW_")){
  if(r.candidate)throw Error("REHEARSAL_REVIEW_HAS_CANDIDATE");
  return {identity_key:r.identityKey,kind:r.kind,prior_hash:r.priorContentHash,next_hash:null,payload:null};
 }
 const c=r.candidate;
 if(!c||c.provider!=="rakuten"||c.source?.mid!=="43984"||c.source?.sid!=="4787117"||c.source.kind!=="full"||c.identityKey!==r.identityKey||!hex.test(c.contentHash)||c.contentHash!==r.currentContentHash||c.contentHash===r.priorContentHash||c.affiliateVerified!==false||assessRakuten(c).decision!=="CANDIDATE"||!inspectTracking(c.affiliateUrl,c.source.mid).structureValid)throw Error("REHEARSAL_CANDIDATE_INVALID");
 return {identity_key:r.identityKey,kind:r.kind,prior_hash:r.priorContentHash,next_hash:c.contentHash,payload:{...c,publicationAllowed:false}};
}
const stagingSql="CREATE TEMP TABLE rehearsal_changes(identity_key text PRIMARY KEY,kind text NOT NULL,prior_hash text,next_hash text,payload jsonb) ON COMMIT DROP; CREATE TEMP TABLE rehearsal_offers(identity_key text PRIMARY KEY,content_hash text NOT NULL,payload jsonb NOT NULL) ON COMMIT DROP; CREATE TEMP TABLE rehearsal_journal(batch_id text PRIMARY KEY) ON COMMIT DROP;";
export async function rehearseRefresh(dir:string,url:string,expectedBaseline:string,expectedHash:string){
 const u=validatePreproductionUrl(url);
 if(u.hostname!=="127.0.0.1"||u.port!=="5437")throw Error("REHEARSAL_LOCAL_ONLY");
 if(!hex.test(expectedBaseline)||!hex.test(expectedHash))throw Error("REHEARSAL_EXPECTED_INVALID");
 const mp=join(dir,"manifest.json"),fp=join(dir,"changes.jsonl");
 if(!statSync(mp).isFile()||statSync(mp).size>1024*1024||!statSync(fp).isFile()||statSync(fp).size>1024**3)throw Error("REHEARSAL_FILE_LIMIT");
 const m=JSON.parse(readFileSync(mp,"utf8"));
 if(m.status!=="REFRESH_PLAN_READY_REVIEW_ONLY"||m.baselineBatch!==expectedBaseline||m.changesHash!==expectedHash||!hex.test(m.baselineHash)||!hex.test(m.sourceHash)||!Number.isSafeInteger(m.baselineRows)||m.baselineRows<1||m.baselineRows>200000||!Number.isSafeInteger(m.changesRows)||m.changesRows<0||m.changesRows>400000||m.publicationAllowed!==false||m.absenceInactivationAllowed!==false)throw Error("REHEARSAL_MANIFEST_INVALID");
 const batch=createHash("sha256").update(JSON.stringify([m.baselineBatch,m.sourceHash,m.changesHash])).digest("hex");
 const c=new pg.Client({connectionString:url,connectionTimeoutMillis:10000,application_name:"uppulse-rehearsal-temp-only"});
 let phase="CONNECT";
 let connected=false;
 let input:ReturnType<typeof createReadStream>|undefined;
 try{
  await c.connect();connected=true;
  phase="GUARD";
  await c.query("BEGIN");await c.query("SET LOCAL statement_timeout='120s'");
  const guard=(await c.query("SELECT current_database() db,current_user usr,session_user session,rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls,to_regclass('public.products') IS NOT NULL AS live FROM pg_roles WHERE rolname=current_user")).rows[0];
  if(guard?.db!=="uppulse_preproduction"||guard.usr!=="uppulse_stage_writer"||guard.session!==guard.usr||[guard.rolsuper,guard.rolcreatedb,guard.rolcreaterole,guard.rolreplication,guard.rolbypassrls,guard.live].some(x=>x!==false))throw Error("REHEARSAL_DB_GUARD");
  phase="BASELINE";
  const prior=(await c.query("SELECT offers_hash,row_count FROM uppulse_stage.rakuten_batches WHERE batch_id=$1",[m.baselineBatch])).rows[0];
  if(prior?.offers_hash!==m.baselineHash||prior?.row_count!==m.baselineRows)throw Error("REHEARSAL_BASELINE_MISMATCH");
  phase="TEMP_TABLES";
  await c.query(stagingSql);
  phase="SEED";
  const seed=await c.query("INSERT INTO pg_temp.rehearsal_offers SELECT identity_key,payload->>'contentHash',payload FROM uppulse_stage.rakuten_offers WHERE batch_id=$1",[m.baselineBatch]);
  if(seed.rowCount!==m.baselineRows)throw Error("REHEARSAL_BASELINE_COUNT");
  phase="CHANGES";
  const hash=createHash("sha256");input=createReadStream(fp);input.on("data",b=>hash.update(b));
  const lines=createInterface({input,crlfDelay:Infinity});
  const counts=Object.fromEntries(kinds.map(k=>[k,0])) as Record<Kind,number>;
  let count=0,chunk:ReturnType<typeof validateChange>[]=[];
  async function flush(){
   if(!chunk.length)return;
   await c.query("INSERT INTO pg_temp.rehearsal_changes SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(identity_key text,kind text,prior_hash text,next_hash text,payload jsonb)",[JSON.stringify(chunk)]);
   chunk=[];
  }
  for await(const line of lines){
   if(!line||line.length>256*1024||++count>m.changesRows)throw Error("REHEARSAL_ROW_LIMIT");
   const row=validateChange(JSON.parse(line));counts[row.kind]++;chunk.push(row);if(chunk.length>=500)await flush();
  }
  await flush();
  if(count!==m.changesRows||hash.digest("hex")!==expectedHash||kinds.some(k=>counts[k]!==m.counts?.[k]))throw Error("REHEARSAL_HASH_OR_COUNTS");
  if(!Number.isSafeInteger(m.counts?.NO_CHANGE)||m.counts.NO_CHANGE<0||m.counts.NO_CHANGE+count-counts.INSERT_CANDIDATE!==m.baselineRows)throw Error("REHEARSAL_BASELINE_RECONCILIATION");
  const conflicts=(await c.query("SELECT count(*)::int n FROM pg_temp.rehearsal_changes d LEFT JOIN pg_temp.rehearsal_offers o USING(identity_key) WHERE (d.kind='INSERT_CANDIDATE' AND o.identity_key IS NOT NULL) OR (d.kind<>'INSERT_CANDIDATE' AND (o.identity_key IS NULL OR o.content_hash IS DISTINCT FROM d.prior_hash))")).rows[0]?.n;
  if(conflicts!==0)throw Error("REHEARSAL_OPTIMISTIC_CONFLICT");
  async function apply(journalBatch=batch){
   const j=await c.query("INSERT INTO pg_temp.rehearsal_journal VALUES($1) ON CONFLICT DO NOTHING RETURNING batch_id",[journalBatch]);
   if(j.rowCount===0)return {inserted:0,updated:0,replayed:true};
   const ins=await c.query("INSERT INTO pg_temp.rehearsal_offers SELECT identity_key,next_hash,payload FROM pg_temp.rehearsal_changes WHERE kind='INSERT_CANDIDATE'");
   const upd=await c.query("UPDATE pg_temp.rehearsal_offers o SET content_hash=d.next_hash,payload=d.payload FROM pg_temp.rehearsal_changes d WHERE d.identity_key=o.identity_key AND d.prior_hash=o.content_hash AND d.kind IN ('COMMERCIAL_CHANGE_CANDIDATE','METADATA_CHANGE_CANDIDATE')");
   return {inserted:ins.rowCount??0,updated:upd.rowCount??0,replayed:false};
  }
  phase="REAL_APPLY";
  await c.query("SAVEPOINT before_apply");
  const first=await apply(),second=await apply();
  const expectedUpdates=counts.COMMERCIAL_CHANGE_CANDIDATE+counts.METADATA_CHANGE_CANDIDATE;
  if(first.inserted!==counts.INSERT_CANDIDATE||first.updated!==expectedUpdates||!second.replayed||second.inserted||second.updated)throw Error("REHEARSAL_REPLAY_FAILED");
  const after=(await c.query("SELECT count(*)::int n FROM pg_temp.rehearsal_offers")).rows[0]?.n;
  const preserved=(await c.query("SELECT count(*)::int n FROM pg_temp.rehearsal_changes d JOIN pg_temp.rehearsal_offers o USING(identity_key) WHERE d.kind LIKE 'REVIEW_%' AND o.content_hash=d.prior_hash")).rows[0]?.n;
  if(after!==m.baselineRows+first.inserted||preserved!==counts.REVIEW_NOT_SEEN+counts.REVIEW_NO_LONGER_ADMITTED)throw Error("REHEARSAL_FINAL_COUNT");
  phase="REAL_ROLLBACK";
  await c.query("ROLLBACK TO SAVEPOINT before_apply");
  const restored=(await c.query("SELECT count(*)::int n FROM pg_temp.rehearsal_offers")).rows[0]?.n;
  const different=(await c.query("SELECT count(*)::int n FROM pg_temp.rehearsal_offers o FULL JOIN (SELECT identity_key,payload FROM uppulse_stage.rakuten_offers WHERE batch_id=$1) b USING(identity_key) WHERE o.identity_key IS NULL OR b.identity_key IS NULL OR o.payload IS DISTINCT FROM b.payload",[m.baselineBatch])).rows[0]?.n;
  if(restored!==m.baselineRows||different!==0)throw Error("REHEARSAL_ROLLBACK_FAILED");
  // Exercise non-empty writes even when the real feed has zero differences.
  // Fixture payloads are explicitly synthetic and confined to pg_temp.
  phase="FIXTURE_SAMPLE";
  if(m.baselineRows<2)throw Error("REHEARSAL_FIXTURE_BASELINE_TOO_SMALL");
  const sample=(await c.query("SELECT identity_key,content_hash FROM pg_temp.rehearsal_offers ORDER BY identity_key LIMIT 2")).rows;
  const fixtureKey=createHash("sha256").update("fixture-insert:"+batch).digest("hex");
  const fixtureHash=createHash("sha256").update("fixture-content:"+batch).digest("hex");
  const fixtureJournal=createHash("sha256").update("fixture-journal:"+batch).digest("hex");
  if(sample.length!==2||sample.some(x=>!hex.test(x.content_hash)||x.content_hash===fixtureHash))throw Error("REHEARSAL_FIXTURE_INVALID");
  if((await c.query("SELECT count(*)::int n FROM pg_temp.rehearsal_offers WHERE identity_key=$1",[fixtureKey])).rows[0]?.n!==0)throw Error("REHEARSAL_FIXTURE_COLLISION");
  phase="FIXTURE_SEED";
  await c.query("SAVEPOINT fixture_only");
  await c.query("DELETE FROM pg_temp.rehearsal_changes");
  const synthetic={fixture:true,publicationAllowed:false};
  const fixtureChanges=[
   {identity_key:fixtureKey,kind:"INSERT_CANDIDATE",prior_hash:null,next_hash:fixtureHash,payload:synthetic},
   {identity_key:sample[0].identity_key,kind:"COMMERCIAL_CHANGE_CANDIDATE",prior_hash:sample[0].content_hash,next_hash:fixtureHash,payload:synthetic},
   {identity_key:sample[1].identity_key,kind:"REVIEW_NOT_SEEN",prior_hash:sample[1].content_hash,next_hash:null,payload:null}
  ];
  await c.query("INSERT INTO pg_temp.rehearsal_changes SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(identity_key text,kind text,prior_hash text,next_hash text,payload jsonb)",[JSON.stringify(fixtureChanges)]);
  phase="FIXTURE_APPLY";
  const fixtureFirst=await apply(fixtureJournal),fixtureReplay=await apply(fixtureJournal);
  phase="FIXTURE_VERIFY";
  const fixtureRows=(await c.query("SELECT count(*)::int n FROM pg_temp.rehearsal_offers WHERE identity_key IN ($1,$2) AND content_hash=$3 AND payload->>'fixture'='true'",[fixtureKey,sample[0].identity_key,fixtureHash])).rows[0]?.n;
  const fixturePreserved=(await c.query("SELECT count(*)::int n FROM pg_temp.rehearsal_offers WHERE identity_key=$1 AND content_hash=$2",[sample[1].identity_key,sample[1].content_hash])).rows[0]?.n;
  if(fixtureFirst.inserted!==1||fixtureFirst.updated!==1||!fixtureReplay.replayed||fixtureReplay.inserted||fixtureReplay.updated||fixtureRows!==2||fixturePreserved!==1)throw Error("REHEARSAL_NONEMPTY_FIXTURE_FAILED");
  phase="FIXTURE_ROLLBACK";
  await c.query("ROLLBACK TO SAVEPOINT fixture_only");
  const fixtureDifference=(await c.query("SELECT count(*)::int n FROM pg_temp.rehearsal_offers o FULL JOIN (SELECT identity_key,payload,payload->>'contentHash' content_hash FROM uppulse_stage.rakuten_offers WHERE batch_id=$1) b USING(identity_key) WHERE o.identity_key IS NULL OR b.identity_key IS NULL OR o.payload IS DISTINCT FROM b.payload OR o.content_hash IS DISTINCT FROM b.content_hash",[m.baselineBatch])).rows[0]?.n;
  const journalRestored=(await c.query("SELECT count(*)::int n FROM pg_temp.rehearsal_journal")).rows[0]?.n;
  if(fixtureDifference!==0||journalRestored!==0)throw Error("REHEARSAL_FIXTURE_ROLLBACK_FAILED");
  await c.query("ROLLBACK");
  return {status:"TEMP_TRANSACTION_REHEARSAL_PASS",syntheticNonempty:{inserted:1,updated:1,reviewPreserved:1,replay:"PASS",rollback:"PASS",persistentWrites:0},baselineRows:m.baselineRows,insertedSimulated:first.inserted,updatedSimulated:first.updated,reviewPreserved:preserved,simulatedRows:after,replay:"PASS",rollback:"PASS",persistentWrites:0,commercialWrites:0,published:0,publicationAllowed:false};
 }catch(e){
  const raw=e as {code?:unknown;message?:unknown};
  const code=typeof raw?.code==="string"&&/^[A-Z0-9_]{2,32}$/.test(raw.code)?raw.code:"UNKNOWN";
  // No raw SQL, payload, database URL or error detail in logs.
  console.error("REHEARSAL_DIAGNOSTIC",JSON.stringify({phase,code}));
  if(connected)await c.query("ROLLBACK").catch(()=>{});
  throw e;
 }finally{input?.destroy();await c.end().catch(()=>{});}
}
