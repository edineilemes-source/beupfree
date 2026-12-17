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

def run(args, data=None, timeout=60, optional=False):
 p=subprocess.run(args,input=data,text=True,capture_output=True,timeout=timeout)
 if p.returncode:
  if optional and ("No such" in p.stderr or "no such" in p.stderr):return None
  raise RuntimeError("PRICE_HISTORY_COMMAND_FAILED")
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

def provision():
 if min(shutil.disk_usage("/workspaces").free,shutil.disk_usage("/").free)<int(1.5*1024**3):raise RuntimeError("PRICE_HISTORY_DISK_RESERVE")
 s=state();v=inspect("volume",VOLUME);c=inspect("container",NAME)
 if v and (v.get("Labels") or {}).get(LABEL)!=s["owner"]:raise RuntimeError("PRICE_HISTORY_VOLUME_OWNER")
 if c and ((c["Config"].get("Labels") or {}).get(LABEL)!=s["owner"] or not v):raise RuntimeError("PRICE_HISTORY_CONTAINER_OWNER")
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
 if not c["State"]["Running"]:run(["docker","start",NAME])
 for _ in range(60):
  p=subprocess.run(["docker","exec",NAME,"pg_isready","-h","127.0.0.1","-U","postgres","-d",DB],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=5)
  if p.returncode==0:break
  time.sleep(1)
 else:raise RuntimeError("PRICE_HISTORY_NOT_READY")
 def sql(q):return run(["docker","exec","-i",NAME,"psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","postgres","-d",DB],data=q)
 if sql("SELECT current_database()='"+DB+"' AND current_setting('server_version_num')::int/10000=17 AND to_regclass('public.products') IS NULL AND to_regclass('public.offers') IS NULL;")!="t":raise RuntimeError("PRICE_HISTORY_DATABASE_SCOPE")
 for role,key in ((WRITER,"writer"),(READER,"reader")):
  if sql("SELECT count(*) FROM pg_roles WHERE rolname='"+role+"';")=="0":
   sql("CREATE ROLE "+role+" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '"+s[key]+"';")
  if sql("SELECT rolcanlogin AND NOT(rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls) AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=r.oid) FROM pg_roles r WHERE rolname='"+role+"';")!="t":raise RuntimeError("PRICE_HISTORY_ROLE")
 sql("REVOKE CONNECT,TEMP ON DATABASE "+DB+" FROM PUBLIC; GRANT CONNECT ON DATABASE "+DB+" TO "+WRITER+","+READER+"; REVOKE CREATE ON SCHEMA public FROM PUBLIC;")
 for name in ("uppulse-price-history.sql","uppulse-model-index.sql"):sql((ROOT/"scripts"/"sql"/name).read_text())
 sql("GRANT USAGE ON SCHEMA uppulse_price_history,uppulse_model_index TO "+WRITER+","+READER+"; GRANT SELECT,INSERT ON ALL TABLES IN SCHEMA uppulse_price_history,uppulse_model_index TO "+WRITER+"; GRANT UPDATE ON uppulse_model_index.active TO "+WRITER+"; GRANT SELECT ON ALL TABLES IN SCHEMA uppulse_price_history,uppulse_model_index TO "+READER+";")
 return s

def main():
 if sys.argv!=[sys.argv[0],"--capture-private-preview"] or os.environ.get("CODESPACES")!="true" or not re.fullmatch("[a-f0-9]{40}",os.environ.get("UPPULSE_PREVIEW_SOURCE_SHA","")):raise RuntimeError("PRICE_HISTORY_EXPLICIT_SCOPE")
 s=provision();env=dict(os.environ);env["UPPULSE_PRICE_HISTORY_DATABASE_URL"]="postgresql://"+WRITER+":"+s["writer"]+"@127.0.0.1:"+PORT+"/"+DB
 # The capture itself uses read-only connections for 5436 and 5437.
 p=subprocess.run(["node","--import","tsx","scripts/price-history-capture.ts","--capture-private-preview"],cwd=ROOT,env=env,capture_output=True,text=True,timeout=900)
 if p.returncode:raise RuntimeError("PRICE_HISTORY_CAPTURE_FAILED")
 result=json.loads(p.stdout)
 if result.get("status")!="PRIVATE_HISTORY_CAPTURED" or result.get("sourceDbWrites")!=0 or result.get("published")!=0:raise RuntimeError("PRICE_HISTORY_RESULT")
 print(json.dumps(result,ensure_ascii=False))
if __name__=="__main__":
 try:main()
 except Exception:print("PRICE_HISTORY_PROVISION_BLOCKED",file=sys.stderr);sys.exit(1)
