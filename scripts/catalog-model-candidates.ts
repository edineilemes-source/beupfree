import {Client} from "pg";
import {rankModelCandidates,type CandidateOffer} from "../server/catalogComparison/modelCandidates";

async function main(){
 const url=process.env.UPPULSE_MODEL_INDEX_DATABASE_URL??"";
 const snapshot=process.env.UPPULSE_MODEL_INDEX_SNAPSHOT_ID??"";
 const u=new URL(url);
 const offset=Number(process.argv[2]);
 if(u.protocol!=="postgresql:"||u.hostname!=="127.0.0.1"||u.port!=="5438"||u.pathname!=="/uppulse_price_history"||u.username!=="uppulse_model_reader"||u.search||u.hash||!/^[0-9a-f]{64}$/.test(snapshot)||!Number.isInteger(offset)||offset<0||offset>10000)throw Error("MODEL_CANDIDATE_SCOPE");
 const c=new Client({connectionString:url,options:"-c default_transaction_read_only=on -c statement_timeout=30000"});
 await c.connect();
 try{
  await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  const check=(await c.query("SELECT current_user AS role,current_database() AS db,current_setting('transaction_read_only') AS ro,(SELECT count(*)::int FROM uppulse_model_index.active WHERE snapshot_id=$1) AS active",[snapshot])).rows[0];
  if(check.role!=="uppulse_model_reader"||check.db!=="uppulse_price_history"||check.ro!=="on"||check.active!==1)throw Error("MODEL_CANDIDATE_READ_ONLY");
  const rows=(await c.query<CandidateOffer>(`SELECT model_id AS "modelId",name,brand,merchant,gender,age_group AS "ageGroup",style,activities,
    payload->>'universe' AS universe, payload->'normalized_colors' AS colors, size::text AS size, count(*)::int AS offers
    FROM uppulse_model_index.offers WHERE snapshot_id=$1 AND payload->>'model_evidence' IN ('SOURCE_ONLY','SOURCE_MODEL','CORROBORATED_MODEL','CATALOG_REVIEWED_TITLE','EXACT_COMPILER_MODEL')
    AND gender IS NOT NULL AND age_group IS NOT NULL
    GROUP BY model_id,name,brand,merchant,gender,age_group,style,activities,payload->>'universe',payload->'normalized_colors',size`,[snapshot])).rows;
  const ranked=rankModelCandidates(rows);
  await c.query("ROLLBACK");
  console.log(JSON.stringify({total:ranked.length,rows:ranked.slice(offset,offset+8)}));
 }finally{await c.end()}
}
main().catch(()=>{console.error("MODEL_CANDIDATE_EXECUTION_UNVERIFIED");process.exitCode=1});
