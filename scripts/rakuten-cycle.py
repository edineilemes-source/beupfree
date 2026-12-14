#!/usr/bin/env python3
"""One bounded acquisition/audit/rehearsal cycle. No publication or scheduler."""
import argparse
import datetime
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import runpy

ROOT=Path(__file__).resolve().parents[1]
INBOX=Path("/workspaces/uppulse-rakuten-inbox")
PRIVATE=Path("/workspaces/uppulse-rakuten-private")
HEX=re.compile(r"[a-f0-9]{64}")
def require(ok,code):
    if not ok:
        raise RuntimeError(code)
def execute(argv,timeout):
    p=subprocess.run(argv,cwd=ROOT,stdout=subprocess.PIPE,text=True,timeout=timeout)
    require(p.returncode==0,"CYCLE_STEP_FAILED")
    return json.loads(p.stdout)
def sha(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda:f.read(1024*1024),b""):
            h.update(block)
    return h.hexdigest()
def atomic_report(report):
    fd,name=tempfile.mkstemp(prefix=".cycle-",dir=PRIVATE)
    try:
        with os.fdopen(fd,"w") as f:
            json.dump(report,f,indent=2)
            f.write("\n")
            f.flush()
            os.fsync(f.fileno())
        os.replace(name,PRIVATE/"last-validated-cycle.json")
    finally:
        if os.path.exists(name):
            os.unlink(name)
def main():
    p=argparse.ArgumentParser()
    p.add_argument("--plan",required=True)
    p.add_argument("--batch",required=True)
    p.add_argument("--hash",required=True)
    p.add_argument("--rows",type=int,required=True)
    p.add_argument("--existing-feed",help="Use an already downloaded full snapshot for local rehearsal")
    a=p.parse_args()
    require(bool(HEX.fullmatch(a.batch) and HEX.fullmatch(a.hash)) and 2<=a.rows<=200000,"CYCLE_INPUT_INVALID")
    PRIVATE.mkdir(mode=0o700,exist_ok=True)
    st=PRIVATE.lstat()
    require(stat.S_ISDIR(st.st_mode) and st.st_uid==os.getuid() and not st.st_mode&0o077,"CYCLE_PRIVATE_DIRECTORY")
    plan=Path(a.plan).resolve(strict=True)
    require(plan.is_relative_to(INBOX.resolve(strict=True)) and plan.is_dir(),"CYCLE_PLAN_PATH")
    manifest=json.loads((plan/"manifest.json").read_text())
    require(manifest.get("batchId")==a.batch and manifest.get("offersHash")==a.hash and manifest.get("rows")==a.rows and manifest.get("publicationAllowed") is False,"CYCLE_BASELINE")
    fd=os.open(PRIVATE/".cycle.lock",os.O_RDWR|os.O_CREAT|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,"w") as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            raise RuntimeError("CYCLE_ALREADY_RUNNING")
        infrastructure=runpy.run_path(str(ROOT/"scripts"/"provision-rakuten-preproduction.py"))["preflight_existing"](a.batch,a.hash,a.rows)
        print(json.dumps({"infrastructure":infrastructure}),flush=True)
        if a.existing_feed:
            feed=Path(a.existing_feed).resolve(strict=True)
            require(feed.is_relative_to((INBOX/"automatic").resolve(strict=True)) and feed.name=="43984_4787117_mp.txt.gz" and bool(HEX.fullmatch(feed.parent.name)),"CYCLE_EXISTING_FEED")
            acquisition={"status":"EXISTING_SNAPSHOT","file":str(feed),"sha256":feed.parent.name,"publicationAllowed":False}
        else:
            acquisition=execute([sys.executable,"scripts/rakuten-download.py"],1200)
            feed=Path(acquisition["file"]).resolve(strict=True)
        require(feed.is_relative_to((INBOX/"automatic").resolve(strict=True)) and feed.name=="43984_4787117_mp.txt.gz" and 0<feed.stat().st_size<=1024**3 and sha(feed)==acquisition.get("sha256"),"CYCLE_SOURCE_HASH")
        print(json.dumps({"acquisition":acquisition}),flush=True)
        refresh=execute(["node","--import","tsx","scripts/rakuten-refresh.ts",str(plan),a.hash,str(a.rows),str(feed)],1200)
        require(refresh.get("status")=="REFRESH_PLAN_READY_REVIEW_ONLY" and refresh.get("sourceHash")==acquisition["sha256"] and refresh.get("baselineBatch")==a.batch and refresh.get("publicationAllowed") is False,"CYCLE_REFRESH_RESULT")
        print(json.dumps({"refresh":refresh}),flush=True)
        rehearsal=execute(["node","--import","tsx","scripts/rakuten-rehearse.ts",refresh["localRefreshPlan"],a.batch,refresh["changesHash"]],600)
        require(rehearsal.get("status")=="TEMP_TRANSACTION_REHEARSAL_PASS" and rehearsal.get("syntheticNonempty",{}).get("rollback")=="PASS" and rehearsal.get("persistentWrites")==0 and rehearsal.get("published")==0,"CYCLE_REHEARSAL_RESULT")
        report={"status":"ACQUISITION_AND_REHEARSAL_COMPLETE","checkedAt":datetime.datetime.now(datetime.timezone.utc).isoformat(),"infrastructure":infrastructure,"acquisition":acquisition,"refresh":refresh,"rehearsal":rehearsal,"baselineAdvanced":False,"publicationAllowed":False,"published":0}
        atomic_report(report)
        print(json.dumps(report,indent=2),flush=True)
if __name__=="__main__":
    try:
        main()
    except Exception as e:
        msg=str(e)
        print("RAKUTEN_CYCLE_BLOCKED: "+(msg if re.fullmatch(r"(?:CYCLE|PREPRODUCTION)_[A-Z_]+",msg) else "LOCAL_EXECUTION_FAILED"),file=sys.stderr)
        sys.exit(1)
