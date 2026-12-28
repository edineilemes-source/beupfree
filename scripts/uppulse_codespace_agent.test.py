#!/usr/bin/env python3
"""Static contract tests; no GitHub auth, Codespaces or DB needed."""
import importlib.util
import json
import pathlib
import unittest
from unittest.mock import patch
FILE=pathlib.Path(__file__).with_name("uppulse_codespace_agent.py")
spec=importlib.util.spec_from_file_location("uppulse_bridge",FILE)
bridge=importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)
class BridgeContract(unittest.TestCase):
 def test_tracking_account_gate_never_claims_redirect_or_commission(self):
  data={"status":"NETSHOES_TRACKING_ACCOUNT_AUDITED","rows":74284,"matched":74284,"invalid":0,"mismatched":0,"dashboardProductLinkRows":1,"affiliateAccountVerified":True,"redirectVerified":False,"commissionVerified":False,"dbWrites":0,"published":0}
  self.assertTrue(bridge.safe_tracking_account(data)["affiliateAccountVerified"])
  partial={**data,"matched":74283,"mismatched":1,"affiliateAccountVerified":False}
  self.assertFalse(bridge.safe_tracking_account(partial)["affiliateAccountVerified"])
  for bad in ({"commissionVerified":True},{"redirectVerified":True},{"matched":74283},{"published":1}):
   with self.assertRaises(RuntimeError):bridge.safe_tracking_account({**data,**bad})

 def test_size_and_measurement_fixed_actions(self):
  sha="a"*40
  for action,method in (("AUDITAR_NUMERACAO_NETSHOES","audit_netshoes_size"),("MEDIR_VITRINE_NETSHOES","measure_netshoes_preview"),("MEDIR_VITRINE_MODELOS","measure_model_preview")):
   self.assertEqual(bridge.parse(action,json.dumps({"commit":sha})),{"commit":sha})
   with self.assertRaises(ValueError):bridge.parse(action,json.dumps({"commit":sha,"url":"https://example.test"}))
   with patch.object(bridge,method,return_value="ok") as run:
    self.assertEqual(bridge.execute(action,{"commit":sha}),"ok");run.assert_called_once_with(sha)


 def test_model_measurement_rejects_legacy_cards_and_wrong_total(self):
  valid={"total":10,"catalogSource":"operational","demonstrative":False,"products":[{"id":"a","modelComparison":{}}]}
  bridge.model_measure_sample("home",valid,10)
  for bad in ({**valid,"total":11},{**valid,"total":9},{**valid,"products":[{"id":"a"}]},{**valid,"products":valid["products"]*2}):
   with self.assertRaises(RuntimeError):bridge.model_measure_sample("home",bad,10)
  bridge.model_measure_sample("detail",{"total":1,"groups":[{}]},10)
  self.assertEqual(bridge.model_measure_stats([{"ms":10},{"ms":20},None]),{"n":3,"errors":1,"p50":10,"p95":20,"max":20})

 def test_model_measurement_stops_escalation_on_slow_or_failed_stage(self):
  import tempfile
  sha="a"*40
  with tempfile.TemporaryDirectory() as path,patch.object(bridge,"S",pathlib.Path(path)),patch.object(bridge,"own",return_value={"commit":sha,"path":path}):
   (pathlib.Path(path)/"model-index-receipt.json").write_text(json.dumps({"commit":sha,"missingProducts":0,"modelIndex":{"snapshotId":"b"*64,"models":10}}))
   def request(q):
    if "view=facets" in q: data={"total":10,"catalogSource":"operational","demonstrative":False,"facets":{"brands":[{}]*37,"modalidades":[{}]*21}}
    elif "view=model-price-groups" in q:data={"total":1,"groups":[{}]}
    elif "view=model-options" in q:data={"total":1,"options":[{}]}
    else:data={"total":10,"catalogSource":"operational","demonstrative":False,"products":[{"id":"c"*64,"modelComparison":{}}]}
    return data,{"ms":6000,"bytes":1}
   with patch.object(bridge,"model_measure_http",side_effect=request),patch.object(bridge,"stop") as stop,patch.object(bridge,"serve") as serve:
    result=json.loads(bridge.measure_model_preview(sha).split(": ",1)[1])
    self.assertEqual([x["concurrency"] for x in result["stages"]],[4])
    self.assertEqual(result["dbWrites"],0);stop.assert_not_called();serve.assert_not_called()
  with patch.object(bridge,"own",return_value=None):
   with self.assertRaisesRegex(RuntimeError,"MODEL_MEASURE_SHA_NOT_RUNNING"):bridge.measure_model_preview(sha)

 def test_netshoes_master_audit_restricted_and_no_preview_restart(self):
  sha="a"*40
  self.assertEqual(bridge.parse("AUDITAR_MASTER_NETSHOES",json.dumps({"commit":sha})),{"commit":sha})
  for body in ({"commit":sha,"port":5017},{"commit":sha,"sql":"SELECT 1"},{"commit":sha,"branch":"main"}):
   with self.assertRaises(ValueError):bridge.parse("AUDITAR_MASTER_NETSHOES",json.dumps(body))
  with patch.object(bridge,"audit_netshoes_master",return_value="audit") as audit,patch.object(bridge,"serve") as serve,patch.object(bridge,"stop") as stop:
   self.assertEqual(bridge.execute("AUDITAR_MASTER_NETSHOES",{"commit":sha}),"audit")
   audit.assert_called_once_with(sha);serve.assert_not_called();stop.assert_not_called()
 def test_netshoes_master_report_guard(self):
  fields=("netshoesWithSuggestions","pairs","missing","conflict","modelReview","currentMasterReview","referenceNotFound","referenceScopeMismatch","referenceAmbiguous","referenceWithoutProjection","referenceIneligible","referenceInactive","inactiveCorroborated","activeCorroborated","identifierConflict","brandConflict","modelConflict","masterWrites","published","variantEquivalenceVerified")
  data={k:0 for k in fields}
  data.update(status="MASTER_REVIEW_READY",pairs=3,missing=1,referenceNotFound=1,inactiveCorroborated=2,referenceInactive=2)
  self.assertEqual(bridge.safe_master_review(data)["inactiveCorroborated"],2)
  for patch_data in ({"masterWrites":1},{"published":1},{"pairs":4},{"activeCorroborated":2},{"referenceNotFound":0}):
   with self.assertRaises(RuntimeError):bridge.safe_master_review({**data,**patch_data})

 def test_status_only_accepts_empty_body(self):
  self.assertEqual(bridge.parse("STATUS","{}"),{})
  with self.assertRaises(ValueError):bridge.parse("STATUS",'{"command":"rm -rf /"}')
 def test_rejects_shell_injection(self):
  for body in ('{"commit":"$(rm -rf /)"}','{"commit":"aaaa;touch /tmp/bad"}','{"commit":"abcd"}'):
   with self.assertRaises(ValueError):bridge.parse("VALIDAR",body)
 def test_commit_must_be_full_sha(self):
  self.assertEqual(bridge.parse("VALIDAR",'{"commit":"'+"a"*40+'"}')["commit"],"a"*40)
 def test_no_arbitrary_shell_or_urls_in_preview(self):
  p='{"commit":"'+"a"*40+'","port":5011}'
  self.assertEqual(bridge.parse("PREVIEW",p)["port"],5011)
  for bad in ('{"commit":"'+"a"*40+'","port":5000}', '{"commit":"'+"a"*40+'","port":5011,"shell":"id"}'):
   with self.assertRaises(ValueError):bridge.parse("PREVIEW",bad)
 def test_only_own_preview_can_be_stopped(self):
  with patch.object(bridge,"own",return_value=None):
   self.assertIn("no",bridge.stop(5011).lower())
 def test_invalid_boolean_port(self):
  with self.assertRaises(ValueError):bridge.parse("PARAR PREVIEW",'{"port":true}')
 def test_named_profiles_not_commands(self):
  sha="a"*40
  for profile in ("basic","unit","build","ui"):
   result=bridge.parse("VALIDAR",json.dumps({"commit":sha,"profile":profile}))
   self.assertEqual(result["profile"],profile)
  for invalid in ("npm run db:push","shell","other"):
   with self.assertRaises(ValueError):
    bridge.parse("VALIDAR",json.dumps({"commit":sha,"profile":invalid}))
 def test_readonly_actions_allow_no_parameters(self):
  for action in ("STATUS","DIAGNOSTICO","CATALOGO"):
   self.assertEqual(bridge.parse(action,"{}"),{})
   with self.assertRaises(ValueError):
    bridge.parse(action,'{"shell":"exit 0"}')
 def test_explicit_fixed_branch_and_allowed_ports(self):
  self.assertEqual(bridge.BRANCH,"feat/uppulse-missao10-supercatalogo")
  self.assertEqual(bridge.PORTS,{5011,5012,5013,5014,5015,5016,5017})
 def test_netshoes_preview_only_accepts_main_sha_no_other_arguments(self):
  sha="a"*40
  self.assertEqual(bridge.parse("PREVIEW_NETSHOES",json.dumps({"commit":sha})),{"commit":sha})
  for bad in ({"commit":sha,"port":5017},{"commit":sha,"branch":"main"},{"commit":sha,"command":"id"},{"commit":"invalid"}):
   with self.assertRaises(ValueError):bridge.parse("PREVIEW_NETSHOES",json.dumps(bad))
  with self.assertRaises(ValueError):bridge.parse("PREVIEW",json.dumps({"commit":sha,"port":5017}))
  with patch.object(bridge,"serve",return_value="preview") as serve:
   self.assertEqual(bridge.execute("PREVIEW_NETSHOES",{"commit":sha}),"preview")
   serve.assert_called_once_with(sha,5017,"basic",bridge.MAIN_BRANCH,rakuten=True)
 def test_preview_37_is_branch_pinned_sha_and_only_port_5015(self):
  sha="b"*40
  correct={"commit":sha,"branch":bridge.PREVIEW_37_BRANCH,"port":5015,"profile":"basic"}
  self.assertEqual(bridge.parse("PREVIEW",json.dumps(correct)),correct)
  for malicious in [
   {"commit":sha,"branch":"main","port":5015},
   {"commit":sha,"branch":bridge.PREVIEW_37_BRANCH,"port":5013},
   {"commit":sha,"branch":bridge.PREVIEW_37_BRANCH,"port":5011},
   {"commit":sha,"branch":bridge.AUDIT_BRANCH,"port":5015},
   {"commit":sha,"branch":bridge.PREVIEW_37_BRANCH,"port":5015,"command":"git reset --hard"},
   {"commit":"not-sha","branch":bridge.PREVIEW_37_BRANCH,"port":5015},
  ]:
   with self.assertRaises(ValueError):bridge.parse("PREVIEW",json.dumps(malicious))
  self.assertEqual(bridge.parse("PREVIEW",json.dumps({"commit":sha,"port":5011})),{"commit":sha,"port":5011})
  with self.assertRaises(ValueError):
   bridge.snapshot(sha,"unapproved-branch")
 def test_preview_37_calls_isolated_snapshot_with_pinned_branch(self):
  from pathlib import Path
  sha="b"*40
  fake=Path("/tmp/up-pinned-preview-37-test")
  with patch.object(bridge,"catalog_database",return_value=(
   "beupfree-catalog-pg17-audit","127.0.0.1","5436",
   "uppulse_catalog","postgres","secret",33520,102018
  )),patch.object(bridge,"own",return_value=None), \
   patch.object(bridge,"cmd",return_value=""), \
   patch.object(bridge,"snapshot",return_value=fake) as snapshot, \
   patch.object(bridge,"validate",side_effect=RuntimeError("TEST_FAILS")), \
   patch.object(bridge.shutil,"rmtree") as rm:
   with self.assertRaisesRegex(RuntimeError,"TEST_FAILS"):
    bridge.serve(sha,5015,"basic",bridge.PREVIEW_37_BRANCH)
   snapshot.assert_called_once_with(sha,bridge.PREVIEW_37_BRANCH)
   rm.assert_called_once_with(fake,ignore_errors=True)
 def test_preview_37_rejects_wrong_db_clone_and_port_without_services(self):
  sha="b"*40
  with patch.object(bridge,"catalog_database",return_value=(
   "beupfree-catalog-pg17","127.0.0.1","5435",
   "uppulse_catalog","postgres","secret",33520,102018
  )),patch.object(bridge,"snapshot") as snapshot:
   with self.assertRaisesRegex(RuntimeError,"PREVIEW_VERIFIED_CLONE_REQUIRED"):
    bridge.serve(sha,5015,"basic",bridge.PREVIEW_37_BRANCH)
   snapshot.assert_not_called()
   with self.assertRaisesRegex(RuntimeError,"PREVIEW_37_PORT_NOT_ALLOWED"):
    bridge.serve(sha,5013,"basic",bridge.PREVIEW_37_BRANCH)
   snapshot.assert_not_called()
 def test_unified_homolog_branch_locked_to_port_5015_and_validated_sha(self):
  sha="c"*40
  for action,body in [
   ("PREVIEW",{"commit":sha,"port":5015,"profile":"basic","branch":bridge.HOMOLOG_BRANCH}),
   ("VALIDAR",{"commit":sha,"profile":"unit","branch":bridge.HOMOLOG_BRANCH}),
  ]:
   self.assertEqual(bridge.parse(action,json.dumps(body)),body)
  for body in [
   {"commit":sha,"port":5013,"branch":bridge.HOMOLOG_BRANCH},
   {"commit":sha,"port":5011,"branch":bridge.HOMOLOG_BRANCH},
   {"commit":sha,"port":5015,"branch":"main"},
   {"commit":sha,"port":5015,"branch":bridge.AUDIT_BRANCH},
   {"commit":sha,"port":5015,"branch":bridge.HOMOLOG_BRANCH,"command":"rm -rf /"},
  ]:
   with self.assertRaises(ValueError):bridge.parse("PREVIEW",json.dumps(body))
  self.assertEqual(bridge.parse("VALIDAR",json.dumps({"commit":sha,"branch":"main"})),{"commit":sha,"branch":"main"})
  with self.assertRaises(ValueError):
   bridge.parse("VALIDAR",json.dumps({"commit":sha,"branch":"unapproved-branch"}))
 def test_worktree_audit_empty_args_only_and_no_local_modification(self):
  self.assertEqual(bridge.parse("AUDITAR_WORKTREE","{}"),{})
  with self.assertRaises(ValueError):
   bridge.parse("AUDITAR_WORKTREE",'{"include_contents":true}')
  calls=[]
  def cmd(argv,**kwargs):
   calls.append(argv)
   if argv[:3]==["git","rev-parse","HEAD"]:return "a"*40
   if argv[:3]==["git","ls-remote","origin"]:return "b"*40+"\trefs/heads/feat/uppulse-missao10-supercatalogo"
   if argv[:3]==["git","status","--porcelain=v1"]:
    return chr(10).join([" M client/src/App.tsx","?? .env.local","?? scripts/local_patch.ts"])
   raise RuntimeError("UNKNOWN_COMMAND")
  with patch.object(bridge,"cmd",side_effect=cmd):
   result=bridge.execute("AUDITAR_WORKTREE",{})
   self.assertIn("changed_tracked=1",result)
   self.assertIn("untracked=2",result)
   self.assertIn("client/src/App.tsx",result)
   self.assertIn("scripts/local_patch.ts",result)
   self.assertNotIn(".env.local",result)
   self.assertIn("<sensitive-name-hidden>",result)
   self.assertTrue(all(argv[0]=="git" for argv in calls))
   self.assertFalse(any("checkout" in argv or "reset" in argv or "clean" in argv for argv in calls))
 def test_unified_homolog_uses_verified_clone_before_preview_snapshot(self):
  sha="c"*40
  with patch.object(bridge,"catalog_database",return_value=(
   "beupfree-catalog-pg17","127.0.0.1","5435",
   "uppulse_catalog","postgres","secret",33520,102018
  )),patch.object(bridge,"snapshot") as snapshot:
   with self.assertRaisesRegex(RuntimeError,"PREVIEW_VERIFIED_CLONE_REQUIRED"):
    bridge.serve(sha,5015,"basic",bridge.HOMOLOG_BRANCH)
   snapshot.assert_not_called()
 def test_unified_homolog_name_audit_runs_only_pinned_read_only_branch(self):
  sha="c"*40
  body={"commit":sha,"branch":bridge.HOMOLOG_BRANCH}
  self.assertEqual(bridge.parse("AUDITAR_NOMES",json.dumps(body)),body)
  with self.assertRaises(ValueError):
   bridge.parse("AUDITAR_NOMES",json.dumps({"commit":sha,"branch":"main"}))
  with self.assertRaises(ValueError):
   bridge.parse("AUDITAR_NOMES",json.dumps({"commit":sha,"branch":bridge.PREVIEW_37_BRANCH}))
 def test_name_audit_requires_exact_sha_and_no_user_commands(self):
  sha="b"*40
  self.assertEqual(bridge.parse("AUDITAR_NOMES",json.dumps({"commit":sha})),{"commit":sha})
  for bad in (
   "{}",'{"commit":"../workspaces"}',
   json.dumps({"commit":sha,"sql":"DELETE FROM products"}),
   json.dumps({"commit":sha,"branch":"main"}),
   json.dumps({"commit":sha,"maxRows":999999}),
  ):
   with self.assertRaises(ValueError):bridge.parse("AUDITAR_NOMES",bad)
 def test_name_audit_rejects_any_non_audited_database_before_snapshot(self):
  old=("beupfree-catalog-pg17","127.0.0.1","5435","uppulse_catalog",
       "postgres","secret",33520,102018)
  with patch.object(bridge,"catalog_database",return_value=old), \
       patch.object(bridge,"snapshot") as snapshot:
   with self.assertRaisesRegex(RuntimeError,"AUDIT_VERIFIED_CLONE_REQUIRED"):
    bridge.execute("AUDITAR_NOMES",{"commit":"b"*40})
   snapshot.assert_not_called()
 def test_name_audit_only_returns_aggregate_even_when_report_contains_raw_secret(self):
  from types import SimpleNamespace
  from pathlib import Path
  sha="b"*40
  answer={
   "status":"AUDIT_COMPLETE","mode":"READ_ONLY_RAW_FEED_SHADOW",
   "masterWrites":0,"offerWrites":0,"published":0,"sampleOnly":True,
   "sampledMerchants":1,"inspected":2,"totalStatuses":{
    "CANDIDATE":1,"PARTIAL":0,"REVIEW":0,"UNRECOGNIZED":1},
   "merchants":[{
    "merchant":"Loja Teste","scanned":2,"statuses":{
     "CANDIDATE":1,"PARTIAL":0,"REVIEW":0,"UNRECOGNIZED":1},
    "topUnreviewedTerms":[{"value":"kr7","count":1}],
    "rawSecret":"SHOULD_NOT_APPEAR"
   }],
  }
  def fake_run(argv,**kw):
   self.assertEqual(argv,["node","--import","tsx","scripts/product-knowledge-db-shadow.ts"])
   self.assertEqual(kw["env"]["UPPULSE_KNOWLEDGE_SHADOW_READ_ONLY"],"1")
   self.assertNotIn("DATABASE_URL",kw["env"])
   return SimpleNamespace(returncode=0,stdout=json.dumps(answer),stderr="")
  with patch.object(bridge,"catalog_database",return_value=(
   "beupfree-catalog-pg17-audit","127.0.0.1","5436",
   "uppulse_catalog","postgres","secret",33520,102018
  )),patch.object(bridge,"snapshot",return_value=Path("/tmp/testing-upulse")) as snapshot, \
   patch.object(bridge,"validate",return_value="PASSED"), \
   patch.object(bridge,"db_url",return_value="postgresql://secret"), \
   patch.object(bridge.subprocess,"run",side_effect=fake_run), \
   patch.object(bridge.shutil,"rmtree"):
   message=bridge.execute("AUDITAR_NOMES",{"commit":sha})
   snapshot.assert_called_once_with(sha,bridge.AUDIT_BRANCH)
   self.assertIn("kr7",message)
   self.assertNotIn("SHOULD_NOT_APPEAR",message)
   self.assertNotIn("postgresql://secret",message)
 def test_feed_audit_accepts_only_pinned_sha_and_numeric_merchant(self):
  body={"commit":"a"*40,"merchant":"17697"}
  self.assertEqual(bridge.parse("AUDITAR_FEEDS_AWIN",json.dumps(body)),body)
  for patch in ({"merchant":"1;id"},{"commit":"main"},{"url":"https://example.com"},{"secret":"abc"},{"directory":"/tmp"}):
   with self.assertRaises(ValueError):bridge.parse("AUDITAR_FEEDS_AWIN",json.dumps({**body,**patch}))

