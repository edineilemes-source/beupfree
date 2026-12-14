#!/usr/bin/env python3
"""Private commercial catalog; copies only the schema of the audited clone."""
import argparse, fcntl, hashlib, json, os, re, runpy, subprocess, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
DB="uppulse_rakuten_catalog_preview"
ROLE="uppulse_rakuten_preview_writer"
CLONE="beupfree-catalog-pg17-audit"
DEST="beupfree-preproduction-pg17"
TABLES="brands,commerce_providers,commerce_merchants,commerce_feeds,products,external_product_identities,product_variants,offers,product_images,commerce_raw_feed_items,offer_promotion_evidence,product_catalog_classifications,product_variant_normalizations,catalog_search_products,rakuten_preview_journal"
def fail(s): raise RuntimeError(s)
def run(args,data=None,timeout=120):
    p=subprocess.run(args,input=data,text=True,capture_output=True,timeout=timeout)
    if p.returncode: fail("PREVIEW_DOCKER_OR_SQL_FAILED")
    return p.stdout.strip()
def sql(db,s):
    return run(["docker","exec","-i",DEST,"psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","postgres","-d",db],s)
def main():
    p=argparse.ArgumentParser()
    for arg in ("stage","plan","refresh","acquisition","batch","stage-hash","offers-hash"):p.add_argument("--"+arg,required=True)
    p.add_argument("--rows",required=True,type=int)
    p.add_argument("--reclaim-aborted-preview",action="store_true",help="Compact only verified empty tables in the private preview")
    a=p.parse_args()
    inbox=Path("/workspaces/uppulse-rakuten-inbox").resolve(strict=True)
    for k in ("stage","plan","refresh","acquisition"):
        v=Path(getattr(a,k)).resolve(strict=True)
        if not v.is_relative_to(inbox):fail("PREVIEW_PATH")
        setattr(a,k,str(v))
    if not all(re.fullmatch("[a-f0-9]{64}",v) for v in (a.batch,a.stage_hash,a.offers_hash)) or not 1<=a.rows<=200000:fail("PREVIEW_ARGS")
    m=runpy.run_path(str(ROOT/"scripts/provision-rakuten-preproduction.py"))
    # Serialize provision/import attempts on the dedicated preview only.
    m["check_private"](m["PRIVATE"],True)
    lock=os.open(m["PRIVATE"]/".catalog-preview.lock",os.O_CREAT|os.O_RDWR|os.O_NOFOLLOW,0o600)
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    print(json.dumps(m["preflight_existing"](a.batch,a.offers_hash,a.rows)),flush=True)
    state=m["owner_state"]()
    marker="uppulse-private-rakuten-preview:"+state["owner"]
    password=hashlib.sha256((state["writer"]+":rakuten-preview-v1").encode()).hexdigest()
    if sql("postgres","SELECT count(*) FROM pg_database WHERE datname='"+DB+"';")=="0":
        sql("postgres","CREATE DATABASE "+DB+";")
        sql("postgres","COMMENT ON DATABASE "+DB+" IS '"+marker+"'; REVOKE ALL ON DATABASE "+DB+" FROM PUBLIC;")
    if sql("postgres","SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname='"+DB+"';")!=marker:fail("PREVIEW_DATABASE_NOT_OWNED")
    if sql(DB,"SELECT count(*) FROM information_schema.tables WHERE table_schema='public';")=="0":
        control=run(["docker","exec",CLONE,"pg_controldata","/var/lib/postgresql/data"])
        if not re.search(r"Database system identifier:\s*7699654111778938913\b",control):fail("PREVIEW_CLONE_FINGERPRINT")
        dump=run(["docker","exec",CLONE,"sh","-c",'u="$POSTGRES_USER"; if [ -z "$u" ]; then u=postgres; fi; exec pg_dump --schema-only --no-owner --no-privileges --no-publications --no-subscriptions -U "$u" -d uppulse_catalog'],timeout=180)
        run(["docker","exec","-i",DEST,"psql","-X","-q","-v","ON_ERROR_STOP=1","--single-transaction","-U","postgres","-d",DB],dump+"\n",timeout=180)
    if sql("postgres","SELECT count(*) FROM pg_roles WHERE rolname='"+ROLE+"';")=="0":
        sql("postgres","CREATE ROLE "+ROLE+" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '"+password+"';")
    if sql("postgres","SELECT rolcanlogin AND NOT(rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls) AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=r.oid) FROM pg_roles r WHERE rolname='"+ROLE+"';")!="t":fail("PREVIEW_ROLE")
    sql(DB,"CREATE TABLE IF NOT EXISTS public.rakuten_preview_journal(batch_id text PRIMARY KEY,offers_hash text NOT NULL,source_hash text NOT NULL,report jsonb NOT NULL); REVOKE ALL ON DATABASE "+DB+" FROM PUBLIC; GRANT CONNECT ON DATABASE "+DB+" TO "+ROLE+"; REVOKE CREATE ON SCHEMA public FROM PUBLIC; GRANT USAGE ON SCHEMA public TO "+ROLE+"; GRANT SELECT,INSERT ON "+",".join("public."+t for t in TABLES.split(","))+" TO "+ROLE+";")
    # The source schema can predate the approved regular-price migration.
    # Only an empty, owner-marked PRIVATE preview may receive this migration.
    defs=json.loads(sql(DB,"SELECT coalesce(json_object_agg(conname,pg_get_constraintdef(oid)),'{}'::json)::text FROM pg_constraint WHERE conrelid IN ('public.offer_promotion_evidence'::regclass,'public.catalog_search_products'::regclass) AND contype='c';"))
    names=("chk_offer_promotion_price_order","chk_offer_promotion_discount","chk_catalog_search_prices","chk_catalog_search_discount")
    if any(k not in defs for k in names):fail("PREVIEW_PRICE_CONSTRAINTS_UNKNOWN")
    if not all("REGULAR_PRICE" in defs[k] for k in names):
        # Refuse unexpected definitions and never migrate a populated database.
        if not all(("REGULAR_PRICE" in defs[k]) or (("old_price" in defs[k] or "previous_price" in defs[k]) and "current_price" in defs[k]) or ("discount_percent" in defs[k] and "> (0)" in defs[k]) or ("discount_percent" in defs[k] and "> 0" in defs[k]) for k in names):
            fail("PREVIEW_PRICE_CONSTRAINTS_UNKNOWN")
        for t in ("products","offers","offer_promotion_evidence","catalog_search_products"):
            if sql(DB,"SELECT EXISTS(SELECT 1 FROM public."+t+" LIMIT 1);")!="f":fail("PREVIEW_MIGRATION_NOT_EMPTY")
        sql(DB,(ROOT/"migrations/0014_regular_price_offer_evidence.sql").read_text())
        print(json.dumps({"status":"PRIVATE_REGULAR_PRICE_SCHEMA_APPLIED"}),flush=True)
    else:
        print(json.dumps({"status":"PRIVATE_REGULAR_PRICE_SCHEMA_READY"}),flush=True)
    if a.reclaim_aborted_preview:
        # Never compact a successful import or any table containing visible rows.
        if sql(DB,"SELECT EXISTS(SELECT 1 FROM public.rakuten_preview_journal);")!="f":
            fail("PREVIEW_RECLAIM_COMMITTED_BATCH")
        if sql("postgres","SELECT count(*) FROM pg_stat_activity WHERE datname='"+DB+"';")!="0":
            fail("PREVIEW_RECLAIM_ACTIVE_CONNECTIONS")
        for t in TABLES.split(","):
            if sql(DB,"SELECT EXISTS(SELECT 1 FROM public."+t+" LIMIT 1);")!="f":
                fail("PREVIEW_RECLAIM_NONEMPTY")
        before=int(sql(DB,"SELECT pg_database_size(current_database());"))
        for t in TABLES.split(","):
            sql(DB,"VACUUM (FULL, ANALYZE) public."+t+";")
        after=int(sql(DB,"SELECT pg_database_size(current_database());"))
        print(json.dumps({"status":"PRIVATE_ABORTED_STORAGE_RECLAIMED","beforeBytes":before,"afterBytes":after}),flush=True)
    disk=os.statvfs("/workspaces")
    free=disk.f_bavail*disk.f_frsize
    print(json.dumps({"status":"PREVIEW_DISK_CHECK","freeMiB":free//(1024**2),"minimumMiB":2560}),flush=True)
    if free<2560*1024**2:fail("PREVIEW_INSUFFICIENT_DISK")
    env=dict(os.environ)
    env["UPPULSE_RAKUTEN_PREVIEW_DATABASE_URL"]="postgresql://"+ROLE+":"+password+"@127.0.0.1:5437/"+DB
    cmd=["node","--import","tsx","scripts/rakuten-catalog-preview.ts",a.stage,a.plan,a.refresh,a.acquisition,a.batch,a.stage_hash,a.offers_hash,str(a.rows)]
    for i in range(2):
        out=subprocess.run(cmd,cwd=ROOT,env=env,text=True,stdout=subprocess.PIPE,timeout=1800)
        if out.returncode:fail("PREVIEW_IMPORT_FAILED")
        report=json.loads(out.stdout)
        if report.get("offers")!=a.rows or report.get("published")!=0 or report.get("publicationAllowed") is not False:fail("PREVIEW_REPORT")
        if i==1 and report.get("status")!="PRIVATE_CATALOG_ALREADY_IMPORTED":fail("PREVIEW_REPLAY")
        print(json.dumps(report,indent=2),flush=True)
if __name__=="__main__":
    try:main()
    except Exception as e:
        s=str(e)
        print("RAKUTEN_PRIVATE_PREVIEW_BLOCKED: "+(s if re.fullmatch("PREVIEW_[A-Z_]+",s) else "LOCAL_EXECUTION_FAILED"),file=sys.stderr);sys.exit(1)
