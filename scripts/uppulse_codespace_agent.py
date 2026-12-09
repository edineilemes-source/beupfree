#!/usr/bin/env python3
"""UpPulse Codespaces bridge: allowlisted GitHub Issues, no remote shell."""
import fcntl,json,os,pathlib,re,shutil,signal,subprocess,tempfile,time,threading
from urllib.parse import quote
R=pathlib.Path("/workspaces/uppulse-homologacao/missao9/codigo")
S=pathlib.Path(os.environ.get("UPPULSE_BRIDGE_STATE_DIR",str(pathlib.Path.home()/".local/state/uppulse-bridge")))
S.mkdir(parents=True,exist_ok=True)
VERSION="1.4.6"
MAIN_BRANCH="main"
QUEUE_LOCK=threading.Lock()
SNAPSHOT_LOCK=threading.Lock()
FAST_ACTIONS={"STATUS","DIAGNOSTICO","CATALOGO","PREVIEW","PARAR PREVIEW"}
AUDIT_BRANCH="feat/uppulse-conhecimento-auditoria-feeds-reais-20261130"
PREVIEW_37_BRANCH="feat/uppulse-37-marcas-21-esportes-20261130"
HOMOLOG_BRANCH="homolog/uppulse-consolidado-20261201"
REPO="edineilemes-source/beupfree"
BRANCH="feat/uppulse-missao10-supercatalogo"
PORTS={5011,5012,5013,5014,5015,5016}
TESTS=["server/productIntelligence/customerKnowledge.test.ts","server/productIntelligence/technicalPresentation.test.ts","server/productIntelligence/technicalNormalization.test.ts","server/productIntelligence/reportReconciliation.test.ts"]
PROFILES={"basic","unit","build","ui"}
# Only named profiles; never accept an executable command from an issue.
def cmd(args,cwd=R,timeout=150,check=True,**kw):
 p=subprocess.run(args,cwd=cwd,capture_output=True,text=True,timeout=timeout,**kw)
 if check and p.returncode:
  operation="_".join(str(x).upper().replace("-","_") for x in args[:3])
  operation=re.sub(r"[^A-Z0-9_]","",operation)[:65]
  raise RuntimeError("COMMAND_FAILED_"+operation+"_"+str(p.returncode))
 return p.stdout.strip()
def gh(*args):return cmd(["gh",*args],timeout=45)
def report(n,msg):gh("issue","comment",str(n),"--repo",REPO,"--body",msg[:3000])
def seen():
 try:return set(json.loads((S/"done.json").read_text()))
 except (OSError,ValueError):return set()
def mark(n):
 # Claim once across both independent lanes, persisting before execution.
 with QUEUE_LOCK:
  state=seen()
  if n in state:return False
  state.add(n)
  tmp=S/"done.tmp";tmp.write_text(json.dumps(sorted(state)));tmp.replace(S/"done.json")
  return True
def parse(action,body):
 if action in {"STATUS","DIAGNOSTICO","CATALOGO","MASTER_OLYMPIKUS","AUDITAR_WORKTREE"}:
  if body.strip() not in ("","{}"):raise ValueError("STATUS_DOES_NOT_TAKE_ARGUMENTS")
  return {}
 try:d=json.loads(body)
 except (TypeError,ValueError):raise ValueError("BAD_JSON")
 if action=="ATUALIZAR_PRECOS_AWIN_CLONE":
  if not isinstance(d,dict) or set(d)!={"commit","merchant","feeds","confirm"} or d["confirm"]!="APPLY_AUDITED_CLONE":raise ValueError("PRICE_EXPLICIT_CLONE_APPROVAL_REQUIRED")
  if not isinstance(d["commit"],str) or not re.fullmatch(r"[0-9a-f]{40}",d["commit"]) or not isinstance(d["merchant"],str) or not re.fullmatch(r"\d{2,12}",d["merchant"]):raise ValueError("PRICE_SCOPE_INVALID")
  if not isinstance(d["feeds"],dict) or not 1<=len(d["feeds"])<=3 or any(not re.fullmatch(r"\d{2,12}",k) or type(v) is not int or not 1<=v<=10000 for k,v in d["feeds"].items()):raise ValueError("PRICE_BATCH_INVALID")
  return d
 if action in {"DIAGNOSTICAR_FEEDS_AWIN","PLANEJAR_ATUALIZACAO_AWIN","PLANEJAR_PRESENCA_AWIN"}:
  expected={"merchant"} if action=="DIAGNOSTICAR_FEEDS_AWIN" else {"commit","merchant"} if action=="PLANEJAR_PRESENCA_AWIN" else {"commit","merchant","feed"}
  if not isinstance(d,dict) or set(d)!=expected:raise ValueError("BAD_PARAMETERS")
  for k in expected:
   if not isinstance(d[k],str) or not re.fullmatch(r"[0-9a-f]{40}" if k=="commit" else r"\d{2,12}",d[k]):raise ValueError("INVALID_REFRESH_SCOPE")
  if action=="PLANEJAR_PRESENCA_AWIN" and d["merchant"]!="17697":raise ValueError("PRESENCE_MERCHANT_NOT_HOMOLOGATED")
  return d
 if action=="AUDITAR_FEEDS_AWIN":
  if not isinstance(d,dict) or set(d)!={"commit","merchant"}:raise ValueError("BAD_PARAMETERS")
  if not isinstance(d["commit"],str) or not re.fullmatch(r"[0-9a-f]{40}",d["commit"]):raise ValueError("BAD_SHA")
  if not isinstance(d["merchant"],str) or not re.fullmatch(r"\d{2,12}",d["merchant"]):raise ValueError("INVALID_PARTNER_SOURCE")
  return d
 if action=="INTEGRAR_AWIN":
  if not isinstance(d,dict) or set(d)!={"merchant","feedId"}:raise ValueError("BAD_PARAMETERS")
  if any(not isinstance(d[key],str) or not re.fullmatch(r"\d{2,12}",d[key]) for key in ("merchant","feedId")):
   raise ValueError("INVALID_PARTNER_SOURCE")
  return d
 expected={"commit"} if action in {"VALIDAR","AUDITAR_NOMES"} else {"commit","port"} if action=="PREVIEW" else {"port"}
 optional={"profile","branch"} if action in {"PREVIEW","VALIDAR"} else {"branch"} if action=="AUDITAR_NOMES" else set()
 if not isinstance(d,dict) or not (expected<=set(d) and set(d)<=expected|optional):raise ValueError("BAD_PARAMETERS")
 if "profile" in d and (not isinstance(d["profile"],str) or d["profile"] not in PROFILES):raise ValueError("BAD_PROFILE")
 if "branch" in d:
  selected=d["branch"]
  allowed=(
   (action=="PREVIEW" and d.get("port")==5015 and selected in {PREVIEW_37_BRANCH,HOMOLOG_BRANCH}) or
   (action=="PREVIEW" and d.get("port")==5016 and selected==MAIN_BRANCH) or
   (action=="VALIDAR" and selected in {HOMOLOG_BRANCH,MAIN_BRANCH}) or
   (action=="AUDITAR_NOMES" and selected==HOMOLOG_BRANCH)
  )
  if not allowed:raise ValueError("PREVIEW_BRANCH_OR_PORT_NOT_ALLOWED")
 if "commit" in d and (not isinstance(d["commit"],str) or not re.fullmatch(r"[0-9a-f]{40}",d["commit"])):raise ValueError("BAD_SHA")
 if "port" in d and (type(d["port"]) is not int or d["port"] not in PORTS):raise ValueError("BAD_PORT")
 return d
