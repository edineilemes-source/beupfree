import json, os, pathlib, runpy, tempfile, unittest, subprocess
from unittest.mock import patch
from types import SimpleNamespace

class RecoveryTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        with patch.dict(os.environ, {"UPPULSE_BRIDGE_STATE_DIR":self.tmp.name}):
            self.agent=runpy.run_path(str(pathlib.Path(__file__).with_name("uppulse_codespace_agent.py")))
        self.g=self.agent["recover_databases"].__globals__
    def test_scope_rejected_before_any_start(self):
        with patch.dict(self.g, {"recovery_scope":lambda _: (_ for _ in ()).throw(RuntimeError("WRONG_OWNER")),
                                "cmd":lambda *a,**k:self.fail("Unexpected Docker command")}):
            with self.assertRaisesRegex(RuntimeError,"WRONG_OWNER"):
                self.agent["recover_databases"]()
    def test_start_only_stopped_and_idempotent(self):
        status={"5436":"exited","5437":"running","5438":"exited"}
        ids={p: str(i)*64 for i,p in enumerate(status,1)}
        started=[]
        def scope(p):return ids[p],status[p],"postgres"
        def cmd(args,**kw):
            if args[:2]==["docker","start"]:
                port=next(p for p,c in ids.items() if c==args[2])
                started.append(port);status[port]="running";return ""
            if "pg_controldata" in args:return "Database system identifier: 7699654111778938913"
            self.fail("Unexpected command")
        with patch.dict(self.g,{"recovery_scope":scope,"cmd":cmd,
           "catalog_database":lambda:("beupfree-catalog-pg17-audit","127.0.0.1","5436","uppulse_catalog",None,None,1,1)}),patch("subprocess.run",return_value=SimpleNamespace(returncode=0)):
            self.assertTrue(self.agent["recover_databases"]()["5438"]["started"])
            self.assertFalse(self.agent["recover_databases"]()["5438"]["started"])
        self.assertEqual(started,["5436","5438"])
    def test_bad_port_binding(self):
        with patch.dict(self.g,{"recovery_inspect":lambda *a:{"Name":"/beupfree-price-history-pg17","HostConfig":{"PortBindings":{"5432/tcp":[{"HostIp":"0.0.0.0","HostPort":"5438"}]}}}}):
            with self.assertRaisesRegex(RuntimeError,"RECOVERY_CONTAINER_SCOPE_5438"):
                self.agent["recovery_scope"]("5438")
    def test_issue_recovery_has_no_arguments(self):
        self.assertEqual(self.agent["parse"]("RECUPERAR_BANCOS","{}"),{})
        with self.assertRaises(ValueError):
            self.agent["parse"]("RECUPERAR_BANCOS",'{"command":"docker rm"}')

    def test_homologation_requires_valid_receipt_before_stop(self):
        sha="a"*40
        receipt=pathlib.Path(self.tmp.name)/"model-index-receipt.json"
        receipt.write_text(json.dumps({"commit":sha,"missingProducts":1,"modelIndex":{"snapshotId":"b"*64},"candidateValidation":{"reviewed":85}}))
        with patch.dict(self.g,{"capture_private_models":lambda _: "capture", "own":lambda _:self.fail("Cannot stop preview before verified receipt")}):
            with self.assertRaisesRegex(RuntimeError,"MODEL_HOMOLOGATION_RECEIPT"):
                self.agent["homologate_models"](sha)
    def test_homologation_exact_snapshot_and_preview(self):
        sha="a"*40
        snapshot="b"*64
        receipt=pathlib.Path(self.tmp.name)/"model-index-receipt.json"
        receipt.write_text(json.dumps({"commit":sha,"missingProducts":0,"modelIndex":{"snapshotId":snapshot},"candidateValidation":{"reviewed":85}}))
        calls=[]
        with patch.dict(self.g,{"capture_private_models":lambda s:calls.append(("capture",s)) or "captured",
           "own":lambda _:False,"serve":lambda *a,**kw:calls.append((a,kw)) or "HTTP 200"}):
            self.assertEqual(self.agent["homologate_models"](sha),"captured; HTTP 200")
        self.assertEqual(calls,[("capture",sha),((sha,5017,"basic","main"),{"rakuten":True,"model_snapshot":snapshot})])


class LifecycleTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home=pathlib.Path(self.tmp.name)
        self.bin=self.home/"bin"
        self.bin.mkdir()
        self.ensure=self.home/".local/share/uppulse-bridge/uppulse_bridge_ensure.sh"
        self.ensure.parent.mkdir(parents=True)
        self.marker=self.home/"called"
        self.script=pathlib.Path(__file__).with_name("uppulse_bridge_post_start.sh")
    def stub(self,name,body):
        path=self.bin/name
        path.write_text("#!/bin/bash\n"+body+"\n")
        path.chmod(0o700)
    def run_hook(self,codespaces="true"):
        env={**os.environ,"HOME":str(self.home),"CODESPACES":codespaces,
             "PATH":str(self.bin)+os.pathsep+os.environ["PATH"],"MARKER":str(self.marker)}
        return subprocess.run(["bash",str(self.script)],env=env,capture_output=True,text=True,timeout=15)
    def test_non_codespaces_no_side_effect(self):
        self.ensure.write_text('touch "$MARKER"')
        self.assertEqual(self.run_hook("false").returncode,0)
        self.assertFalse(self.marker.exists())
    def test_missing_installation_no_provisioning(self):
        result=self.run_hook()
        self.assertEqual(result.returncode,0)
        self.assertIn("UPPULSE_AUTOSTART_NOT_INSTALLED",result.stdout)
        self.assertFalse(self.marker.exists())
    def test_wait_then_call_existing_bridge(self):
        self.ensure.write_text('touch "$MARKER"')
        self.stub("gh",'exit 0')
        self.stub("docker",'if [[ ! -f "$HOME/docker-ready" ]]; then touch "$HOME/docker-ready"; exit 1; fi')
        self.stub("sleep","exit 0")
        result=self.run_hook()
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertTrue(self.marker.exists())
        self.assertIn("UPPULSE_AUTOSTART_BRIDGE_REQUESTED",result.stdout)
    def test_never_launch_without_dependencies(self):
        self.ensure.write_text('touch "$MARKER"')
        self.stub("gh","exit 1")
        self.stub("sleep","exit 0")
        result=self.run_hook()
        self.assertNotEqual(result.returncode,0)
        self.assertIn("UPPULSE_AUTOSTART_WAIT_EXPIRED",result.stdout)
        self.assertFalse(self.marker.exists())
    def test_bridge_failure_not_reported_as_success(self):
        self.ensure.write_text("exit 2")
        self.stub("gh","exit 0")
        self.stub("docker","exit 0")
        result=self.run_hook()
        self.assertEqual(result.returncode,2)
        self.assertNotIn("UPPULSE_AUTOSTART_BRIDGE_REQUESTED",result.stdout)
    def test_shell_scripts_parse(self):
        root=pathlib.Path(__file__).resolve().parent
        for name in ("uppulse_bridge_post_start.sh","uppulse_bridge_ensure.sh","uppulse_enable_editor_autostart.sh"):
            result=subprocess.run(["bash","-n",str(root/name)],capture_output=True,text=True)
            self.assertEqual(result.returncode,0,result.stderr)
    def test_canonical_lifecycle_and_only_private_preview_port(self):
        root=pathlib.Path(__file__).resolve().parent.parent
        conf=json.loads((root/".devcontainer/devcontainer.json").read_text())
        self.assertEqual(conf["postStartCommand"],"bash scripts/uppulse_bridge_post_start.sh")
        self.assertEqual(conf["forwardPorts"],[5017])
        self.assertNotIn("image",conf)
        task=json.loads((root/".vscode/tasks.json").read_text())["tasks"][0]
        self.assertEqual(task["runOptions"]["runOn"],"folderOpen")
        self.assertEqual(task["args"],["${workspaceFolder}/scripts/uppulse_bridge_post_start.sh"])

if __name__=="__main__":unittest.main()
