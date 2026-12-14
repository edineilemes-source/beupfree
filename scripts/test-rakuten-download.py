import gzip
import importlib.util
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
spec=importlib.util.spec_from_file_location("download",Path(__file__).with_name("rakuten-download.py"))
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
class DownloadTests(unittest.TestCase):
    def test_secret_env_and_invalid_multiline(self):
        with patch.dict(os.environ,{m.SECRET:"fixture-secret"}):
            self.assertEqual(m.read_password(),"fixture-secret")
        with patch.dict(os.environ,{m.SECRET:"bad\nsecret"}):
            with self.assertRaisesRegex(RuntimeError,"CREDENTIAL_INVALID"):
                m.read_password()
    def test_gzip_and_header(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/m.FILE
            p.write_bytes(gzip.compress(b"HDR|43984|Fixture|14/12/2026 00:00:00\nTRL|0\n"))
            self.assertEqual(len(m.verify(p)),64)
            p.write_bytes(gzip.compress(b"HDR|12345|Wrong\n"))
            with self.assertRaisesRegex(RuntimeError,"FEED_HEADER_INVALID"):
                m.verify(p)
    def test_private_directory_guard(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"private"
            p.mkdir(mode=0o755)
            with self.assertRaisesRegex(RuntimeError,"PRIVATE_DIRECTORY_REQUIRED"):
                m.private_dir(p)
if __name__=="__main__":
    unittest.main()