def snapshot(sha,branch=BRANCH):
 if branch not in {BRANCH,AUDIT_BRANCH,PREVIEW_37_BRANCH,HOMOLOG_BRANCH,MAIN_BRANCH}:raise ValueError("SNAPSHOT_BRANCH_NOT_ALLOWED")
 # FETCH_HEAD is shared; only serialize the short Git metadata operation.
 with SNAPSHOT_LOCK:
  cmd(["git","fetch","--no-tags","origin",branch])
  remote=cmd(["git","rev-parse","refs/remotes/origin/"+branch])
  if branch==MAIN_BRANCH and sha!=remote:raise RuntimeError("MAIN_PREVIEW_REQUIRES_CURRENT_SHA")
  cmd(["git","merge-base","--is-ancestor",sha,remote])
 path=pathlib.Path(tempfile.mkdtemp(prefix="uppulse-bridge-",dir="/tmp"))
 try:
  # No checkout, reset, merge, apply or changes to the user's working tree.
  with subprocess.Popen(["git","archive",sha],cwd=R,stdout=subprocess.PIPE) as archive:
   extract=subprocess.run(["tar","-x","-C",str(path)],stdin=archive.stdout,timeout=90)
   if extract.returncode or archive.wait():raise RuntimeError("SNAPSHOT_FAILED")
  modules=R/"node_modules"
  if not modules.is_dir():raise RuntimeError("DEPENDENCIES_MISSING")
  (path/"node_modules").symlink_to(modules,target_is_directory=True)
  return path
 except BaseException:
  shutil.rmtree(path,ignore_errors=True);raise
def validate(path,profile="basic"):
 if profile not in PROFILES:raise ValueError("BAD_PROFILE")
 safe_env=dict(os.environ)
 safe_env.update({"RESEARCH_PAID_ENABLED":"false","RESEARCH_POSTGRES_HOMOLOGATED":"false",
  "UPPULSE_DISABLE_EXTERNAL_JOBS":"true"})
 safe_env.pop("OPENAI_API_KEY",None);safe_env.pop("TAVILY_API_KEY",None)
 cmd(["npm","run","check"],cwd=path,timeout=240,env=safe_env)
 if profile=="basic":
  cmd(["node","--import","tsx","--test",*TESTS],cwd=path,timeout=240,env=safe_env)
 elif profile in {"unit","build","ui"}:
  cmd(["npm","run","test:unit"],cwd=path,timeout=600,env=safe_env)
 if profile in {"build","ui"}:
  cmd(["npm","run","build"],cwd=path,timeout=600,env=safe_env)
 # UI browser testing runs only after PREVIEW starts the local HTTP service.
 return "TypeScript, "+profile+" profile passed"
def process_stamp(pid):
 try:return pathlib.Path("/proc/"+str(pid)+"/stat").read_text().split(") ")[1].split()[19]
 except (OSError,IndexError):return ""
def own(port):
 try:
  d=json.loads((S/("preview-"+str(port)+".json")).read_text())
  return d if process_stamp(d["pid"])==d["start"] and d["start"] else None
 except (OSError,ValueError,KeyError):return None
def catalog_database():
 # No automatic start/stop/recreate. Validate the current live catalog before selecting a DB.
 candidates=("beupfree-catalog-pg17-audit","beupfree-recovery-postgres","beupfree-catalog-pg17")
 verified=[]
 for container in candidates:
  if cmd(["docker","inspect","-f","{{.State.Status}}",container],timeout=10,check=False)!="running":continue
  envlines=cmd(["docker","inspect","--format","{{json .Config.Env}}",container],timeout=10)
  vars=dict(x.split("=",1) for x in json.loads(envlines) if "=" in x)
  username=vars.get("POSTGRES_USER","postgres")
  password=vars.get("POSTGRES_PASSWORD")
  if container=="beupfree-catalog-pg17-audit":
   # Only accept the audited recovery clone from this incident, not an empty
   # PostgreSQL or an arbitrary container that happens to have the same name.
   control=cmd(["docker","exec",container,"pg_controldata","/var/lib/postgresql/data"],timeout=15,check=False)
   if not re.search(r"Database system identifier:\s*7699654111778938913\b",control):continue
   # Clone was started without POSTGRES_PASSWORD because its PGDATA already
   # existed. Reuse the original container's credential, never print it.
   original_env=cmd(["docker","inspect","--format","{{json .Config.Env}}","beupfree-catalog-pg17"],timeout=10,check=False)
   try:original_vars=dict(x.split("=",1) for x in json.loads(original_env) if "=" in x)
   except (ValueError,TypeError):continue
   if original_vars.get("POSTGRES_USER","postgres")!=username:continue
   password=original_vars.get("POSTGRES_PASSWORD")
  if not password:continue
  published=cmd(["docker","port",container,"5432"],timeout=10,check=False).splitlines()
  port=published[0].rsplit(":",1)[-1] if published else ""
  if not port.isdecimal():
   # Container address for an existing Docker bridge; never create a network or port.
   port="5432"
   address=cmd(["docker","inspect","-f","{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}",container],timeout=10,check=False)
   if not re.fullmatch(r"(?:[0-9]{1,3}\.){3}[0-9]{1,3}",address):continue
  else:address="127.0.0.1"
  for database in ("uppulse_catalog","postgres"):
   query="SELECT (SELECT count(*) FROM public.products)::bigint, (SELECT count(*) FROM public.offers)::bigint"
   observed=cmd(["docker","exec",container,"psql","-U",username,"-d",database,
    "-X","-A","-t","-F","|","-v","ON_ERROR_STOP=1","-c",query],timeout=20,check=False)
   parts=observed.strip().split("|")
   if len(parts)!=2 or not all(x.isdecimal() for x in parts):continue
   products,offers=map(int,parts)
   if products<1000 or offers<1000:continue
   if container=="beupfree-catalog-pg17-audit":
    # Real recovery was independently inspected and matched exactly:
    # products=33520, offers=102018, search=16945. Fail closed if
    # a different/empty database is mounted at the same container name.
    if database!="uppulse_catalog" or products<33520 or offers<102018:continue
    # After each merchant onboarding, totals grow; never reject a valid clone
    # simply because another catalog was safely added.
    observed_catalog=cmd(["docker","exec",container,"psql","-U",username,"-d",database,
     "-X","-A","-t","-v","ON_ERROR_STOP=1","-c",
     "SELECT count(*) FROM public.catalog_search_products"],timeout=20,check=False)
    if not observed_catalog.strip().isdecimal() or int(observed_catalog)<16945:continue
   verified.append((container,address,port,database,username,password,products,offers))
 if len(verified)!=1:raise RuntimeError("CATALOG_DATABASE_NOT_UNIQUELY_VERIFIED")
 return verified[0]
