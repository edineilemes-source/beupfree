import {planRefresh} from "../server/integrations/rakuten/refresh";
async function main(){
 const [dir,hash,count,feed,...rest]=process.argv.slice(2);
 if(!dir||!hash||!count||!feed||rest.length)throw Error("REFRESH_USAGE");
 console.log(JSON.stringify(await planRefresh(dir,hash,Number(count),feed,n=>console.error("RAKUTEN_REFRESH_PROGRESS",n)),null,2));
}
main().catch(e=>{console.error("RAKUTEN_REFRESH_BLOCKED",e instanceof Error&&/^(REFRESH|RAKUTEN)_[A-Z_]+$/.test(e.message)?e.message:"VALIDATION_OR_IO_FAILED");process.exitCode=1;});
