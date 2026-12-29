#!/usr/bin/env python3
"""Only the local, isolated UpPulse history/model index. No source DB writes."""
import json, os, pathlib, re, secrets, shutil, socket, stat, subprocess, sys, time
ROOT=pathlib.Path(__file__).resolve().parents[1]
PRIVATE=pathlib.Path("/workspaces/uppulse-price-history-private")
NAME="beupfree-price-history-pg17"
VOLUME=NAME+"-data"
LABEL="com.uppulse.pricehistory.owner"
PORT="5438"
DB="uppulse_price_history"
WRITER="uppulse_history_writer"
READER="uppulse_model_reader"

# Fixed diagnostic protocol. Never forward raw stderr, env, SQL or product data.
phase="VALIDATE_SCOPE"
NODE_PHASES={"VALIDATE_SCOPE","READ_AWIN","READ_RAKUTEN","MEMBERSHIPS_AWIN","MEMBERSHIPS_RAKUTEN","BUILD_INDEX","VERIFY_COVERAGE","BUILD_BATCH","CONNECT_HISTORY","VERIFY_DESTINATION","APPEND_AWIN","APPEND_RAKUTEN","PERSIST_INDEX","COMMIT_HISTORY"}
NODE_CODES={"SQL_ERROR","NODE_ERROR","ECONNREFUSED","ETIMEDOUT","ECONNRESET","ENOMEM","ENOSPC","PRICE_HISTORY_EXPLICIT_SCOPE","PRICE_HISTORY_DATABASE_SCOPE","MODEL_CAPTURE_SHA","PRICE_HISTORY_EMPTY_SOURCE","PRICE_BATCH_INVALID","PRICE_BATCH_TIME","PRICE_BATCH_CONFLICT","PRICE_BATCH_HASH","PRICE_BATCH_REPLAY_CONFLICT","PRICE_OBSERVATION_INVALID","PRICE_OBSERVATION_REVIEW","MODEL_INDEX_DUPLICATE_OFFER","MODEL_INDEX_EMPTY","MODEL_INDEX_INVALID","MODEL_INDEX_COUNT","PRICE_HISTORY_DESTINATION_IDENTITY"}
PROVISION_CODES={"PRICE_HISTORY_DISK_RESERVE","PRICE_HISTORY_PRIVATE_PERMISSIONS","PRICE_HISTORY_UNOWNED_RESOURCE","PRICE_HISTORY_STATE","PRICE_HISTORY_VOLUME_OWNER","PRICE_HISTORY_CONTAINER_OWNER","PRICE_HISTORY_SOURCE_FINGERPRINT","PRICE_HISTORY_ENV","PRICE_HISTORY_CONTAINER_SCOPE","PRICE_HISTORY_NOT_READY","PRICE_HISTORY_DATABASE_SCOPE","PRICE_HISTORY_ROLE","PRICE_HISTORY_EXPLICIT_SCOPE","PRICE_HISTORY_RESULT","PRICE_HISTORY_COMMAND_FAILED","PRICE_HISTORY_CAPTURE_FAILED","PRICE_HISTORY_STATE"}
class Blocked(RuntimeError):
 def __init__(self,stage,code,sqlstate=None):
  self.report={"status":"PRIVATE_HISTORY_CAPTURE_BLOCKED","phase":stage,"code":code,"sqlstate":sqlstate}
  super().__init__(code)

def node_failure(stderr,returncode):
 # Expected output contains only one diagnostic JSON line; ignore all other text.
 try:
  data=json.loads(stderr.strip().splitlines()[-1])
  if (data.get("status")=="PRIVATE_HISTORY_CAPTURE_BLOCKED" and data.get("phase") in NODE_PHASES and data.get("code") in NODE_CODES and
     (data.get("sqlstate") is None or isinstance(data["sqlstate"],str) and re.fullmatch(r"[A-Z0-9]{5}",data["sqlstate"])) and
     (data["code"]=="SQL_ERROR")==bool(data.get("sqlstate"))):
   return Blocked(data["phase"],data["code"],data.get("sqlstate"))
 except (ValueError,TypeError,KeyError,IndexError,AttributeError):pass
 return Blocked("RUN_CAPTURE","CHILD_SIGKILL" if returncode==-9 else "CHILD_SIGABRT" if returncode==-6 else "PRICE_HISTORY_CAPTURE_FAILED")