def db_url():
 container,address,port,database,username,password,_,_=catalog_database()
 return "postgresql://"+quote(username,safe="")+":"+quote(password,safe="")+"@"+address+":"+port+"/"+database
def serve(sha,port,profile="basic",branch=BRANCH):
 if port==5016 and branch!=MAIN_BRANCH:raise RuntimeError("MAIN_PREVIEW_BRANCH_REQUIRED")
 if branch in {PREVIEW_37_BRANCH,HOMOLOG_BRANCH,MAIN_BRANCH}:
  if port!=(5016 if branch==MAIN_BRANCH else 5015):raise RuntimeError("PREVIEW_37_PORT_NOT_ALLOWED")
  container,_,dbport,database,_,_,_,_=catalog_database()
  if container!="beupfree-catalog-pg17-audit" or dbport!="5436" or database!="uppulse_catalog":
   raise RuntimeError("PREVIEW_VERIFIED_CLONE_REQUIRED")
 prior=own(port)
 if prior:
  if prior["commit"]==sha:return "Preview already running on port "+str(port)
  raise RuntimeError("PORT_MANAGED_BY_DIFFERENT_COMMIT")
 if cmd(["ss","-ltnH","sport","=",":"+str(port)],check=False):raise RuntimeError("PORT_OCCUPIED_DO_NOT_KILL")
 path=snapshot(sha,branch) if branch!=BRANCH else snapshot(sha)
 try:
  validate(path,profile)
 except BaseException:
  shutil.rmtree(path,ignore_errors=True)
  raise
 env=dict(os.environ)
 url=db_url()
 env.update({"DATABASE_URL":url,"AWIN_CURATOR_DATABASE_URL":url,
  "UPPULSE_PUBLIC_CATALOG_SOURCE":"operational","UPPULSE_PUBLIC_CATALOG_APPROVED":"true",
  "UPPULSE_DISABLE_EXTERNAL_JOBS":"true","RESEARCH_PAID_ENABLED":"false",
  "RESEARCH_POSTGRES_HOMOLOGATED":"false","PUBLIC_DEMO_MODE":"false",
  "PORT":str(port),"NODE_ENV":"development",
  "UPPULSE_CURATOR_TEST_NO_AUTH":"true",
  "UPPULSE_CURATOR_AUTO_PUBLISH":"true" if port==5013 else "false",
  "UPPULSE_PREVIEW_SOURCE_SHA":sha})
 # The 37/21 proof is for consumer filters, never operational curation.
 # Force every DB session to be read-only and disable admin-test bypass.
 if branch in {PREVIEW_37_BRANCH,HOMOLOG_BRANCH,MAIN_BRANCH}:
  env["PGOPTIONS"]="-c default_transaction_read_only=on"
  env["UPPULSE_CURATOR_TEST_NO_AUTH"]="false"
  env["UPPULSE_CURATOR_AUTO_PUBLISH"]="false"
  env["UPPULSE_PREVIEW_BRAND_POLICY_ONLY"]="true"
  env["VITE_UPPULSE_37_PREVIEW"]="true"
 if branch==MAIN_BRANCH:
  env["PUBLIC_DEMO_MODE"]="true"
  env["VITE_UPPULSE_37_PREVIEW"]="false"
  env["UPPULSE_CATALOG_PREVIEW_ENABLED"]="false"
  env["VITE_ORGANIZER_PREVIEW"]="false"
  env["UPPULSE_PRODUCTION_RELEASE"]="false"
  env.pop("TAVILY_API_KEY",None);env.pop("OPENAI_API_KEY",None)
  cmd(["npm","run","build"],cwd=path,timeout=600,env=env)
 env.pop("TAVILY_API_KEY",None);env.pop("OPENAI_API_KEY",None)
 with (S/("preview-"+str(port)+".log")).open("a") as log:
  proc=subprocess.Popen(["npm","run","start" if branch==MAIN_BRANCH else "dev"],cwd=path,env=env,
   stdout=log,stderr=subprocess.STDOUT,stdin=subprocess.DEVNULL,start_new_session=True)
 stamp=process_stamp(proc.pid)
 (S/("preview-"+str(port)+".json")).write_text(json.dumps({"pid":proc.pid,"start":stamp,"commit":sha,"path":str(path)}))
 for attempt in range(50):
  if proc.poll() is not None:raise RuntimeError("PREVIEW_EXITED")
  try:
   status=cmd(["curl","-fsS","--max-time","2","-o","/dev/null","-w","%{http_code}","http://127.0.0.1:"+str(port)+"/"],timeout=4)
   break
  except RuntimeError:time.sleep(1)
 else:
  raise RuntimeError("PREVIEW_HTTP_TIMEOUT")
 if profile=="ui":
  browser_env=dict(env)
  browser_env["PLAYWRIGHT_BASE_URL"]="http://127.0.0.1:"+str(port)
  browser_env["PLAYWRIGHT_EXTERNAL_SERVER"]="true"
  cmd(["npx","playwright","test","--config=playwright.mission11-ai.config.ts"],
   cwd=path,timeout=600,env=browser_env)
 if branch==MAIN_BRANCH:
  result=json.loads(cmd(["curl","-fsS","--max-time","20","http://127.0.0.1:"+str(port)+"/api/products?limit=1"],timeout=25))
  facets=result.get("facets",{})
  if result.get("catalogSource")!="operational" or result.get("demonstrative") is not False or result.get("selectedBrandPolicy") is not True or not result.get("products") or len(facets.get("brands",[]))!=37 or len(facets.get("modalidades",[]))!=21:raise RuntimeError("MAIN_PREVIEW_CATALOG_NOT_VERIFIED")
 return "Preview OK HTTP "+status+"; profile "+profile+" passed. Codespaces PORTS -> "+str(port)+" -> Open in Browser"
