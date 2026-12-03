import {randomUUID} from "node:crypto";
export type V3Progress={phase:"starting"|"projection"|"outside"|"raw"|"finalizing";processed:number;total:number|null};
type Status="running"|"completed"|"failed";
type Job<T>={id:string;status:Status;progress:V3Progress;startedAt:number;finishedAt:number|null;error:string|null;result:T|null};
const RETENTION_MS=30*60*1000;
const MAX_RUN_MS=30*60*1000;
export function createV3AuditJobs<T>(run:(progress:(p:V3Progress)=>void)=>Promise<T>,now=Date.now){
 let current:Job<T>|null=null;
 const publicStatus=(j:Job<T>)=>({id:j.id,status:j.status,progress:{...j.progress},startedAt:j.startedAt,finishedAt:j.finishedAt,error:j.error});
 function active(){
  if(current?.finishedAt!=null&&now()-current.finishedAt>=RETENTION_MS)current=null;
  return current;
 }
 return {
  status(){const j=active();return j?publicStatus(j):null;},
  start(){
   const existing=active();
   if(existing?.status==="running")return publicStatus(existing);
   const job:Job<T>={id:randomUUID(),status:"running",progress:{phase:"starting",processed:0,total:null},startedAt:now(),finishedAt:null,error:null,result:null};
   current=job;
   // Return the HTTP start acknowledgement before starting expensive work.
   setImmediate(()=>{void (async()=>{
    try{
     job.result=await run(p=>{
      if(now()-job.startedAt>MAX_RUN_MS)throw Error("V3_AUDIT_TIME_LIMIT");
      job.progress={...p};
     });
     job.status="completed";
    }catch(e){
     job.status="failed";
     job.result=null;
     job.error=e instanceof Error&&/^V3_[A-Z_]+$/.test(e.message)?e.message:"V3_AUDIT_UNAVAILABLE";
     console.error("V3 audit job failed:",job.error);
    }finally{job.finishedAt=now();}
   })();});
   return publicStatus(job);
  },
  result(id:string){
   const j=active();
   if(!j||j.id!==id)return {status:"missing" as const};
   if(j.status!=="completed"||j.result===null)return {status:j.status,error:j.error};
   return {status:"completed" as const,result:j.result};
  }
 };
}
