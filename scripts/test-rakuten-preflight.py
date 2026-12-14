import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch,Mock
spec=importlib.util.spec_from_file_location("provision",Path(__file__).with_name("provision-rakuten-preproduction.py"))
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
def container(running=False,owner="x"):
    return {"Config":{"Labels":{m.LABEL:owner}},"Mounts":[{"Name":m.VOLUME,"Destination":"/var/lib/postgresql/data"}],"HostConfig":{"PortBindings":{"5432/tcp":[{"HostIp":"127.0.0.1","HostPort":"5437"}]}},"State":{"Running":running}}
class PreflightTests(unittest.TestCase):
    def check(self,running=False,owner="x",returncode=0):
        with patch.object(m,"check_private"),patch.object(m,"owner_state",return_value={"owner":"x","writer":"fixture"}),patch.object(m,"inspect",side_effect=[container(running,owner),{"Labels":{m.LABEL:"x"}}]),patch.object(m,"run") as run,patch.object(m.subprocess,"run",return_value=Mock(returncode=returncode)):
            if owner!="x":
                with self.assertRaisesRegex(RuntimeError,"PREPRODUCTION_OWNER_MISMATCH"):
                    m.preflight_existing("a"*64,"b"*64,74284)
                run.assert_not_called()
            elif returncode!=0:
                with self.assertRaisesRegex(RuntimeError,"PREPRODUCTION_BASELINE_OR_AUTH_FAILED"):
                    m.preflight_existing("a"*64,"b"*64,74284)
            else:
                result=m.preflight_existing("a"*64,"b"*64,74284)
                self.assertEqual(result["recovered"],not running)
                if running:
                    run.assert_not_called()
                else:
                    run.assert_called_once_with(["docker","start",m.NAME])
    def test_stopped(self): self.check()
    def test_running(self): self.check(True)
    def test_wrong_owner(self): self.check(owner="wrong")
    def test_auth_failure(self): self.check(True,returncode=4)
if __name__=="__main__":
    unittest.main()