def stop(port):
 d=own(port)
 if not d:return "No managed process to stop; other ports untouched"
 os.killpg(d["pid"],signal.SIGTERM)
 (S/("preview-"+str(port)+".json")).unlink(missing_ok=True)
 return "Managed preview on "+str(port)+" stopped; no other processes touched"
AWIN_STATES={"AUDITED_PENDING_RECONCILIATION","UNCHANGED_PENDING_RECONCILIATION","DEFERRED_BATCH_LIMIT","BLOCKED_DOWNLOAD_OR_AUDIT"}
AWIN_SAFE_REASON=re.compile(r"(?:AWIN_(?:NETWORK_FAILED|REDIRECT_BLOCKED|HTTP_[1-5]\d\d)|FEED_(?:COUNT_MISMATCH|SOURCE_MISMATCH|INCOMPLETE_OR_INVALID|URL_CONFIG_INVALID)|BYTE_LIMIT_EXCEEDED|CSV_FORMAT_INVALID|DISK_SPACE_EXHAUSTED|GZIP_INVALID|DOWNLOAD_OR_AUDIT_FAILED)")
def monitor_directory():
 import stat
 d=pathlib.Path.home()/".local/state/uppulse-awin-monitor"
 info=d.lstat()
 if not stat.S_ISDIR(info.st_mode) or info.st_uid!=os.getuid() or info.st_mode&0o077:
  raise RuntimeError("AWIN_MONITOR_DIRECTORY_NOT_PRIVATE")
 return d
def safe_awin_results(data,merchant,strict=False):
 if not isinstance(data,dict) or data.get("mode")!="ACQUISITION_AND_AUDIT_ONLY" or data.get("catalogWrites")!=0 or data.get("published")!=0:
  raise RuntimeError("AWIN_MONITOR_RESULT_UNSAFE")
 rows=data.get("results")
 if not isinstance(rows,list) or len(rows)>100:raise RuntimeError("AWIN_MONITOR_RESULT_INVALID")
 summary=[]
 for row in rows:
  if not isinstance(row,dict):raise RuntimeError("AWIN_MONITOR_RESULT_INVALID")
  if row.get("merchant")!=merchant:
   if strict:raise RuntimeError("AWIN_MONITOR_RESULT_INVALID")
   continue
  if not re.fullmatch(r"\d{2,12}",str(row.get("feed",""))) or row.get("state") not in AWIN_STATES or type(row.get("records")) is not int or not 0<=row["records"]<=2_000_000:
   raise RuntimeError("AWIN_MONITOR_RESULT_INVALID")
  result={k:row[k] for k in ("merchant","feed","state","records")}
  reason=row.get("reason")
  if reason is not None:
   result["reason"]=reason if isinstance(reason,str) and AWIN_SAFE_REASON.fullmatch(reason) else "DOWNLOAD_OR_AUDIT_FAILED"
  summary.append(result)
 if not summary:raise RuntimeError("AWIN_NO_MATCHING_ACTIVE_FEEDS")
 return summary
def read_awin_report(merchant):
 import stat
 file=monitor_directory()/"last-run.json"
 info=file.lstat()
 if not stat.S_ISREG(info.st_mode) or info.st_uid!=os.getuid() or info.st_mode&0o077 or info.st_size>128*1024:
  raise RuntimeError("AWIN_REPORT_NOT_PRIVATE")
 data=json.loads(file.read_text())
 checked=data.get("checkedAt","")
 if not isinstance(checked,str) or not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z",checked):
  raise RuntimeError("AWIN_REPORT_TIMESTAMP_INVALID")
 return {"checkedAt":checked,"results":safe_awin_results(data,merchant),"catalogWrites":0,"published":0}
def safe_refresh_plan(data,merchant,feed):
 if not isinstance(data,dict) or data.get("mode")!="READ_ONLY_REFRESH_PLAN" or data.get("complete") is not True or data.get("catalogWrites")!=0 or data.get("published")!=0 or data.get("automaticDeactivationAllowed") is not False:
  raise RuntimeError("REFRESH_PLAN_UNSAFE")
 source=data.get("source")
 if not isinstance(source,dict) or source.get("merchant")!=merchant or source.get("feed")!=feed:
  raise RuntimeError("REFRESH_PLAN_SCOPE_MISMATCH")
 def counts(obj,keys):
  if not isinstance(obj,dict) or any(type(obj.get(k)) is not int or not 0<=obj[k]<=2_000_000 for k in keys):
   raise RuntimeError("REFRESH_PLAN_COUNTS_INVALID")
  return {k:obj[k] for k in keys}
 c=counts(data.get("counts"),("inspected","newEligible","newExcludedOrReview","unchangedEligible","unchangedExcludedOrReview","commercialChangeCandidate","metadataChangeCandidate","identityChangeReview","existingNoLongerEligible","missingFromCompleteFeed","unresolvedEligible"))
 n=counts(source,("count",))["count"]
 baseline=counts(data,("baselineCount",))["baselineCount"]
 if c["inspected"]!=n or c["missingFromCompleteFeed"]>baseline or sum(v for k,v in c.items() if k not in {"inspected","missingFromCompleteFeed","unresolvedEligible"})!=n:
  raise RuntimeError("REFRESH_PLAN_COUNTS_INVALID")
 audit=data.get("historicalIdentityAudit")
 history=None
 if audit is not None:
  if not isinstance(audit,dict) or audit.get("automaticWritesAllowed") is not False or audit.get("status")!="READ_ONLY_HISTORICAL_COVERAGE":
   raise RuntimeError("REFRESH_PLAN_UNSAFE")
  history=counts(audit,("total","missing_variant","ambiguous_variant","missing_offer","ambiguous_offer","evidence_not_unique","exact_chain_candidates"))
  if history["total"]!=baseline or sum(v for k,v in history.items() if k!="total")!=baseline:
   raise RuntimeError("REFRESH_PLAN_COUNTS_INVALID")
 result={"mode":"READ_ONLY_REFRESH_PLAN","merchant":merchant,"feed":feed,"baselineCount":baseline,"counts":c,"historicalIdentityAudit":history,"catalogWrites":0,"published":0}
 preflight=data.get("commercialPreflight")
 if preflight is not None:
  if not isinstance(preflight,dict) or preflight.get("mode")!="COMMERCIAL_PRICE_PREFLIGHT_READ_ONLY" or preflight.get("automaticWritesAllowed") is not False or preflight.get("catalogWrites")!=0 or preflight.get("published")!=0:
   raise RuntimeError("COMMERCIAL_PREFLIGHT_UNSAFE")
  pc=counts(preflight.get("counts"),("sourceReview","notPriceChange","chainReview","baselinePriceMismatch","readyPriceChange"))
  nc=counts(preflight,("candidateCount",))["candidateCount"]
  if nc!=c["commercialChangeCandidate"] or sum(pc.values())!=nc:raise RuntimeError("COMMERCIAL_PREFLIGHT_COUNTS_INVALID")
  result["commercialPreflight"]={"candidateCount":nc,"counts":pc,"automaticWritesAllowed":False}
 return result
