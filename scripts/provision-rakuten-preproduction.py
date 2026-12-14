#!/usr/bin/env python3
"""Explicit local staging provisioner. Never touches the catalog clone or website."""
import argparse
import hashlib
import json
import os
import pathlib
import re
import secrets
import socket
import stat
import subprocess
import sys
import time

NAME = "beupfree-preproduction-pg17"
VOLUME = NAME + "-data"
LABEL = "com.uppulse.preproduction.owner"
DB = "uppulse_preproduction"
ROLE = "uppulse_stage_writer"
PORT = "5437"
ROOT = pathlib.Path(__file__).resolve().parents[1]
PRIVATE = pathlib.Path("/workspaces/uppulse-preproduction-private")
INBOX = pathlib.Path("/workspaces/uppulse-rakuten-inbox")

def fail(code):
    raise RuntimeError(code)

def run(args, *, data=None, timeout=60, optional=False):
    p = subprocess.run(args, input=data, text=True, capture_output=True, timeout=timeout)
    if p.returncode:
        if optional and ("No such" in p.stderr or "no such" in p.stderr):
            return None
        fail("PREPRODUCTION_COMMAND_FAILED")
    return p.stdout.strip()

def inspect(kind, name):
    value = run(["docker", kind, "inspect", name], optional=True)
    return None if value is None else json.loads(value)[0]

def private_file(path, text):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(text)
        f.flush()
        os.fsync(f.fileno())

def check_private(path, directory=False):
    st = path.lstat()
    if st.st_uid != os.getuid() or st.st_mode & 0o077 or not (
        stat.S_ISDIR(st.st_mode) if directory else stat.S_ISREG(st.st_mode)
    ):
        fail("PREPRODUCTION_PRIVATE_PERMISSIONS")

def owner_state():
    PRIVATE.mkdir(mode=0o700, exist_ok=True)
    check_private(PRIVATE, True)
    path = PRIVATE / "state.json"
    if not path.exists():
        if inspect("container", NAME) or inspect("volume", VOLUME):
            fail("PREPRODUCTION_UNOWNED_RESOURCE")
        state = {k: secrets.token_hex(32) for k in ("owner", "admin", "writer")}
        private_file(path, json.dumps(state))
    check_private(path)
    state = json.loads(path.read_text())
    if set(state) != {"owner", "admin", "writer"} or not all(isinstance(v, str) and re.fullmatch("[a-f0-9]{64}", v) for v in state.values()):
        fail("PREPRODUCTION_STATE_INVALID")
    return state

