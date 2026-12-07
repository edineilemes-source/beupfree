import {monitorAwinFeeds} from "../server/integrations/awin/feedMonitor";
import {isAbsolute} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
const env=process.env;
const directory=env.UPPULSE_AWIN_MONITOR_DIRECTORY??"";
const publisher=env.AWIN_PUBLISHER_ID??"",secret=env.AWIN_DATAFEED_KEY??"";
const allowed=new Set((env.UPPULSE_AWIN_MONITOR_MERCHANTS??"").split(",").map(x=>x.trim()).filter(Boolean));
const interval=Number(env.UPPULSE_AWIN_MONITOR_MINUTES??120);
if(env.UPPULSE_AWIN_MONITOR_ENABLED!=="true"||!isAbsolute(directory)||!publisher||!secret||!allowed.size||!Number.isSafeInteger(interval)||interval<30||interval>1440){
 console.error("AWIN_MONITOR_CONFIGURATION_REQUIRED");process.exit(2);
}
const continuous=process.argv.includes("--watch");
let stop=false;const controller=new AbortController();
for(const signal of ["SIGINT","SIGTERM"] as const)process.on(signal,()=>{stop=true;controller.abort();});
do{
 try{const result=await monitorAwinFeeds({directory,publisher,secret,allowed});console.log(JSON.stringify(result));if(result.results.some(r=>r.state.startsWith("BLOCKED")))process.exitCode=1;else process.exitCode=0;}
 catch{console.error("AWIN_MONITOR_RUN_BLOCKED");process.exitCode=1;}
 if(!continuous||stop)break;
 await sleep(interval*60_000,undefined,{signal:controller.signal}).catch(()=>{});
}while(!stop);