def safe_presence_plan(data,merchant):
 if not isinstance(data,dict) or data.get("mode")!="MERCHANT_PRESENCE_READ_ONLY" or data.get("merchant")!=merchant or merchant!="17697" or data.get("complete") is not True or data.get("automaticDeactivationAllowed") is not False or data.get("catalogWrites")!=0 or data.get("published")!=0:
  raise RuntimeError("PRESENCE_PLAN_UNSAFE")
 feeds=data.get("feeds")
 if not isinstance(feeds,list) or len(feeds)!=3 or any(not isinstance(f,dict) or not isinstance(f.get("feed"),str) or type(f.get("records")) is not int or not 1<=f["records"]<=2_000_000 for f in feeds) or {f["feed"] for f in feeds}!={"53075","53089","53091"}:
  raise RuntimeError("PRESENCE_PLAN_FEEDS_INVALID")
 keys=("presentSameFeed","presentOtherFeed","presentMultipleFeeds","identifierConflict","insufficientIdentity","absentFromAllVerifiedFeeds")
 counts=data.get("counts")
 baseline=data.get("baselineCount")
 if type(baseline) is not int or not 0<=baseline<=2_000_000 or not isinstance(counts,dict) or any(type(counts.get(k)) is not int or not 0<=counts[k]<=baseline for k in keys) or sum(counts[k] for k in keys)!=baseline:
  raise RuntimeError("PRESENCE_PLAN_COUNTS_INVALID")
 return {"mode":"MERCHANT_PRESENCE_READ_ONLY","merchant":merchant,"feeds":[{"feed":f["feed"],"records":f["records"]} for f in feeds],"baselineCount":baseline,"counts":{k:counts[k] for k in keys},"automaticDeactivationAllowed":False,"catalogWrites":0,"published":0}
def safe_price_batch(data,args):
 if not isinstance(data,dict) or data.get("merchant")!=args["merchant"] or data.get("mode")!="AUDITED_CLONE_PRICE_BATCH" or data.get("backupVerified") is not True or data.get("published")!=0:
  raise RuntimeError("PRICE_BATCH_RESULT_UNVERIFIED")
 rows=data.get("results")
 if not isinstance(rows,list) or len(rows)!=len(args["feeds"]):raise RuntimeError("PRICE_BATCH_RESULT_UNVERIFIED")
 clean=[];seen=set()
 for row in rows:
  if not isinstance(row,dict):raise RuntimeError("PRICE_BATCH_RESULT_UNVERIFIED")
  feed=row.get("feed")
  if not isinstance(feed,str) or feed in seen or feed not in args["feeds"] or row.get("expected")!=args["feeds"][feed]:raise RuntimeError("PRICE_BATCH_RESULT_UNVERIFIED")
  seen.add(feed);state=row.get("state");changed=row.get("changed")
  if state not in ("APPLIED","BLOCKED","NOT_RUN") or type(changed) is not int or changed!=(args["feeds"][feed] if state=="APPLIED" else 0):raise RuntimeError("PRICE_BATCH_RESULT_UNVERIFIED")
  item={"feed":feed,"expected":args["feeds"][feed],"state":state,"changed":changed}
  if state=="BLOCKED":
   reason=row.get("reason")
   item["reason"]=reason if isinstance(reason,str) and re.fullmatch(r"(?:PRICE_|REFRESH_)[A-Z0-9_]{1,80}",reason) else "PRICE_BATCH_BLOCKED"
  clean.append(item)
 total=sum(r["changed"] for r in clean)
 return {"mode":"AUDITED_CLONE_PRICE_BATCH","merchant":args["merchant"],"status":"COMPLETED" if all(r["state"]=="APPLIED" for r in clean) else "PARTIAL_OR_BLOCKED","backupVerified":True,"catalogWrites":total,"published":0,"results":clean}