class AwinRefreshBridgeContract(unittest.TestCase):
 def test_fixed_actions_and_parameters(self):
  diag={"merchant":"17697"}
  plan={"commit":"a"*40,"merchant":"17697","feed":"53075"}
  self.assertEqual(bridge.parse("DIAGNOSTICAR_FEEDS_AWIN",json.dumps(diag)),diag)
  self.assertEqual(bridge.parse("PLANEJAR_ATUALIZACAO_AWIN",json.dumps(plan)),plan)
  for action,body in (("DIAGNOSTICAR_FEEDS_AWIN",{**diag,"path":"/tmp/a"}),("PLANEJAR_ATUALIZACAO_AWIN",{**plan,"sql":"DELETE FROM offers"}),("PLANEJAR_ATUALIZACAO_AWIN",{**plan,"feed":"$(id)"})):
   with self.assertRaises(ValueError):bridge.parse(action,json.dumps(body))
 def test_monitor_results_never_disclose_urls_or_secrets(self):
  row={"merchant":"17697","feed":"53075","state":"BLOCKED_DOWNLOAD_OR_AUDIT","records":10,"reason":"AWIN_HTTP_403","secret":"DO_NOT_RETURN"}
  data={"mode":"ACQUISITION_AND_AUDIT_ONLY","catalogWrites":0,"published":0,"results":[row]}
  self.assertEqual(bridge.safe_awin_results(data,"17697")[0]["reason"],"AWIN_HTTP_403")
  row["reason"]="https://secret.example/api"
  self.assertNotIn("secret",json.dumps(bridge.safe_awin_results(data,"17697")))
  with self.assertRaisesRegex(RuntimeError,"AWIN_NO_MATCHING_ACTIVE_FEEDS"):
   bridge.safe_awin_results(data,"17698")
 def test_plan_never_accepts_writes_or_out_of_scope_db(self):
  with self.assertRaisesRegex(RuntimeError,"REFRESH_PLAN_UNSAFE"):
   bridge.safe_refresh_plan({"catalogWrites":1},"17697","53075")
  with patch.object(bridge,"catalog_database",return_value=("wrong","127.0.0.1","5435","postgres","u","p",1,1)),patch.object(bridge,"snapshot") as snapshot:
   with self.assertRaisesRegex(RuntimeError,"AUDIT_VERIFIED_CLONE_REQUIRED"):
    bridge.execute("PLANEJAR_ATUALIZACAO_AWIN",{"commit":"a"*40,"merchant":"17697","feed":"53075"})
   snapshot.assert_not_called()
 def test_plan_summary_aggregate_only(self):
  counts={"inspected":3,"newEligible":1,"newExcludedOrReview":1,"unchangedEligible":1,"unchangedExcludedOrReview":0,"commercialChangeCandidate":0,"metadataChangeCandidate":0,"identityChangeReview":0,"existingNoLongerEligible":0,"missingFromCompleteFeed":0,"unresolvedEligible":0}
  data={"mode":"READ_ONLY_REFRESH_PLAN","complete":True,"catalogWrites":0,"published":0,"automaticDeactivationAllowed":False,"source":{"merchant":"17697","feed":"53075","count":3},"baselineCount":1,"counts":counts,"secret":"DO_NOT_RETURN"}
  result=bridge.safe_refresh_plan(data,"17697","53075")
  self.assertEqual(result["counts"],counts)
  self.assertNotIn("DO_NOT_RETURN",json.dumps(result))
  data["counts"]["inspected"]=2
  with self.assertRaisesRegex(RuntimeError,"REFRESH_PLAN_COUNTS_INVALID"):
   bridge.safe_refresh_plan(data,"17697","53075")

