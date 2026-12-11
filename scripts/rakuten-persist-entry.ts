import {persistEntry} from "../server/integrations/rakuten/entryDb";
import {readFileSync} from "node:fs";
import {join} from "node:path";
async function main(){
 const [dir,batch,hash,count,...rest]=process.argv.slice(2);
 if(!dir||!/^[a-f0-9]{64}$/.test(batch??"")||!/^[a-f0-9]{64}$/.test(hash??"")||!/^\d+$/.test(count??"")||rest.length)throw Error("ENTRY_USAGE");
 const m=JSON.parse(readFileSync(join(dir,"manifest.json"),"utf8"));
 if(m.batchId!==batch||m.offersHash!==hash||m.rows!==Number(count))throw Error("ENTRY_MANIFEST_MISMATCH");
 const url=process.env.UPPULSE_PREPRODUCTION_DATABASE_URL;
 if(!url)throw Error("ENTRY_PREPRODUCTION_URL_REQUIRED");
 console.log(JSON.stringify(await persistEntry(dir,url)));
}
main().catch(e=>{console.error("ENTRY_PERSIST_BLOCKED",e instanceof Error&&/^ENTRY_[A-Z_]+$/.test(e.message)?e.message:"DATABASE_OR_IO_FAILED");process.exitCode=1;});
