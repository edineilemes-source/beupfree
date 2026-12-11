import {auditRakutenFile} from "../server/integrations/rakuten/adapter";
async function main(){
 const [path,mid,sid,...extra]=process.argv.slice(2);
 if(!path||!mid||!sid||extra.length)throw Error("USAGE: rakuten:audit -- <file.txt.gz> <MID> <SID>");
 console.log(JSON.stringify(await auditRakutenFile(path,mid,sid,rows=>console.error("RAKUTEN_PROGRESS",rows)),null,2));
}
main().catch(e=>{console.error("RAKUTEN_AUDIT_BLOCKED",e instanceof Error&&/^RAKUTEN_[A-Z_]+$/.test(e.message)?e.message:"READ_OR_VALIDATION_FAILED");process.exitCode=1;});