class IncrementalReadOnlyV143(unittest.TestCase):
 def test_presence_action_strict_scope(self):
  body={"commit":"a"*40,"merchant":"17697"}
  self.assertEqual(bridge.parse("PLANEJAR_PRESENCA_AWIN",json.dumps(body)),body)
  for invalid in ({**body,"feed":"53075"},{**body,"merchant":"17698"},{**body,"command":"id"}):
   with self.assertRaises(ValueError):bridge.parse("PLANEJAR_PRESENCA_AWIN",json.dumps(invalid))
  with patch.object(bridge,"catalog_database",return_value=("wrong","127.0.0.1","5435","postgres","u","p",1,1)),patch.object(bridge,"snapshot") as snapshot:
   with self.assertRaisesRegex(RuntimeError,"AUDIT_VERIFIED_CLONE_REQUIRED"):bridge.execute("PLANEJAR_PRESENCA_AWIN",body)
   snapshot.assert_not_called()
 def test_presence_output_only_aggregate_and_closed_partition(self):
  data={"mode":"MERCHANT_PRESENCE_READ_ONLY","merchant":"17697","complete":True,"automaticDeactivationAllowed":False,"catalogWrites":0,"published":0,"baselineCount":3,"feeds":[{"feed":f,"records":10,"secret":"DO_NOT_RETURN"} for f in ("53075","53089","53091")],"counts":{"presentSameFeed":1,"presentOtherFeed":1,"presentMultipleFeeds":0,"identifierConflict":0,"insufficientIdentity":0,"absentFromAllVerifiedFeeds":1},"secret":"DO_NOT_RETURN"}
  result=bridge.safe_presence_plan(data,"17697")
  self.assertNotIn("DO_NOT_RETURN",json.dumps(result))
  for invalid in ({**data,"catalogWrites":1},{**data,"automaticDeactivationAllowed":True},{**data,"baselineCount":4},{**data,"feeds":data["feeds"][:2]}):
   with self.assertRaises(RuntimeError):bridge.safe_presence_plan(invalid,"17697")
 def test_commercial_preflight_summary(self):
  counts={"inspected":1,"newEligible":0,"newExcludedOrReview":0,"unchangedEligible":0,"unchangedExcludedOrReview":0,"commercialChangeCandidate":1,"metadataChangeCandidate":0,"identityChangeReview":0,"existingNoLongerEligible":0,"missingFromCompleteFeed":0,"unresolvedEligible":0}
  pc={"sourceReview":0,"notPriceChange":0,"chainReview":0,"baselinePriceMismatch":0,"readyPriceChange":1}
  pre={"mode":"COMMERCIAL_PRICE_PREFLIGHT_READ_ONLY","candidateCount":1,"counts":pc,"automaticWritesAllowed":False,"catalogWrites":0,"published":0,"secret":"DO_NOT_RETURN"}
  data={"mode":"READ_ONLY_REFRESH_PLAN","complete":True,"catalogWrites":0,"published":0,"automaticDeactivationAllowed":False,"source":{"merchant":"17697","feed":"53075","count":1},"baselineCount":1,"counts":counts,"commercialPreflight":pre}
  result=bridge.safe_refresh_plan(data,"17697","53075")
  self.assertEqual(result["commercialPreflight"]["counts"],pc)
  self.assertNotIn("DO_NOT_RETURN",json.dumps(result))
  for invalid in ({**pre,"candidateCount":2},{**pre,"catalogWrites":1},{**pre,"automaticWritesAllowed":True}):
   with self.assertRaises(RuntimeError):bridge.safe_refresh_plan({**data,"commercialPreflight":invalid},"17697","53075")