def failure(error):
 if isinstance(error,Blocked):return error.report
 if isinstance(error,subprocess.TimeoutExpired):code="COMMAND_TIMEOUT"
 elif isinstance(error,MemoryError):code="ENOMEM"
 elif isinstance(error,OSError):code="OS_ERROR"
 elif type(error) is RuntimeError and str(error) in PROVISION_CODES:code=str(error)
 else:code="UNCLASSIFIED"
 return {"status":"PRIVATE_HISTORY_CAPTURE_BLOCKED","phase":phase,"code":code,"sqlstate":None}

def run(args, data=None, timeout=60, optional=False):
 p=subprocess.run(args,input=data,text=True,capture_output=True,timeout=timeout)
 if p.returncode:
  if optional and ("No such" in p.stderr or "no such" in p.stderr):return None
  # psql verbose emits SQLSTATE but never include its raw message.
  m=re.search(r"(?:ERROR|FATAL|PANIC):\s+([A-Z0-9]{5}):",p.stderr)
  raise Blocked(phase,"SQL_ERROR",m.group(1)) if m else Blocked(phase,"PRICE_HISTORY_COMMAND_FAILED")
 return p.stdout.strip()

def owned_file(path,directory=False):
 st=path.lstat()
 if st.st_uid!=os.getuid() or st.st_mode&0o077 or not (stat.S_ISDIR(st.st_mode) if directory else stat.S_ISREG(st.st_mode)):
  raise RuntimeError("PRICE_HISTORY_PRIVATE_PERMISSIONS")

def write_new(path,value):
 fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
 with os.fdopen(fd,"w") as out:out.write(value);out.flush();os.fsync(out.fileno())

def inspect(kind,name):
 s=run(["docker",kind,"inspect",name],optional=True)
 return json.loads(s)[0] if s is not None else None

def state():
 PRIVATE.mkdir(mode=0o700,exist_ok=True);owned_file(PRIVATE,True)
 p=PRIVATE/"state.json"
 if not p.exists():
  if inspect("container",NAME) or inspect("volume",VOLUME):raise RuntimeError("PRICE_HISTORY_UNOWNED_RESOURCE")
  write_new(p,json.dumps({k:secrets.token_hex(32) for k in ("owner","admin","writer","reader")}))
 owned_file(p);s=json.loads(p.read_text())
 if set(s)!={"owner","admin","writer","reader"} or not all(isinstance(v,str) and re.fullmatch("[a-f0-9]{64}",v) for v in s.values()):raise RuntimeError("PRICE_HISTORY_STATE")
 return s

# Only the bridge's immutable receipt and managed preview may pin extra copies.
# Never read or report connection secrets from process environment.
RESERVE=int(1.5*1024**3)
def free_bytes():
 return min(shutil.disk_usage("/workspaces").free,shutil.disk_usage("/").free)

def bridge_state_dir():
 # The installer uses Git metadata, including when checkout is a worktree.
 git_dir=pathlib.Path(run(["git","-C","/workspaces/uppulse-homologacao/missao9/codigo","rev-parse","--absolute-git-dir"]))
 root=git_dir/"uppulse-bridge"
 if not git_dir.is_absolute() or not root.is_dir() or root.is_symlink() or root.stat().st_uid!=os.getuid():raise RuntimeError("PRICE_HISTORY_STATE")
 return root

def protected_snapshots():
 root=bridge_state_dir()
 ids=set()
 receipt=root/"model-index-receipt.json"
 if receipt.exists():
  owned_file(receipt)
  data=json.loads(receipt.read_text())
  sid=(data.get("modelIndex") or {}).get("snapshotId","")
  if data.get("status")!="PRIVATE_HISTORY_CAPTURED" or data.get("missingProducts")!=0 or not re.fullmatch(r"[a-f0-9]{64}",sid):
   raise RuntimeError("PRICE_HISTORY_STATE")
  ids.add(sid)
 preview=root/"preview-5017.json"
 if preview.exists():
  st=preview.lstat()
  if st.st_uid!=os.getuid() or not stat.S_ISREG(st.st_mode):raise RuntimeError("PRICE_HISTORY_STATE")
  data=json.loads(preview.read_text());pid=data.get("pid")
  if type(pid) is not int or pid<=1:raise RuntimeError("PRICE_HISTORY_STATE")
  proc=pathlib.Path("/proc")/str(pid)
  try:
   stamp=(proc/"stat").read_text().rsplit(") ",1)[1].split()[19]
   if stamp==data.get("start"):
    values=[item.split(b"=",1)[1] for item in (proc/"environ").read_bytes().split(b"\x00") if item.startswith(b"UPPULSE_MODEL_INDEX_SNAPSHOT_ID=")]
    if len(values)!=1 or not re.fullmatch(rb"[a-f0-9]{64}",values[0]):raise RuntimeError("PRICE_HISTORY_STATE")
    ids.add(values[0].decode("ascii"))
  except FileNotFoundError:pass # stopped preview: the receipt still pins restart
 return sorted(ids)

