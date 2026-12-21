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
    def test_invalid_extension_rejected(self):
        with self.assertRaises(ValueError):installer.install('invalid;command')

if __name__=='__main__':unittest.main()