def execute(action,args):
 if action=="ATUALIZAR_PRECOS_AWIN_CLONE":
  container,host,port,database,user,_,_,_=catalog_database()
  if (container,host,port,database,user)!=("beupfree-catalog-pg17-audit","127.0.0.1","5436","uppulse_catalog","postgres"):
   raise RuntimeError("AUDIT_VERIFIED_CLONE_REQUIRED")
  directory=monitor_directory()
  path=snapshot(args["commit"],HOMOLOG_BRANCH)
  try:
   validate(path,"basic")
   env={k:v for k,v in os.environ.items() if k in ("PATH","HOME","LANG","LC_ALL","TZ","NODE_EXTRA_CA_CERTS","SSL_CERT_FILE")}
   env.update({"AWIN_CURATOR_DATABASE_URL":db_url(),"UPPULSE_AWIN_MONITOR_DIRECTORY":str(directory),"UPPULSE_DISABLE_EXTERNAL_JOBS":"true","RESEARCH_PAID_ENABLED":"false"})
   result=subprocess.run(["python3","scripts/awin-price-clone-batch.py","--merchant="+args["merchant"],"--feeds="+json.dumps(args["feeds"],separators=(",",":")),"--confirm-audited-clone"],cwd=path,env=env,capture_output=True,text=True,timeout=10800)
   if result.returncode:raise RuntimeError("PRICE_BATCH_EXECUTION_UNVERIFIED")
   try:data=json.loads(result.stdout)
   except ValueError:raise RuntimeError("PRICE_BATCH_RESULT_UNVERIFIED")
   return "AWIN clone price batch: "+json.dumps(safe_price_batch(data,args),ensure_ascii=False)
  finally:shutil.rmtree(path,ignore_errors=True)
 if action=="DIAGNOSTICAR_FEEDS_AWIN":
  return "AWIN last private audit: "+json.dumps(read_awin_report(args["merchant"]),ensure_ascii=False)
 if action in {"PLANEJAR_ATUALIZACAO_AWIN","PLANEJAR_PRESENCA_AWIN"}:
  container,_,port,database,_,_,_,_=catalog_database()
  if container!="beupfree-catalog-pg17-audit" or port!="5436" or database!="uppulse_catalog":
   raise RuntimeError("AUDIT_VERIFIED_CLONE_REQUIRED")
  directory=monitor_directory()
  path=snapshot(args["commit"],HOMOLOG_BRANCH)
  try:
   validate(path,"basic")
   env={k:v for k,v in os.environ.items() if k in ("PATH","HOME","LANG","LC_ALL","TZ","NODE_EXTRA_CA_CERTS","SSL_CERT_FILE")}
   env.update({"AWIN_CURATOR_DATABASE_URL":db_url(),"PGOPTIONS":"-c default_transaction_read_only=on","UPPULSE_AWIN_MONITOR_DIRECTORY":str(directory),"UPPULSE_DISABLE_EXTERNAL_JOBS":"true","RESEARCH_PAID_ENABLED":"false"})
   presence=action=="PLANEJAR_PRESENCA_AWIN"
   script="scripts/awin-merchant-presence.ts" if presence else "scripts/awin-refresh-plan.ts"
   argv=["node","--import","tsx",script,"--read-only","--merchant="+args["merchant"]]
   if not presence:argv.append("--feed="+args["feed"])
   result=subprocess.run(argv,cwd=path,env=env,capture_output=True,text=True,timeout=1800)
   if result.returncode:raise RuntimeError("AWIN_REFRESH_PLAN_BLOCKED")
   try:data=json.loads(result.stdout)
   except ValueError:raise RuntimeError("AWIN_REFRESH_PLAN_NOT_JSON")
   if presence:return "AWIN presence plan: "+json.dumps(safe_presence_plan(data,args["merchant"]),ensure_ascii=False)
   return "AWIN refresh plan: "+json.dumps(safe_refresh_plan(data,args["merchant"],args["feed"]),ensure_ascii=False)
  finally:shutil.rmtree(path,ignore_errors=True)
 if action=="AUDITAR_FEEDS_AWIN":
  # Explicit owner request, immutable homologation snapshot, no write access to DB.
  # Never accept URL, credentials, command or directory from an issue.
  secret=os.environ.get("AWIN_DATAFEED_KEY","")
  if not secret:
   import stat
   keyfile=pathlib.Path.home()/".config/uppulse/awin-datafeed.key"
   try:
    info=keyfile.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_uid!=os.getuid() or info.st_mode&0o077 or info.st_size>512:
     raise RuntimeError("AWIN_KEY_FILE_NOT_PRIVATE")
    secret=keyfile.read_text().strip()
   except FileNotFoundError:raise RuntimeError("AWIN_DATAFEED_KEY_REQUIRED")
  if not re.fullmatch(r"[A-Za-z0-9_-]{1,512}",secret):raise RuntimeError("AWIN_DATAFEED_KEY_INVALID")
  container,_,port,database,_,_,_,_=catalog_database()
  if container!="beupfree-catalog-pg17-audit" or port!="5436" or database!="uppulse_catalog":
   raise RuntimeError("AUDIT_VERIFIED_CLONE_REQUIRED")
  path=snapshot(args["commit"],HOMOLOG_BRANCH)
  try:
   validate(path,"basic")
   directory=pathlib.Path.home()/".local/state/uppulse-awin-monitor"
   directory.mkdir(mode=0o700,parents=True,exist_ok=True)
   if directory.is_symlink() or directory.stat().st_mode&0o077:raise RuntimeError("AWIN_MONITOR_DIRECTORY_NOT_PRIVATE")
   env={k:v for k,v in os.environ.items() if k in ("PATH","HOME","LANG","LC_ALL","TZ","NODE_EXTRA_CA_CERTS","SSL_CERT_FILE")}
   env.update({"AWIN_PUBLISHER_ID":"3047653","AWIN_DATAFEED_KEY":secret,
    "UPPULSE_AWIN_MONITOR_ENABLED":"true","UPPULSE_AWIN_MONITOR_MERCHANTS":args["merchant"],
    "UPPULSE_AWIN_MONITOR_DIRECTORY":str(directory),"UPPULSE_AWIN_MONITOR_MINUTES":"120",
    "UPPULSE_DISABLE_EXTERNAL_JOBS":"true","RESEARCH_PAID_ENABLED":"false"})
   result=subprocess.run(["node","--import","tsx","scripts/awin-feed-monitor.ts"],cwd=path,env=env,capture_output=True,text=True,timeout=5400)
   try:data=json.loads(result.stdout)
   except ValueError:raise RuntimeError("AWIN_MONITOR_FAILED")
   summary=safe_awin_results(data,args["merchant"],strict=True)
   # Summarize failure as a controlled diagnostic, never report raw CSV/URLs.
   report_data={"status":"AUDIT_COMPLETE" if result.returncode==0 else "AUDIT_BLOCKED_OR_PARTIAL","results":summary,"catalogWrites":0,"published":0}
   return "AWIN acquisition audit: "+json.dumps(report_data,ensure_ascii=False)[:2500]
  finally:shutil.rmtree(path,ignore_errors=True)
 if action=="AUDITAR_NOMES":
  # Audit is strictly read-only, only on the previously verified clone at 5436.
  container,_,port,database,_,_,_,_=catalog_database()
  if container!="beupfree-catalog-pg17-audit" or port!="5436" or database!="uppulse_catalog":
   raise RuntimeError("AUDIT_VERIFIED_CLONE_REQUIRED")
  path=snapshot(args["commit"],args.get("branch",AUDIT_BRANCH))
  try:
   validate(path,"basic")
   env=dict(os.environ)
   env.update({
    "AWIN_CATALOG_ADMIN_DATABASE_URL":db_url(),
    "UPPULSE_KNOWLEDGE_SHADOW_READ_ONLY":"1",
    "UPPULSE_DISABLE_EXTERNAL_JOBS":"true",
    "RESEARCH_PAID_ENABLED":"false",
    "RESEARCH_POSTGRES_HOMOLOGATED":"false",
   })
   for key in ("DATABASE_URL","OPENAI_API_KEY","TAVILY_API_KEY"):
    env.pop(key,None)
   task=subprocess.run(["node","--import","tsx","scripts/product-knowledge-db-shadow.ts"],
    cwd=path,env=env,capture_output=True,text=True,timeout=360)
   if task.returncode:
    match=re.search(r"UPPULSE_NAME_SHADOW_BLOCKED:\s*([A-Z][A-Z0-9_]{3,80})",task.stderr)
    raise RuntimeError(match.group(1) if match else "AUDIT_READ_ONLY_EXECUTION_FAILED")
   try:result=json.loads(task.stdout)
   except ValueError:raise RuntimeError("AUDIT_RESULT_NOT_JSON")
   if result.get("status")!="AUDIT_COMPLETE" or result.get("mode")!="READ_ONLY_RAW_FEED_SHADOW" or (
      result.get("masterWrites")!=0 or result.get("offerWrites")!=0 or result.get("published")!=0 or
      result.get("sampleOnly") is not True):
    raise RuntimeError("AUDIT_UNSAFE_RESULT")
   summary={
    "mode":"READ_ONLY_RAW_FEED_SHADOW",
    "sampleOnly":True,"source":"stored-awin-raw",
    "sampledMerchants":result["sampledMerchants"],
    "scanned":result["inspected"],
    "statuses":result["totalStatuses"],
    "merchants":[{
     "store":re.sub(r"[^a-zA-Z0-9 À-ÿ.-]","",str(m.get("merchant","")))[:45],
     "scanned":m["scanned"],
     "statuses":m["statuses"],
     "candidateTerms":[t["value"] for t in m.get("topUnreviewedTerms",[])[:5]
       if re.fullmatch(r"[a-z][a-z0-9-]{2,27}",str(t.get("value","")))]
    }for m in result["merchants"][:12]],
    "masterWrites":0,"offerWrites":0,"published":0,
    "commit":args["commit"]
   }
   return "UpPulse name audit: "+json.dumps(summary,ensure_ascii=False)[:2600]
  finally:shutil.rmtree(path,ignore_errors=True)
 if action=="INTEGRAR_AWIN":
  # The owner-authorized issue supplies only numeric AWIN IDs. No shell strings,
  # custom Docker targets, paths, credentials, or SQL are accepted.
  sha=cmd(["git","ls-remote","origin","refs/heads/"+BRANCH]).split()[0]
  path=snapshot(sha)
  try:
   validate(path,"basic")
   argv=["python3",str(path/"scripts/awin-partner-onboard.py"),
      "--merchant="+args["merchant"],"--feed-id="+args["feedId"],
      "--source-sha="+sha,"--apply-to-audited-clone"]
   result=subprocess.run(argv,cwd=R,capture_output=True,text=True,timeout=7200)
   if result.returncode:
    reason=re.search(r"AWIN_PARTNER_BLOCKED:\s*([A-Z][A-Z0-9_]{3,99})",result.stderr)
    raise RuntimeError(reason.group(1) if reason else "AWIN_PARTNER_ONBOARDING_FAILED")
   lines=[line for line in result.stdout.splitlines() if line.strip().startswith('{"status":')]
   if not lines:raise RuntimeError("AWIN_PARTNER_RESULT_MISSING")
   report_data=json.loads(lines[-1])
   if report_data.get("status") not in {"AWIN_PARTNER_CATALOG_READY","ALREADY_ONBOARDED"}:
    raise RuntimeError("AWIN_PARTNER_RESULT_UNEXPECTED")
   # Report a bounded allowlisted result, never paths or credentials.
   keys=("status","merchant","feed","products","eligible","quarantined","outOfScope",
         "commercialEvidence","availableSearchProducts","catalogTotal","snapshot")
   summary={key:report_data[key] for key in keys if key in report_data}
   return "AWIN partner processing: "+json.dumps(summary,ensure_ascii=False)
  finally:shutil.rmtree(path,ignore_errors=True)
 if action=="MASTER_OLYMPIKUS":
  container,_,port,database,_,_,products,offers=catalog_database()
  if container!="beupfree-catalog-pg17-audit" or port!="5436" or database!="uppulse_catalog" or products!=33520 or offers!=102018:
   raise RuntimeError("AUDITED_RECOVERY_CLONE_ONLY")
  sha=cmd(["git","ls-remote","origin","refs/heads/"+BRANCH]).split()[0]
  path=snapshot(sha)
  try:
   validate(path,"basic")
   env=dict(os.environ)
   env.update({"DATABASE_URL":db_url(),"UPPULSE_DISABLE_EXTERNAL_JOBS":"true",
    "RESEARCH_PAID_ENABLED":"false","RESEARCH_POSTGRES_HOMOLOGATED":"false"})
   env.pop("OPENAI_API_KEY",None);env.pop("TAVILY_API_KEY",None)
   execution=subprocess.run(["node","--import","tsx","scripts/recover-olympikus-master.ts"],
    cwd=path,env=env,capture_output=True,text=True,timeout=900)
   if execution.returncode:
    # Script prints only a safe controlled marker. Do NOT publish raw stderr,
    # secrets, URLs or SQL errors to the public GitHub issue.
    match=re.search(r"OLYMPIKUS_MASTER_BLOCKED:\s*([A-Z][A-Z0-9_]{3,90})",execution.stderr)
    raise RuntimeError(match.group(1) if match else "OLYMPIKUS_MASTER_EXECUTION_FAILED")
   output=execution.stdout
   # Never include environment variables or database credentials in public issues.
   last=output.splitlines()[-1] if output else ""
   result=json.loads(last)
   if result.get("status") not in {"MASTER_OLYMPIKUS_COMPLETED","ALREADY_COMPLETED"}:
    raise RuntimeError("MASTER_PROCESSING_NOT_CONFIRMED")
   return "Olympikus historical Master: "+json.dumps(result,ensure_ascii=False)[:1500]
  finally:shutil.rmtree(path,ignore_errors=True)
 if action=="CATALOGO":
  try:
   container,_,_,database,username,_,_,_=catalog_database()
   sql=("SELECT 'products',count(*) FROM public.products UNION ALL "
    "SELECT 'offers',count(*) FROM public.offers UNION ALL "
    "SELECT 'catalog_search_products',count(*) FROM public.catalog_search_products")
   out=cmd(["docker","exec",container,"psql","-U",username,"-d",database,
    "-X","-A","-t","-F","=","-v","ON_ERROR_STOP=1","-c",sql],timeout=35)
  except Exception:raise RuntimeError("CATALOG_READ_ONLY_QUERY_UNAVAILABLE")
  return "Catalog counts from verified database "+container+": "+out.replace("\n","; ")[:500]
 if action=="DIAGNOSTICO":
  checks=[]
  for name,argv in [
   ("docker",["docker","info","--format","{{.ServerVersion}}"]),
   ("catalog_db_container",["docker","inspect","-f","{{.State.Status}}","beupfree-catalog-pg17"]),
   ("port_5011",["ss","-ltnH","sport","=",":5011"]),
   ("local_http_5011",["curl","-sS","--max-time","3","-o","/dev/null","-w","%{http_code}","http://127.0.0.1:5011/"])]:
   try:
    value=cmd(argv,timeout=8,check=False)
    checks.append(name+"="+("LISTEN" if name=="port_5011" and value else "FREE" if name=="port_5011" else value[:90] or "NOT_AVAILABLE"))
   except Exception:
    checks.append(name+"=UNAVAILABLE")
  return "Bridge v"+VERSION+" diagnostics (read-only): "+"; ".join(checks)
 if action=="AUDITAR_WORKTREE":
  # Read-only inventory. Never return source lines, environment values,
  # configuration contents, credentials, or raw file bytes.
  local=cmd(["git","rev-parse","HEAD"])
  remote=cmd(["git","ls-remote","origin","refs/heads/"+BRANCH]).split()[0]
  raw=cmd(["git","status","--porcelain=v1","--untracked-files=all"],timeout=35)
  lines=raw.splitlines() if raw else []
  tracked=0;untracked=0;display=[]
  for line in lines:
   if len(line)<4:continue
   tracked+=0 if line.startswith("?? ") else 1
   untracked+=1 if line.startswith("?? ") else 0
   path=line[3:]
   # File names alone may be sensitive. Exclude conventional credentials.
   if (any(part.startswith(".env") for part in path.lower().split("/")) or
       re.search(r"(?i)(secret|credential|token|password|private|\.pem$|\.p12$|\.pfx$)",path)):
    path="<sensitive-name-hidden>"
   else:
    path=re.sub(r"[^a-zA-Z0-9/_.@ -]","_",path)[:120]
   if len(display)<45:display.append((line[:2] if line[:2].strip() else " M")+" "+path)
  return ("LOCAL_CHECKOUT_READ_ONLY; local_sha="+local[:12]+
   "; operational_remote_sha="+remote[:12]+
   "; same_sha="+str(local==remote)+
   "; changed_tracked="+str(tracked)+"; untracked="+str(untracked)+
   "; paths="+json.dumps(display,ensure_ascii=False)[:1900]+
   "; clipped="+str(len(lines)>45)+
   "; no files or database were altered")
 if action=="STATUS":
  local=cmd(["git","rev-parse","HEAD"])
  remote=cmd(["git","ls-remote","origin","refs/heads/"+BRANCH]).split()[0]
  dirty=bool(cmd(["git","status","--porcelain","--untracked-files=no"]))
  managed=[p for p in sorted(PORTS) if own(p)]
  return ("Bridge v"+VERSION+" online. GitHub canonical branch: "+BRANCH+
   "; local SHA: "+local[:12]+"; GitHub SHA: "+remote[:12]+
   "; same SHA: "+str(local==remote)+
   "; local tracked changes: "+str(dirty)+
   "; managed preview ports: "+str(managed)+
   ". Agent validates immutable GitHub commits in isolated snapshots; does not modify local checkout.")
 if action=="VALIDAR":
  path=snapshot(args["commit"],args.get("branch",BRANCH))
  try:return validate(path,args.get("profile","basic"))+"; snapshot "+args["commit"][:12]
  finally:shutil.rmtree(path,ignore_errors=True)
 if action=="PREVIEW":
  return serve(args["commit"],args["port"],args.get("profile","basic"),args.get("branch",BRANCH))
 if action=="PARAR PREVIEW":return stop(args["port"])
 raise RuntimeError("UNKNOWN_ACTION")