def maintain_index(sql):
 global phase
 # Keep diagnostics compatible with the already-installed restricted bridge.
 phase="INSTALL_SCHEMA"
 before=free_bytes()
 if before<256*1024**2:raise RuntimeError("PRICE_HISTORY_DISK_RESERVE")
 ids=protected_snapshots()
 literal="ARRAY["+",".join("'"+x+"'" for x in ids)+"]::text[]"
 stats=json.loads(sql("""WITH active AS (SELECT snapshot_id FROM uppulse_model_index.active WHERE slot=1),
 rollback AS (SELECT id FROM uppulse_model_index.snapshots WHERE id<>(SELECT snapshot_id FROM active) ORDER BY observed_at DESC,id DESC LIMIT 1)
 SELECT json_build_object('partitioned',(SELECT relkind='p' FROM pg_class WHERE oid='uppulse_model_index.offers'::regclass),
 'total',coalesce(sum(offer_count),0),'kept',coalesce(sum(offer_count) FILTER (WHERE id=(SELECT snapshot_id FROM active) OR id=(SELECT id FROM rollback) OR id=ANY("""+literal+""")),0),
 'size',pg_total_relation_size('uppulse_model_index.offers')) FROM uppulse_model_index.snapshots;"""))
 if not stats["partitioned"] and 0<stats["kept"]<stats["total"]:
  estimate=(stats["size"]*stats["kept"]+stats["total"]-1)//stats["total"]
  # Reserve for one retained copy plus WAL, while leaving emergency headroom.
  if before<2*estimate+128*1024**2:
   phase="CHECK_DISK"
   raise RuntimeError("PRICE_HISTORY_DISK_RESERVE")
 result=json.loads(sql("SET lock_timeout='5s'; SET statement_timeout='480s'; SET maintenance_work_mem='64MB'; SET max_parallel_maintenance_workers=0; SELECT uppulse_model_index.compact_snapshots("+literal+");",timeout=500))
 result.update({"freeBeforeBytes":before,"freeAfterBytes":free_bytes()})
 return result

