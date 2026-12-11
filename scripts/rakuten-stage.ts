import {prepareRakuten} from "../server/integrations/rakuten/stage";
async function main(){
 const [path,hash,count,...extra]=process.argv.slice(2);
 if(!path||!hash||!count||extra.length)throw Error("RAKUTEN_STAGE_USAGE");
 const result=await prepareRakuten(path,hash,Number(count),n=>console.error("RAKUTEN_PROGRESS",n));
 console.log(JSON.stringify(result,null,2));
}
main().catch(e=>{console.error("RAKUTEN_STAGE_BLOCKED",e instanceof Error&&/^RAKUTEN_[A-Z_]+$/.test(e.message)?e.message:"VALIDATION_OR_IO_FAILED");process.exitCode=1;});
