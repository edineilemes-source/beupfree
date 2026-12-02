#!/usr/bin/env python3
"""Static safeguards for Codespaces autoresume / port forwarding."""
import pathlib,re,unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
INSTALL=(ROOT/"scripts/uppulse_homolog_autostart_install.sh").read_text()
RESUME=(ROOT/"scripts/uppulse_homolog_autoresume_5015.sh").read_text()
class AutoResumeContract(unittest.TestCase):
 def test_fixed_port_branch_and_single_verified_repo(self):
  for s in (INSTALL,RESUME):
   self.assertIn("homolog/uppulse-consolidado-20261201",s)
   self.assertIn("edineilemes-source/beupfree",s)
   self.assertIn("uppulse-homolog-consolidado.yml",s)
   self.assertIn('r.get("conclusion")=="success"',s)
  self.assertIn('port="5015"',RESUME)
  self.assertIn('"port":5015',RESUME)
 def test_agent_owns_preview_no_checkout_mutations(self):
  self.assertIn('[UPPULSE-AGENT] PREVIEW',RESUME)
  self.assertIn('bash "$ensure"',RESUME)
  self.assertIn('exec 9>"$state/autoresume-5015.lock"',RESUME)
  self.assertIn("flock -n 9",RESUME)
  self.assertIn("default", "default") if False else None
  for s in (INSTALL,RESUME):
   self.assertNotRegex(s,r"(?m)^\s*(git\s+(?:checkout|reset|clean|push|merge)|docker\s+(?:rm|compose|run)|npm\s+run\s+dev|kill\s+-)")
 def test_only_existing_audited_clone_may_start(self):
  self.assertIn('clone="beupfree-catalog-pg17-audit"',RESUME)
  self.assertIn('docker inspect --format',RESUME)
  self.assertIn('docker start "$clone"',RESUME)
  self.assertNotIn('docker create',RESUME)
  self.assertNotIn('docker run',RESUME)
  self.assertNotIn('5013"',RESUME.split('port="5015"')[1])
 def test_install_updates_only_user_port_settings_non_destructively(self):
  self.assertIn('remote.autoForwardPorts',INSTALL)
  self.assertIn('remote.portsAttributes',INSTALL)
  self.assertIn('onAutoForward',INSTALL)
  self.assertIn('openBrowser',INSTALL)
  self.assertIn('grep -Fqx "$hook"',INSTALL)
  self.assertIn('os.replace(temp,p)',INSTALL)
  self.assertIn('UPPULSE_BRIDGE_SOURCE_REF="$ref"',INSTALL)
 def test_never_wakes_stopped_codespace_or_claims_rebuild(self):
  self.assertNotIn("gh codespace start",INSTALL+RESUME)
  self.assertNotIn("gh codespace rebuild",INSTALL+RESUME)
  self.assertNotIn("postStartCommand",INSTALL+RESUME)
if __name__=="__main__":
 unittest.main()
