#!/usr/bin/env python3
"""Restricted capture diagnostic protocol: no SQL, paths, data or credentials."""
import json, os, pathlib, runpy, subprocess, tempfile, unittest
from unittest.mock import patch
ROOT=pathlib.Path(__file__).resolve().parent
class DiagnosticTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory()
  self.addCleanup(self.tmp.cleanup)
  self.provision=runpy.run_path(str(ROOT/"provision-price-history.py"))
  with patch.dict(os.environ,{"UPPULSE_BRIDGE_STATE_DIR":self.tmp.name}):
   self.bridge=runpy.run_path(str(ROOT/"uppulse_codespace_agent.py"))
 def test_constrained_sqlstate(self):
  report={"status":"PRIVATE_HISTORY_CAPTURE_BLOCKED","phase":"MEMBERSHIPS_AWIN","code":"SQL_ERROR","sqlstate":"42883"}
  blocked=self.provision["node_failure"]("untrusted extra stderr\n"+json.dumps(report),1)
  self.assertEqual(blocked.report,report)
  self.assertEqual(self.bridge["history_capture_failure"](json.dumps(report)),"MODEL_CAPTURE_MEMBERSHIPS_AWIN_SQL_ERROR_42883")
 def test_invalid_payloads_are_not_forwarded(self):
  valid={"status":"PRIVATE_HISTORY_CAPTURE_BLOCKED","phase":"BUILD_INDEX","code":"MODEL_INDEX_DUPLICATE_OFFER","sqlstate":None}
  for report in [dict(valid,code="SECRET_123"),dict(valid,phase="private-data"),dict(valid,sqlstate="secret"),dict(valid,extra="secret")]:
   self.assertEqual(self.bridge["history_capture_failure"](json.dumps(report)),"MODEL_CAPTURE_EXECUTION_UNVERIFIED")
  r=self.provision["node_failure"]("password=secret",1)
  self.assertEqual(r.report["code"],"PRICE_HISTORY_CAPTURE_FAILED")
  self.assertNotIn("secret",json.dumps(r.report))
 def test_sigkill(self):
  blocked=self.provision["node_failure"]("",-9)
  self.assertEqual(self.bridge["history_capture_failure"](json.dumps(blocked.report)),"MODEL_CAPTURE_RUN_CAPTURE_CHILD_SIGKILL")
 def test_known_local_failure(self):
  blocked=self.provision["failure"](RuntimeError("PRICE_HISTORY_DISK_RESERVE"))
  self.assertEqual(blocked["code"],"PRICE_HISTORY_DISK_RESERVE")
  self.assertEqual(self.provision["failure"](RuntimeError("example-token"))["code"],"UNCLASSIFIED")
 def test_retention_protects_receipt_and_rejects_invalid_id(self):
  root=pathlib.Path(self.tmp.name)/".local/state/uppulse-bridge"
  root.mkdir(parents=True)
  receipt=root/"model-index-receipt.json"
  data={"status":"PRIVATE_HISTORY_CAPTURED","missingProducts":0,"modelIndex":{"snapshotId":"a"*64}}
  receipt.write_text(json.dumps(data));receipt.chmod(0o600)
  with patch.dict(self.provision["protected_snapshots"].__globals__,{"bridge_state_dir":lambda:root}):
   self.assertEqual(self.provision["protected_snapshots"](),["a"*64])
   data["modelIndex"]["snapshotId"]="not-a-hash";receipt.write_text(json.dumps(data))
   with self.assertRaisesRegex(RuntimeError,"MODEL_RETENTION_PROTECTION"):self.provision["protected_snapshots"]()
 def test_retention_uses_only_guarded_model_relation(self):
  maintain=self.provision["maintain_index"]
  calls=[]
  def sql(query,timeout=60):
   calls.append(query)
   if "prune_snapshots" in query:return '{"removedSnapshots":2,"removedOffers":100}'
   if "sum(pg_column_size" in query:return "100000000"
   if "pg_total_relation_size" in query:return "2000000000"
   return ""
  with patch.dict(maintain.__globals__,{"free_bytes":lambda:2*1024**3,"protected_snapshots":lambda:["a"*64]}):
   self.assertEqual(maintain(sql)["removedSnapshots"],2)
  self.assertTrue(any("VACUUM FULL uppulse_model_index.offers" in q for q in calls))
  self.assertTrue(all("uppulse_price_history" not in q for q in calls))
  calls.clear()
  with patch.dict(maintain.__globals__,{"free_bytes":lambda:280*1024**2,"protected_snapshots":lambda:["a"*64]}):
   maintain(sql)
  self.assertFalse(any("VACUUM FULL" in q for q in calls))
 def test_multistore_node_arguments(self):
  query="-- a comment\nSELECT 1"
  snapshot="a"*64
  args=self.bridge["multistore_node_argv"]("console.log(JSON.stringify(process.argv.slice(1)))",query,snapshot,0)
  actual=json.loads(subprocess.check_output(args,text=True,timeout=10))
  self.assertEqual(actual,[query,snapshot,"0","8"])
  self.assertTrue((ROOT/"sql"/"uppulse-model-multistore.sql").read_text().startswith("WITH "))
 def test_multistore_scope_and_report(self):
  parse=self.bridge["parse"];safe=self.bridge["safe_multistore"]
  self.assertEqual(parse("AUDITAR_CARDS_MULTILOJA",'{"offset":0}'),{"offset":0})
  for payload in ['{"offset":-1}','{"offset":true}','{"offset":0,"sql":"SELECT 1"}','{}']:
   with self.assertRaises(ValueError):parse("AUDITAR_CARDS_MULTILOJA",payload)
  row={"name":"Nike Revolution 8 Feminino","offers":4,"stores":[["Netshoes",24990],["Dafiti BR",29990]],"size":37,"sizeStores":[["Netshoes",24990],["Dafiti BR",29990]]}
  data={"total":1,"rows":[row]}
  self.assertEqual(safe(data,0),data)
  for bad in [dict(row,name="https://bad"),dict(row,stores=[["Netshoes",24990]]),dict(row,sizeStores=[["Other",1000],["Dafiti BR",29990]]),dict(row,sizeStores=[["Netshoes",1000],["Dafiti BR",29990]])]:
   with self.assertRaises(RuntimeError):safe({"total":1,"rows":[bad]},0)
 def test_model_candidate_scope_and_report(self):
  parse=self.bridge["parse"];safe=self.bridge["safe_model_candidates"]
  payload={"commit":"a"*40,"offset":0}
  self.assertEqual(parse("AUDITAR_CANDIDATOS_MODELOS",json.dumps(payload)),payload)
  for bad in [dict(payload,sql="SELECT 1"),dict(payload,offset=True),dict(payload,offset=-1),dict(payload,commit="main")]:
   with self.assertRaises(ValueError):parse("AUDITAR_CANDIDATOS_MODELOS",json.dumps(bad))
  row={"name":"Nike Pegasus 40","brand":"Nike","gender":"FEMININO","ageGroup":"ADULTO","stores":["Netshoes","Dafiti BR"],"cards":3,"offers":8}
  data={"total":1,"rows":[row]}
  self.assertEqual(safe(data,0),data)
  for bad in [dict(row,name="https://bad"),dict(row,stores=["Dafiti BR","Dafiti BR"]),dict(row,cards=1),dict(row,cards=9),dict(row,secret="bad")]:
   with self.assertRaises(RuntimeError):safe({"total":1,"rows":[bad]},0)
if __name__=="__main__":unittest.main()
