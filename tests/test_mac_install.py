# Tests import the program modules from the repository root.
import sys as _sys; from pathlib import Path as _Path
_ROOT = _Path(__file__).resolve().parent.parent; _sys.path[:0] = [str(_ROOT), str(_ROOT / 'packages')]
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import install_native as installer

class MacInstallTests(unittest.TestCase):
    def test_user_manifests_and_quoted_launcher(self):
        with tempfile.TemporaryDirectory(dir=installer.ROOT) as tmp:
            root=Path(tmp)/"Researcher's papers";root.mkdir()
            home=Path(tmp)/'Home';home.mkdir()
            with patch.object(installer,'ROOT',root),patch.object(installer.sys,'platform','darwin'),patch.object(Path,'home',return_value=home):
                installer.install('a'*32);installer.install('b'*32)
            for browser in ('Google/Chrome','Microsoft Edge'):
                manifest=json.loads((home/'Library/Application Support'/browser/'NativeMessagingHosts'/f'{installer.HOST}.json').read_text())
                self.assertEqual(len(manifest['allowed_origins']),2)
                self.assertTrue(Path(manifest['path']).is_absolute())
            launcher=(root/'native_host.sh').read_text()
            self.assertTrue(launcher.startswith('#!/bin/sh\nexec '))
            self.assertIn('"$@"',launcher)
            self.assertNotIn('\r',launcher)
    def test_one_browser_folder_refused(self):
        # macOS can refuse writes to another app's data folder (Errno 1). The
        # other browser must still be connected, and the refusal reported.
        with tempfile.TemporaryDirectory(dir=installer.ROOT) as tmp:
            root=Path(tmp)/'helper';root.mkdir()
            home=Path(tmp)/'Home';home.mkdir()
            real_mkdir=Path.mkdir
            def guarded(self,*a,**k):
                if 'Microsoft Edge' in str(self):raise PermissionError(1,'Operation not permitted',str(self))
                return real_mkdir(self,*a,**k)
            with patch.object(installer,'ROOT',root),patch.object(installer.sys,'platform','darwin'),patch.object(Path,'home',return_value=home),patch.object(Path,'mkdir',guarded):
                result=installer.install('a'*32)
            self.assertTrue((home/'Library/Application Support/Google/Chrome/NativeMessagingHosts'/f'{installer.HOST}.json').exists())
            self.assertEqual(result['connected'],['Chrome'])
            self.assertEqual([name for name,_ in result['failed']],['Edge'])
    def test_every_browser_refused(self):
        with tempfile.TemporaryDirectory(dir=installer.ROOT) as tmp:
            root=Path(tmp)/'helper';root.mkdir()
            home=Path(tmp)/'Home';home.mkdir()
            def refuse(self,*a,**k):raise PermissionError(1,'Operation not permitted',str(self))
            with patch.object(installer,'ROOT',root),patch.object(installer.sys,'platform','darwin'),patch.object(Path,'home',return_value=home),patch.object(Path,'mkdir',refuse):
                with self.assertRaises(ValueError):installer.install('a'*32)
    def test_protected_folder_warned(self):
        # Seen on a real Mac (2026-12-21): with the helper in ~/Downloads the
        # connector said "connected" but Chrome's launch of the verifier exited
        # at once. macOS guards Downloads, Documents and Desktop from it.
        with tempfile.TemporaryDirectory(dir=installer.ROOT) as tmp:
            home=Path(tmp)/'Home'
            for place,warned in (('Downloads',True),('Documents',True),('Desktop',True),('literature-helper',False)):
                root=home/place/'zotero-literature-helper-v1.5';root.mkdir(parents=True)
                with patch.object(installer,'ROOT',root),patch.object(installer.sys,'platform','darwin'),patch.object(Path,'home',return_value=home):
                    result=installer.install('a'*32)
                self.assertEqual(bool(result.get('warning')),warned,place)
                if warned:self.assertIn(place,result['warning'])
    def test_invalid_extension_rejected(self):
        with self.assertRaises(ValueError):installer.install('invalid;command')

if __name__=='__main__':unittest.main()
