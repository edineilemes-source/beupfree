import os, pathlib, runpy, tempfile, unittest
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

if __name__=="__main__":unittest.main()
