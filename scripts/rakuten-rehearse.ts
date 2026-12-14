import {rehearseRefresh} from "../server/integrations/rakuten/rehearse";
import {readFileSync,statSync} from "node:fs";
async function main(){
 const [dir,batch,hash,...rest]=process.argv.slice(2);
 if(!dir||!batch||!hash||rest.length)throw Error("REHEARSAL_USAGE");
 const path="/workspaces/uppulse-preproduction-private/state.json",st=statSync(path);
 if((st.mode&0o077)!==0||st.uid!==process.getuid?.()||!st.isFile())throw Error("REHEARSAL_PRIVATE_STATE");
 const state=JSON.parse(readFileSync(path,"utf8"));
 if(!/^[a-f0-9]{64}$/.test(state.writer??""))throw Error("REHEARSAL_PRIVATE_STATE");
 const url="postgresql://uppulse_stage_writer:"+state.writer+"@127.0.0.1:5437/uppulse_preproduction";
 console.log(JSON.stringify(await rehearseRefresh(dir,url,batch,hash),null,2));
}
main().catch(e=>{console.error("REHEARSAL_BLOCKED",e instanceof Error&&/^REHEARSAL_[A-Z_]+$/.test(e.message)?e.message:"DATABASE_OR_IO_FAILED");process.exitCode=1;});
