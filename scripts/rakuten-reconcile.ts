import {readReference,reconcileStage} from "../server/integrations/rakuten/reconcile";
async function main(){
 const [dir,hash,count,...rest]=process.argv.slice(2);
 if(!dir||!hash||!count||rest.length)throw Error("RAKUTEN_RECONCILE_USAGE");
 const reference=readReference();
 console.error("AWIN_REFERENCE_VARIANTS",reference.length);
 console.log(JSON.stringify(await reconcileStage(dir,hash,Number(count),reference,n=>console.error("RAKUTEN_VARIANT_PROGRESS",n)),null,2));
}
main().catch(e=>{console.error("RAKUTEN_RECONCILE_BLOCKED",e instanceof Error&&/^RAKUTEN_[A-Z_]+$/.test(e.message)?e.message:"REFERENCE_OR_IO_FAILED");process.exitCode=1;});