class PriceCloneBatchV144(unittest.TestCase):
 def test_scope(self):
  body={"commit":"a"*40,"merchant":"17697","feeds":{"53075":16},"confirm":"APPLY_AUDITED_CLONE"}
  self.assertEqual(bridge.parse("ATUALIZAR_PRECOS_AWIN_CLONE",json.dumps(body)),body)
  for invalid in ({**body,"command":"id"},{**body,"confirm":"yes"},{**body,"feeds":{"53075":True}},{**body,"feeds":{"$(id)":16}}):
   with self.assertRaises(ValueError):bridge.parse("ATUALIZAR_PRECOS_AWIN_CLONE",json.dumps(invalid))
  with patch.object(bridge,"catalog_database",return_value=("wrong","127.0.0.1","5435","postgres","u","p",1,1)),patch.object(bridge,"snapshot") as snapshot:
   with self.assertRaisesRegex(RuntimeError,"AUDIT_VERIFIED_CLONE_REQUIRED"):bridge.execute("ATUALIZAR_PRECOS_AWIN_CLONE",body)
   snapshot.assert_not_called()
 def test_safe_result(self):
  args={"merchant":"17697","feeds":{"53075":16,"53089":39}}
  report={"mode":"AUDITED_CLONE_PRICE_BATCH","merchant":"17697","backupVerified":True,"published":0,"results":[{"feed":"53075","expected":16,"state":"APPLIED","changed":16},{"feed":"53089","expected":39,"state":"BLOCKED","changed":0,"reason":"PRICE_CLONE_COMMERCIAL_GATE","secret":"DO_NOT_RETURN"}]}
  result=bridge.safe_price_batch(report,args)
  self.assertEqual(result["catalogWrites"],16)
  self.assertEqual(result["status"],"PARTIAL_OR_BLOCKED")
  self.assertNotIn("DO_NOT_RETURN",json.dumps(result))
  with self.assertRaises(RuntimeError):bridge.safe_price_batch({**report,"backupVerified":False},args)