def provision():
    state = owner_state()
    owner = state["owner"]
    volume = inspect("volume", VOLUME)
    container = inspect("container", NAME)
    if volume and (volume.get("Labels") or {}).get(LABEL) != owner:
        fail("PREPRODUCTION_VOLUME_NOT_OWNED")
    if container and ((container["Config"].get("Labels") or {}).get(LABEL) != owner):
        fail("PREPRODUCTION_CONTAINER_NOT_OWNED")
    if container and not volume:
        fail("PREPRODUCTION_VOLUME_MISSING")
    if not container:
        # Use the already installed image from the verified audit clone.
        # No download, restart or changes to the existing clone.
        clone = inspect("container", "beupfree-catalog-pg17-audit")
        if not clone:
            fail("PREPRODUCTION_LOCAL_IMAGE_UNAVAILABLE")
        fingerprint = run(["docker", "exec", "beupfree-catalog-pg17-audit", "pg_controldata", "/var/lib/postgresql/data"])
        if not re.search(r"Database system identifier:\s*7699654111778938913\b", fingerprint):
            fail("PREPRODUCTION_CLONE_FINGERPRINT")
        with socket.socket() as sock:
            try:
                sock.bind(("127.0.0.1", int(PORT)))
            except OSError:
                fail("PREPRODUCTION_PORT_OCCUPIED")
        if not volume:
            run(["docker", "volume", "create", "--label", LABEL+"="+owner, VOLUME])
        envfile = PRIVATE / "postgres.env"
        expected = "POSTGRES_USER=postgres\nPOSTGRES_DB="+DB+"\nPOSTGRES_PASSWORD="+state["admin"]+"\n"
        if not envfile.exists():
            private_file(envfile, expected)
        check_private(envfile)
        if envfile.read_text() != expected:
            fail("PREPRODUCTION_ENV_MISMATCH")
        run(["docker","run","-d","--pull=never","--name",NAME,"--label",LABEL+"="+owner,
             "--memory","512m","--cpus","0.75","--pids-limit","128",
             "--publish","127.0.0.1:"+PORT+":5432",
             "--volume",VOLUME+":/var/lib/postgresql/data","--env-file",str(envfile),
             clone["Image"],"postgres","-c","shared_buffers=64MB","-c","max_connections=12",
             "-c","work_mem=4MB"], timeout=90)
        container = inspect("container", NAME)
    if not container or (container["Config"].get("Labels") or {}).get(LABEL) != owner:
        fail("PREPRODUCTION_CONTAINER_NOT_OWNED")
    if not any(m.get("Name")==VOLUME and m.get("Destination")=="/var/lib/postgresql/data" for m in container.get("Mounts", [])):
        fail("PREPRODUCTION_MOUNT_MISMATCH")
    if container["HostConfig"].get("PortBindings", {}).get("5432/tcp") != [{"HostIp":"127.0.0.1","HostPort":PORT}]:
        fail("PREPRODUCTION_BIND_MISMATCH")
    if not container["State"]["Running"]:
        run(["docker","start",NAME])
    for _ in range(60):
        p = subprocess.run(["docker","exec",NAME,"pg_isready","-h","127.0.0.1","-U","postgres","-d",DB],
                           stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=5)
        if p.returncode == 0:
            break
        time.sleep(1)
    else:
        fail("PREPRODUCTION_NOT_READY")
    def psql(sql):
        return run(["docker","exec","-i",NAME,"psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","postgres","-d",DB],data=sql)
    if psql("SELECT current_database()||':'||current_setting('server_version_num');").split(":")[0] != DB:
        fail("PREPRODUCTION_DATABASE_MISMATCH")
    version = psql("SHOW server_version_num;")
    if not version.isdigit() or int(version)//10000 != 17:
        fail("PREPRODUCTION_POSTGRES_VERSION")
    if psql("SELECT to_regclass('public.products') IS NULL AND to_regclass('public.offers') IS NULL;") != "t":
        fail("PREPRODUCTION_COMMERCIAL_TABLES_FORBIDDEN")
    existing = psql("SELECT count(*) FROM pg_roles WHERE rolname='"+ROLE+"';")
    if existing == "0":
        psql("CREATE ROLE "+ROLE+" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '"+state["writer"]+"';")
    elif existing != "1":
        fail("PREPRODUCTION_ROLE_MISMATCH")
    if psql("SELECT rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls) AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=r.oid) FROM pg_roles r WHERE rolname='"+ROLE+"';") != "t":
        fail("PREPRODUCTION_ROLE_PRIVILEGES")
    psql("REVOKE CONNECT ON DATABASE "+DB+" FROM PUBLIC; GRANT CONNECT ON DATABASE "+DB+" TO "+ROLE+"; REVOKE CREATE ON SCHEMA public FROM PUBLIC;")
    for filename in ("uppulse-preproduction-rakuten-stage.sql","uppulse-preproduction-price-stage.sql"):
        psql((ROOT / "scripts" / "sql" / filename).read_text())
    url = "postgresql://"+ROLE+":"+state["writer"]+"@127.0.0.1:"+PORT+"/"+DB
    return url

