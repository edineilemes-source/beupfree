import {prepareEntry} from "../server/integrations/rakuten/entry";
import {persistEntry} from "../server/integrations/rakuten/entryDb";
async function main(){
 const [stage,evidence,stageHash,evidenceHash,count,...extra]=process.argv.slice(2);
 if(!stage||!evidence||!stageHash||!evidenceHash||!count||extra.length)throw Error("ENTRY_USAGE");
 const report=await prepareEntry(stage,evidence,stageHash,evidenceHash,Number(count));
 console.log(JSON.stringify(report,null,2));
 const url=process.env.UPPULSE_PREPRODUCTION_DATABASE_URL;
 if(url)console.log(JSON.stringify(await persistEntry(report.localPlan,url),null,2));
 else console.log(JSON.stringify({status:"PREPRODUCTION_DB_NOT_CONFIGURED",localPlan:report.localPlan,commercialWrites:0,published:0}));
}
main().catch(e=>{console.error("RAKUTEN_ENTRY_BLOCKED",e instanceof Error&&/^ENTRY_[A-Z_]+$/.test(e.message)?e.message:"VALIDATION_OR_IO_FAILED");process.exitCode=1;});