class IndependentPreviewLane(unittest.TestCase):
 def test_readonly_preview_and_status_not_queued_behind_price_job(self):
  items=[{"number":1,"title":"[UPPULSE-AGENT] ATUALIZAR_PRECOS_AWIN_CLONE","author":{"login":"edineilemes-source"},"body":json.dumps({"commit":"a"*40,"merchant":"17697","feeds":{"53075":16},"confirm":"APPLY_AUDITED_CLONE"})},
   {"number":2,"title":"[UPPULSE-AGENT] PREVIEW","author":{"login":"edineilemes-source"},"body":json.dumps({"commit":"a"*40,"port":5015,"branch":bridge.HOMOLOG_BRANCH})},
   {"number":3,"title":"[UPPULSE-AGENT] PREVIEW","author":{"login":"edineilemes-source"},"body":json.dumps({"commit":"a"*40,"port":5013})},
   {"number":4,"title":"[UPPULSE-AGENT] STATUS","author":{"login":"edineilemes-source"},"body":"{}"}]
  with patch.object(bridge,"gh",return_value=json.dumps(items)),patch.object(bridge,"seen",return_value=set()),patch.object(bridge,"mark",return_value=True) as mark,patch.object(bridge,"report"),patch.object(bridge,"execute",return_value="ok") as execute:
   bridge.cycle(True)
   self.assertEqual([c.args[0] for c in execute.call_args_list],["PREVIEW","STATUS"])
   self.assertEqual([c.args[0] for c in mark.call_args_list],[2,4])
   execute.reset_mock();mark.reset_mock()
   bridge.cycle(False)
   self.assertEqual([c.args[0] for c in execute.call_args_list],["ATUALIZAR_PRECOS_AWIN_CLONE","PREVIEW"])
   self.assertEqual([c.args[0] for c in mark.call_args_list],[1,3])

