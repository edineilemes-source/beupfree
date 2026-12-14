import {importPreview} from "../server/integrations/rakuten/catalogPreview";
async function main(){
 const [stage,plan,refresh,acquisition,batch,stageHash,offersHash,rows,...extra]=process.argv.slice(2),url=process.env.UPPULSE_RAKUTEN_PREVIEW_DATABASE_URL;
 if(!url||!stage||!plan||!refresh||!acquisition||!batch||!stageHash||!offersHash||!rows||extra.length)throw Error("PREVIEW_USAGE");
 console.log(JSON.stringify(await importPreview(stage,plan,refresh,acquisition,url,batch,stageHash,offersHash,Number(rows)),null,2));
}
main().catch(e=>{console.error("CATALOG_PREVIEW_BLOCKED",e instanceof Error&&/^PREVIEW_[A-Z_]+$/.test(e.message)?e.message:"DATABASE_OR_IO_FAILED");process.exitCode=1;});