def cycle(fast=False):
 requests=json.loads(gh("issue","list","--repo",REPO,"--state","open","--limit","100","--json","number,title,author,body"))
 done=seen()
 for item in requests:
  n=item["number"];title=item.get("title","")
  if n in done or item.get("author",{}).get("login","").lower()!="edineilemes-source":continue
  if not title.startswith("[UPPULSE-AGENT] "):continue
  action=title.removeprefix("[UPPULSE-AGENT] ")
  if action not in {"STATUS","DIAGNOSTICO","CATALOGO","MASTER_OLYMPIKUS","VALIDAR","PREVIEW","PARAR PREVIEW","INTEGRAR_AWIN","AUDITAR_NOMES","AUDITAR_WORKTREE","AUDITAR_FEEDS_AWIN","DIAGNOSTICAR_FEEDS_AWIN","PLANEJAR_ATUALIZACAO_AWIN","PLANEJAR_PRESENCA_AWIN","ATUALIZAR_PRECOS_AWIN_CLONE"}:continue
  # Only consumer preview 5015 (read-only) and read-only diagnostics
  # bypass the commercial lane. Curadoria 5013 remains serialized.
  try:
   payload=json.loads(item.get("body") or "{}")
  except (TypeError,ValueError):payload={}
  is_fast=action in FAST_ACTIONS and (action not in {"PREVIEW","PARAR PREVIEW"} or isinstance(payload,dict) and payload.get("port") in {5015,5016} and (action=="PARAR PREVIEW" or payload.get("branch") in {HOMOLOG_BRANCH,PREVIEW_37_BRANCH,MAIN_BRANCH}))
  if is_fast!=fast or not mark(n):continue
  try:
   args=parse(action,item.get("body") or "")
   report(n,"Task accepted by restricted Codespaces agent.")
   result=execute(action,args)
   if action=="ATUALIZAR_PRECOS_AWIN_CLONE" and '"status": "PARTIAL_OR_BLOCKED"' in result:
    report(n,"BLOCKED: "+result)
    continue
   report(n,"SUCCESS: "+result)
   gh("issue","close",str(n),"--repo",REPO)
  except Exception as exc:
   # Avoid printing secrets or arbitrary subprocess stderr in public issues.
   report(n,"BLOCKED: "+(str(exc) if re.fullmatch(r"[A-Z0-9_]{3,90}",str(exc)) else type(exc).__name__)+". Agent v"+VERSION+". Check persisted state before retry; report does not establish rollback.")
def main():
 with (S/"singleton.lock").open("w") as lock:
  fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
  gh("auth","status")
  print("UPPULSE_BRIDGE_READY",flush=True)
  # Commercial jobs do not occupy the website-control lane. One worker
  # handles all commercial tasks, one handles 5015 and status.
  threading.Thread(target=lane,args=(True,),name="uppulse-preview",daemon=True).start()
  lane(False)
def lane(fast):
 while True:
  try:cycle(fast)
  except Exception as error:print("BRIDGE_CYCLE_ERROR",type(error).__name__,flush=True)
  time.sleep(25)
if __name__=="__main__":main()