class MainReleasePreview(unittest.TestCase):
 def test_main_pinned_and_readonly_port(self):
  payload={"commit":"a"*40,"branch":"main","port":5016,"profile":"basic"}
  self.assertEqual(bridge.parse("PREVIEW",json.dumps(payload)),payload)
  with self.assertRaises(ValueError):bridge.parse("PREVIEW",json.dumps({**payload,"port":5015}))
  with self.assertRaises(RuntimeError):bridge.serve("a"*40,5016,branch=bridge.BRANCH)
  with patch.object(bridge,"catalog_database",return_value=("wrong","127.0.0.1","5432","wrong","x","x",1,1)):
   with self.assertRaisesRegex(RuntimeError,"PREVIEW_VERIFIED_CLONE_REQUIRED"):bridge.serve("a"*40,5016,branch="main")

class PlatformIssueFooter(unittest.TestCase):
 FOOTER="\n\n---\n_Generated by [Claude Code](https://claude.ai/code)_"
 def test_exact_footer_is_ignored_for_status_and_json_actions(self):
  self.assertEqual(bridge.ISSUE_FOOTER,self.FOOTER)
  self.assertEqual(bridge.parse("STATUS",bridge.issue_body({"body":"{}"+self.FOOTER})),{})
  payload={"commit":"a"*40,"profile":"basic"}
  self.assertEqual(bridge.parse("VALIDAR",bridge.issue_body({"body":json.dumps(payload)+self.FOOTER})),payload)
  self.assertEqual(bridge.issue_body({"body":"{}"+self.FOOTER+"\n"}),"{}")
  self.assertEqual(bridge.issue_body({"body":"{}"}),"{}")
  self.assertEqual(bridge.issue_body({"body":None}),"")
 def test_footer_never_legitimizes_other_content(self):
  for body in ('{"command":"rm -rf /"}'+self.FOOTER,"{} extra"+self.FOOTER,"{}"+self.FOOTER+" extra",
   "{}\n\n---\n_Generated by [Someone Else](https://example.com)_",
   self.FOOTER.replace("Claude Code","Claude  Code")+"x"):
   with self.assertRaises(ValueError):bridge.parse("STATUS",bridge.issue_body({"body":body}))
 def test_cycle_runs_footer_issue_only_from_owner_and_still_rejects_extra_keys(self):
  owner={"login":"edineilemes-source"}
  items=[{"number":10,"title":"[UPPULSE-AGENT] STATUS","author":owner,"body":"{}"+self.FOOTER},
   {"number":11,"title":"[UPPULSE-AGENT] STATUS","author":{"login":"someone-else"},"body":"{}"+self.FOOTER},
   {"number":12,"title":"[UPPULSE-AGENT] VALIDAR","author":owner,"body":json.dumps({"commit":"a"*40,"command":"id"})+self.FOOTER}]
  with patch.object(bridge,"gh",return_value=json.dumps(items)),patch.object(bridge,"seen",return_value=set()),patch.object(bridge,"mark",return_value=True),patch.object(bridge,"report") as report,patch.object(bridge,"execute",return_value="ok") as execute:
   bridge.cycle(True)
   self.assertEqual([c.args for c in execute.call_args_list],[("STATUS",{})])
   self.assertEqual([c.args[0] for c in report.call_args_list],[10,10])
   self.assertTrue(report.call_args_list[-1].args[1].startswith("SUCCESS: ok"))
   execute.reset_mock();report.reset_mock()
   bridge.cycle(False)
   execute.assert_not_called()
   self.assertEqual([c.args[0] for c in report.call_args_list],[12])
   self.assertTrue(report.call_args_list[0].args[1].startswith("BLOCKED: BAD_PARAMETERS"))
