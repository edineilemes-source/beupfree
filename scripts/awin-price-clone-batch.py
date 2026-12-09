#!/usr/bin/env python3
"""One backed-up clone price batch. No production, no migrations, no deletes."""
import argparse, contextlib, fcntl, importlib.util, json, os, re, subprocess, sys
from pathlib import Path
from urllib.parse import urlsplit

def main():
 parser=argparse.ArgumentParser()
 parser.add_argument("--merchant",required=True)
 parser.add_argument("--feeds",required=True)
 parser.add_argument("--confirm-audited-clone",action="store_true",required=True)
 args=parser.parse_args()
 merchant=args.merchant;feeds=json.loads(args.feeds)
 if not re.fullmatch(r"\d{2,12}",merchant) or not isinstance(feeds,dict) or not 1<=len(feeds)<=3 or any(not re.fullmatch(r"\d{2,12}",k) or type(v) is not int or not 1<=v<=10000 for k,v in feeds.items()):
  raise RuntimeError("PRICE_BATCH_INVALID")
 url=urlsplit(os.environ.get("AWIN_CURATOR_DATABASE_URL",""))
 if (url.scheme,url.hostname,url.port,url.path,url.username)!=("postgresql","127.0.0.1",5436,"/uppulse_catalog","postgres"):
  raise RuntimeError("PRICE_CLONE_CONFIG_REQUIRED")
 source=Path(__file__).resolve().parent
 spec=importlib.util.spec_from_file_location("partner_onboard",source/"awin-partner-onboard.py")
 if spec is None or spec.loader is None:raise RuntimeError("PRICE_BACKUP_HELPER_MISSING")
 partner=importlib.util.module_from_spec(spec);spec.loader.exec_module(partner)
 # The same lock used by existing partner onboarding prevents cross-job writes.
 lock=Path.home()/".local/share/uppulse/partner-onboarding.lock"
 lock.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
 with lock.open("a") as handle:
  fcntl.flock(handle,fcntl.LOCK_EX|fcntl.LOCK_NB)
  if partner.command(["docker","inspect","-f","{{.State.Status}}",partner.CONTAINER])!="running" or "127.0.0.1:5436" not in partner.command(["docker","port",partner.CONTAINER,"5432"]) or not re.search(r"Database system identifier:\s*"+partner.FINGERPRINT+r"\b",partner.command(["docker","exec",partner.CONTAINER,"pg_controldata","/var/lib/postgresql/data"])):
   raise RuntimeError("PRICE_CLONE_SCOPE_REQUIRED")
  if partner.constraints()!=4:raise RuntimeError("PRICE_SCHEMA_REQUIRES_REVIEW")
  first=next(iter(feeds));before=partner.counts(merchant,first)
  if before["projection"]<1 or before["raw"]<1:raise RuntimeError("PRICE_CLONE_CATALOG_REQUIRED")
  protected=partner.protected_projection(merchant)
  # Existing tested backup helper verifies the archive by restoring it to a separate scratch DB.
  with contextlib.redirect_stdout(sys.stderr):
   partner.backup_and_verify(merchant,first,before)
  env=dict(os.environ)
  env["UPPULSE_PRICE_CLONE_APPROVAL"]="verified-clone-price-batch-v1"
  env["UPPULSE_DISABLE_EXTERNAL_JOBS"]="true"
  env.pop("PGOPTIONS",None)
  for key in ("OPENAI_API_KEY","TAVILY_API_KEY"):env.pop(key,None)
  results=[]
  # Entire merchant cycle commits once, after preparation of all feeds.
  proc=subprocess.run(["node","--import","tsx",str(source/"awin-refresh-plan.ts"),"--apply-to-audited-clone","--merchant="+merchant,"--feeds="+json.dumps(feeds,separators=(",",":"))],cwd=source.parent,env=env,capture_output=True,text=True,timeout=5400)
  if proc.returncode:
   reason=proc.stderr.strip()
   if not re.fullmatch(r"(?:PRICE_|REFRESH_)[A-Z0-9_]{1,80}",reason):reason="PRICE_BATCH_BLOCKED"
   results=[{"feed":feed,"expected":expected,"changed":0,"state":"BLOCKED","reason":reason} for feed,expected in feeds.items()]
  else:
   obj=json.loads(proc.stdout)
   rows=obj.get("results")
   total=sum(feeds.values())
   if obj.get("mode")!="AUDITED_CLONE_PRICE_BATCH_APPLIED" or obj.get("merchant")!=merchant or obj.get("committed") is not True or obj.get("changed")!=total or obj.get("catalogWrites")!=total or obj.get("published")!=0 or not isinstance(rows,list) or len(rows)!=len(feeds):
    raise RuntimeError("PRICE_BATCH_COMMIT_RESULT_UNVERIFIED")
   seen=set()
   for row in rows:
    feed=row.get("feed")
    if feed not in feeds or feed in seen or row.get("expected")!=feeds[feed] or row.get("changed")!=feeds[feed]:raise RuntimeError("PRICE_BATCH_COMMIT_RESULT_UNVERIFIED")
    seen.add(feed)
    results.append({"feed":feed,"expected":feeds[feed],"changed":feeds[feed],"state":"APPLIED"})
  after=partner.counts(merchant,first)
  if after!=before or partner.protected_projection(merchant)!=protected:raise RuntimeError("PRICE_BATCH_POSTCONDITION_UNVERIFIED")
  print(json.dumps({"mode":"AUDITED_CLONE_PRICE_BATCH","merchant":merchant,"backupVerified":True,"published":0,"results":results}))
if __name__=="__main__":
 try:main()
 except Exception as error:
  msg=str(error)
  print(msg if re.fullmatch(r"PRICE_[A-Z0-9_]{1,80}",msg) else "PRICE_BATCH_EXECUTION_UNVERIFIED",file=sys.stderr)
  sys.exit(1)