def preflight_existing(batch, digest, rows):
    """Recover only our existing local staging container; no new DB or schema."""
    if not re.fullmatch("[a-f0-9]{64}",batch) or not re.fullmatch("[a-f0-9]{64}",digest) or not isinstance(rows,int) or not 1<=rows<=200000:
        fail("PREPRODUCTION_BASELINE_INVALID")
    check_private(PRIVATE,True)
    check_private(PRIVATE/"state.json")
    state=owner_state()
    container=inspect("container",NAME)
    volume=inspect("volume",VOLUME)
    if not container or not volume:
        fail("PREPRODUCTION_EXISTING_RESOURCES_REQUIRED")
    if (container["Config"].get("Labels") or {}).get(LABEL)!=state["owner"] or (volume.get("Labels") or {}).get(LABEL)!=state["owner"]:
        fail("PREPRODUCTION_OWNER_MISMATCH")
    if not any(m.get("Name")==VOLUME and m.get("Destination")=="/var/lib/postgresql/data" for m in container.get("Mounts",[])):
        fail("PREPRODUCTION_MOUNT_MISMATCH")
    if container["HostConfig"].get("PortBindings",{}).get("5432/tcp")!=[{"HostIp":"127.0.0.1","HostPort":PORT}]:
        fail("PREPRODUCTION_BIND_MISMATCH")
    recovered=not container["State"]["Running"]
    if recovered:
        run(["docker","start",NAME])
    # Authenticate over the exact host TCP endpoint used by the rehearsal.
    # Password is supplied to the child only via environment, never argv.
    env=dict(os.environ)
    env["PGPASSWORD"]=state["writer"]
    sql=("SELECT (current_database()='uppulse_preproduction' AND current_user='uppulse_stage_writer' "
         "AND current_setting('server_version_num')::int/10000=17 "
         "AND to_regclass('public.products') IS NULL AND to_regclass('public.offers') IS NULL "
         "AND NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=current_user AND "
         "(rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)) "
         "AND EXISTS(SELECT 1 FROM uppulse_stage.rakuten_batches WHERE batch_id='"+batch+
         "' AND offers_hash='"+digest+"' AND row_count="+str(rows)+") "
         "AND (SELECT count(*) FROM uppulse_stage.rakuten_offers WHERE batch_id='"+batch+"')="+str(rows)+");")
    # Node pg is already installed; use it instead of requiring host psql.
    js=("const pg=require('pg');(async()=>{const c=new pg.Client({host:'127.0.0.1',port:5437,"
        "database:'uppulse_preproduction',user:'uppulse_stage_writer',password:process.env.PGPASSWORD,"
        "connectionTimeoutMillis:3000,statement_timeout:15000});try{await c.connect();"
        "const r=await c.query(process.argv[1]);if(Object.values(r.rows[0]||{})[0]!==true)process.exitCode=2;"
        "}catch(e){process.exitCode=['ECONNREFUSED','57P03','ECONNRESET'].includes(e.code)?3:4;}"
        "finally{await c.end().catch(()=>{});}})().catch(()=>{process.exitCode=4});")
    for _ in range(30):
        p=subprocess.run(["node","-e",js,sql],cwd=ROOT,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=25)
        if p.returncode==0:
            return {"status":"PREPRODUCTION_READY","recovered":recovered,"port":int(PORT),"baselineRows":rows}
        if p.returncode!=3:
            fail("PREPRODUCTION_BASELINE_OR_AUTH_FAILED")
        time.sleep(2)
    fail("PREPRODUCTION_NOT_READY")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--provision-local", action="store_true", required=True)
    parser.add_argument("--plan", required=True)
    parser.add_argument("--batch", required=True)
    parser.add_argument("--hash", required=True)
    parser.add_argument("--rows", required=True, type=int)
    a = parser.parse_args()
    plan = pathlib.Path(a.plan).resolve(strict=True)
    if not plan.is_relative_to(INBOX.resolve(strict=True)) or not plan.is_dir() or not re.fullmatch("[a-f0-9]{64}",a.batch) or not re.fullmatch("[a-f0-9]{64}",a.hash) or not 1 <= a.rows <= 200000:
        fail("PREPRODUCTION_PLAN_INVALID")
    m = json.loads((plan/"manifest.json").read_text())
    if m.get("batchId") != a.batch or m.get("offersHash") != a.hash or m.get("rows") != a.rows or m.get("publicationAllowed") is not False:
        fail("PREPRODUCTION_PLAN_MISMATCH")
    h = hashlib.sha256()
    with (plan/"offers.jsonl").open("rb") as f:
        for chunk in iter(lambda: f.read(1024*1024), b""):
            h.update(chunk)
    if h.hexdigest() != a.hash:
        fail("PREPRODUCTION_PLAN_HASH")
    url = provision()
    env = dict(os.environ)
    env["UPPULSE_PREPRODUCTION_DATABASE_URL"] = url
    argv = ["node","--import","tsx","scripts/rakuten-persist-entry.ts",str(plan),a.batch,a.hash,str(a.rows)]
    # The same committed batch must be replayable without any duplicate writes.
    for attempt in range(2):
        proc = subprocess.run(argv, cwd=ROOT, env=env, capture_output=True, text=True, timeout=600)
        if proc.returncode:
            fail("PREPRODUCTION_PERSIST_FAILED")
        result = json.loads(proc.stdout)
        if result.get("rows") != a.rows or result.get("batchId") != a.batch or result.get("published") != 0 or result.get("publicationAllowed") is not False:
            fail("PREPRODUCTION_PERSIST_RESULT")
        if attempt == 1 and result.get("status") != "PREPRODUCTION_ALREADY_STAGED":
            fail("PREPRODUCTION_REPLAY_FAILED")
        print(json.dumps(result), flush=True)
    print(json.dumps({"status":"PREPRODUCTION_VERIFIED","rows":a.rows,"port":int(PORT),"replay":"PASS","commercialWrites":0,"published":0}),flush=True)

if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        code = str(e)
        print("PREPRODUCTION_BLOCKED: "+(code if re.fullmatch(r"PREPRODUCTION_[A-Z_]+",code) else "LOCAL_EXECUTION_FAILED"),file=sys.stderr)
        sys.exit(1)