class VisualBranchPreview(unittest.TestCase):
 DB=("beupfree-catalog-pg17-audit","127.0.0.1","5436","uppulse_catalog","postgres","secret",33520,102018)
 def test_visual_branch_is_preview_only_and_locked_to_port_5015(self):
  sha="d"*40
  self.assertEqual(bridge.VISUAL_BRANCH,"feat/uppulse-visual-moderno-20261210")
  correct={"commit":sha,"branch":bridge.VISUAL_BRANCH,"port":5015,"profile":"basic"}
  self.assertEqual(bridge.parse("PREVIEW",json.dumps(correct)),correct)
  for action,body in (
   ("PREVIEW",{"commit":sha,"branch":bridge.VISUAL_BRANCH,"port":5016}),
   ("PREVIEW",{"commit":sha,"branch":bridge.VISUAL_BRANCH,"port":5013}),
   ("PREVIEW",{"commit":sha,"branch":bridge.VISUAL_BRANCH,"port":5015,"command":"id"}),
   ("PREVIEW",{"commit":sha,"branch":"feat/uppulse-visual-moderno-20261211","port":5015}),
   ("PREVIEW",{"commit":sha,"branch":bridge.VISUAL_BRANCH+"x","port":5015}),
   ("PREVIEW",{"commit":"not-sha","branch":bridge.VISUAL_BRANCH,"port":5015}),
   ("VALIDAR",{"commit":sha,"profile":"unit","branch":bridge.VISUAL_BRANCH}),
   ("AUDITAR_NOMES",{"commit":sha,"branch":bridge.VISUAL_BRANCH})):
   with self.assertRaises(ValueError):bridge.parse(action,json.dumps(body))
 def test_existing_branch_rules_are_unchanged(self):
  sha="d"*40
  self.assertEqual(bridge.PRODUCTION_LIKE_BRANCHES,{bridge.MAIN_BRANCH,bridge.VISUAL_BRANCH})
  for body in ({"commit":sha,"branch":"main","port":5015},{"commit":sha,"branch":bridge.AUDIT_BRANCH,"port":5015}):
   with self.assertRaises(ValueError):bridge.parse("PREVIEW",json.dumps(body))
  with self.assertRaisesRegex(RuntimeError,"MAIN_PREVIEW_BRANCH_REQUIRED"):bridge.serve(sha,5016,"basic",bridge.VISUAL_BRANCH)
 def test_visual_branch_requires_verified_clone_and_port_before_any_snapshot(self):
  sha="d"*40
  wrong=("beupfree-catalog-pg17","127.0.0.1","5435","uppulse_catalog","postgres","secret",33520,102018)
  with patch.object(bridge,"catalog_database",return_value=wrong),patch.object(bridge,"snapshot") as snapshot:
   with self.assertRaisesRegex(RuntimeError,"PREVIEW_VERIFIED_CLONE_REQUIRED"):bridge.serve(sha,5015,"basic",bridge.VISUAL_BRANCH)
   with self.assertRaisesRegex(RuntimeError,"PREVIEW_37_PORT_NOT_ALLOWED"):bridge.serve(sha,5013,"basic",bridge.VISUAL_BRANCH)
   snapshot.assert_not_called()
 def test_visual_branch_runs_like_main_build_start_readonly_demo_vitrine(self):
  import tempfile
  from pathlib import Path
  sha="d"*40
  fake=Path(tempfile.mkdtemp(prefix="up-visual-test-"))
  seen={}
  def popen(args,**kw):
   seen["args"]=args;seen["env"]=kw["env"]
   raise RuntimeError("STOP_AFTER_START")
  with tempfile.TemporaryDirectory() as state,patch.object(bridge,"S",Path(state)), \
   patch.object(bridge,"catalog_database",return_value=self.DB),patch.object(bridge,"own",return_value=None), \
   patch.object(bridge,"cmd",return_value="") as cmd,patch.object(bridge,"snapshot",return_value=fake) as snapshot, \
   patch.object(bridge,"validate"),patch.object(bridge.subprocess,"Popen",side_effect=popen):
   with self.assertRaisesRegex(RuntimeError,"STOP_AFTER_START"):bridge.serve(sha,5015,"basic",bridge.VISUAL_BRANCH)
  snapshot.assert_called_once_with(sha,bridge.VISUAL_BRANCH)
  self.assertIn((["npm","run","build"],),[c.args for c in cmd.call_args_list])
  self.assertEqual(seen["args"],["npm","run","start"])
  env=seen["env"]
  self.assertEqual((env["PORT"],env["PUBLIC_DEMO_MODE"],env["PGOPTIONS"],env["UPPULSE_CURATOR_TEST_NO_AUTH"],env["UPPULSE_CURATOR_AUTO_PUBLISH"],env["RESEARCH_PAID_ENABLED"]),
   ("5015","true","-c default_transaction_read_only=on","false","false","false"))
  self.assertEqual((env["VITE_UPPULSE_37_PREVIEW"],env["UPPULSE_PRODUCTION_RELEASE"]),("false","false"))
  import shutil;shutil.rmtree(fake,ignore_errors=True)