def provision():
 global phase
 phase="CHECK_DISK"
 if free_bytes()<RESERVE and not inspect("container",NAME):raise RuntimeError("PRICE_HISTORY_DISK_RESERVE")
 phase="VERIFY_STATE";s=state();v=inspect("volume",VOLUME);c=inspect("container",NAME)
 if v and (v.get("Labels") or {}).get(LABEL)!=s["owner"]:raise RuntimeError("PRICE_HISTORY_VOLUME_OWNER")
 if c and ((c["Config"].get("Labels") or {}).get(LABEL)!=s["owner"] or not v):raise RuntimeError("PRICE_HISTORY_CONTAINER_OWNER")
 phase="VERIFY_CONTAINER"
 if not c:
  clone=inspect("container","beupfree-catalog-pg17-audit")
  if not clone or not re.search(r"Database system identifier:\s*7699654111778938913\b",run(["docker","exec","beupfree-catalog-pg17-audit","pg_controldata","/var/lib/postgresql/data"])):raise RuntimeError("PRICE_HISTORY_SOURCE_FINGERPRINT")
  with socket.socket() as sock:sock.bind(("127.0.0.1",int(PORT)))
  if not v:run(["docker","volume","create","--label",LABEL+"="+s["owner"],VOLUME])
  ef=PRIVATE/"postgres.env";expected="POSTGRES_USER=postgres\nPOSTGRES_DB="+DB+"\nPOSTGRES_PASSWORD="+s["admin"]+"\n"
  if not ef.exists():write_new(ef,expected)
  owned_file(ef)
  if ef.read_text()!=expected:raise RuntimeError("PRICE_HISTORY_ENV")
  run(["docker","run","-d","--pull=never","--name",NAME,"--label",LABEL+"="+s["owner"],"--memory","512m","--cpus","0.75","--pids-limit","128","--publish","127.0.0.1:"+PORT+":5432","--volume",VOLUME+":/var/lib/postgresql/data","--env-file",str(ef),clone["Image"],"postgres","-c","shared_buffers=64MB","-c","max_connections=12","-c","work_mem=4MB"],timeout=120)
  c=inspect("container",NAME)
 if not c or (c["Config"].get("Labels") or {}).get(LABEL)!=s["owner"] or not any(m.get("Name")==VOLUME and m.get("Destination")=="/var/lib/postgresql/data" for m in c.get("Mounts",[])) or c["HostConfig"].get("PortBindings",{}).get("5432/tcp")!=[{"HostIp":"127.0.0.1","HostPort":PORT}]:raise RuntimeError("PRICE_HISTORY_CONTAINER_SCOPE")
 phase="START_CONTAINER"
 if not c["State"]["Running"]:run(["docker","start",NAME])
 phase="WAIT_READY"
 for _ in range(60):
  p=subprocess.run(["docker","exec",NAME,"pg_isready","-h","127.0.0.1","-U","postgres","-d",DB],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=5)
  if p.returncode==0:break
  time.sleep(1)
 else:raise RuntimeError("PRICE_HISTORY_NOT_READY")
 def sql(q,timeout=60):return run(["docker","exec","-i",NAME,"psql","-X","-qAt","-v","ON_ERROR_STOP=1","-v","VERBOSITY=verbose","-U","postgres","-d",DB],data=q,timeout=timeout)
 phase="VERIFY_DATABASE"
 if sql("SELECT current_database()='"+DB+"' AND current_setting('server_version_num')::int/10000=17 AND to_regclass('public.products') IS NULL AND to_regclass('public.offers') IS NULL;")!="t":raise RuntimeError("PRICE_HISTORY_DATABASE_SCOPE")
 phase="VERIFY_ROLES"
 for role,key in ((WRITER,"writer"),(READER,"reader")):
  if sql("SELECT count(*) FROM pg_roles WHERE rolname='"+role+"';")=="0":
   sql("CREATE ROLE "+role+" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '"+s[key]+"';")
  if sql("SELECT rolcanlogin AND NOT(rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls) AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=r.oid) FROM pg_roles r WHERE rolname='"+role+"';")!="t":raise RuntimeError("PRICE_HISTORY_ROLE")
 phase="REVOKE_DEFAULT"
 sql("REVOKE CONNECT,TEMP ON DATABASE "+DB+" FROM PUBLIC; GRANT CONNECT ON DATABASE "+DB+" TO "+WRITER+","+READER+"; REVOKE CREATE ON SCHEMA public FROM PUBLIC;")
 phase="INSTALL_SCHEMA"
 for name in ("uppulse-price-history.sql","uppulse-model-index.sql"):sql((ROOT/"scripts"/"sql"/name).read_text())
 phase="GRANT_ROLES"
 sql("GRANT USAGE ON SCHEMA uppulse_price_history,uppulse_model_index TO "+WRITER+","+READER+"; GRANT SELECT,INSERT ON ALL TABLES IN SCHEMA uppulse_price_history,uppulse_model_index TO "+WRITER+"; GRANT UPDATE ON uppulse_model_index.active TO "+WRITER+"; GRANT SELECT ON ALL TABLES IN SCHEMA uppulse_price_history,uppulse_model_index TO "+READER+";")
 retention=maintain_index(sql)
 phase="CHECK_DISK"
 if free_bytes()<RESERVE:raise RuntimeError("PRICE_HISTORY_DISK_RESERVE")
 return s,retention

def main():
 global phase
 phase="VALIDATE_SCOPE"
 if sys.argv!=[sys.argv[0],"--capture-private-preview"] or os.environ.get("CODESPACES")!="true" or not re.fullmatch("[a-f0-9]{40}",os.environ.get("UPPULSE_PREVIEW_SOURCE_SHA","")):raise RuntimeError("PRICE_HISTORY_EXPLICIT_SCOPE")
 s,retention=provision();env=dict(os.environ);env["UPPULSE_PRICE_HISTORY_DATABASE_URL"]="postgresql://"+WRITER+":"+s["writer"]+"@127.0.0.1:"+PORT+"/"+DB
 # The capture itself uses read-only connections for 5436 and 5437.
 phase="RUN_CAPTURE"
 p=subprocess.run(["node","--import","tsx","scripts/price-history-capture.ts","--capture-private-preview"],cwd=ROOT,env=env,capture_output=True,text=True,timeout=900)
 if p.returncode:raise node_failure(p.stderr,p.returncode)
 phase="CHECK_RESULT"
 result=json.loads(p.stdout)
 if result.get("status")!="PRIVATE_HISTORY_CAPTURED" or result.get("sourceDbWrites")!=0 or result.get("published")!=0:raise RuntimeError("PRICE_HISTORY_RESULT")
 result["modelRetention"]=retention
 print(json.dumps(result,ensure_ascii=False))
if __name__=="__main__":
 try:main()
 except Exception as error:print(json.dumps(failure(error)));sys.exit(1)