# Include the separately isolated Docker recovery fixtures in the existing CI gate.
def load_tests(loader,suite,pattern):
 import runpy
 tests=runpy.run_path(str(FILE.with_name("test-bridge-db-recovery.py")))
 suite.addTests(loader.loadTestsFromTestCase(tests["RecoveryTests"]))
 return suite
 def test_model_autostart_uses_only_private_receipt_and_can_be_disabled(self):
  import tempfile
  with tempfile.TemporaryDirectory() as d,patch.object(bridge,"S",pathlib.Path(d)),patch.object(bridge,"own",return_value=None),patch.object(bridge,"serve",return_value="preview") as serve:
   self.assertEqual(bridge.resume_model_preview(),"MODEL_AUTOSTART_NO_RECEIPT")
   p=pathlib.Path(d)/"model-index-receipt.json"
   receipt={"status":"PRIVATE_HISTORY_CAPTURED","commit":"a"*40,"missingProducts":0,"sourceDbWrites":0,"published":0,"modelIndex":{"snapshotId":"b"*64,"offers":10,"models":5}}
   p.write_text(json.dumps(receipt));p.chmod(0o600)
   self.assertEqual(bridge.resume_model_preview(),"preview")
   serve.assert_called_once_with("a"*40,5017,"basic","main",rakuten=True,model_snapshot="b"*64,resume_model=True)
   serve.reset_mock()
   bridge.set_model_autostart(False)
   self.assertEqual(bridge.resume_model_preview(),"MODEL_AUTOSTART_DISABLED")
   serve.assert_not_called()
   bridge.set_model_autostart(True)
   for bad in (dict(receipt,missingProducts=1),dict(receipt,published=1),dict(receipt,commit="bad"),dict(receipt,sourceDbWrites=1)):
    p.write_text(json.dumps(bad))
    with self.assertRaises(RuntimeError):bridge.resume_model_preview()
   serve.assert_not_called()
   p.write_text(json.dumps(receipt));p.chmod(0o644)
   with self.assertRaisesRegex(RuntimeError,"MODEL_AUTOSTART_RECEIPT_PRIVATE"):bridge.resume_model_preview()
 def test_model_autostart_never_overwrites_existing_managed_port(self):
  import tempfile
  with tempfile.TemporaryDirectory() as d,patch.object(bridge,"S",pathlib.Path(d)),patch.object(bridge,"own",return_value={"commit":"c"*40}),patch.object(bridge,"serve") as serve:
   p=pathlib.Path(d)/"model-index-receipt.json"
   p.write_text(json.dumps({"status":"PRIVATE_HISTORY_CAPTURED","commit":"a"*40,"missingProducts":0,"sourceDbWrites":0,"published":0,"modelIndex":{"snapshotId":"b"*64,"offers":10,"models":5}}));p.chmod(0o600)
   with self.assertRaisesRegex(RuntimeError,"PORT_MANAGED_BY_DIFFERENT_COMMIT"):bridge.resume_model_preview()
   serve.assert_not_called()
 def test_autostart_cannot_select_other_snapshot_or_port(self):
  with patch.object(bridge,"model_resume_receipt",return_value=("a"*40,"b"*64)),patch.object(bridge,"recover_databases") as recover:
   for sha,port,snap in (("c"*40,5017,"b"*64),("a"*40,5016,"b"*64),("a"*40,5017,"c"*64)):
    with self.assertRaisesRegex(RuntimeError,"MODEL_AUTOSTART_SCOPE"):bridge.serve(sha,port,"basic","main",rakuten=True,model_snapshot=snap,resume_model=True)
   recover.assert_not_called()
 def test_explicit_stop_disables_autostart_even_if_not_running(self):
  import tempfile
  with tempfile.TemporaryDirectory() as d,patch.object(bridge,"S",pathlib.Path(d)),patch.object(bridge,"own",return_value=None):
   bridge.execute("PARAR PREVIEW",{"port":5017})
   self.assertTrue((pathlib.Path(d)/"preview-5017-autostart-disabled").exists())
if __name__=="__main__":unittest.main()
