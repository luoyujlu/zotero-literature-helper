# Tests import the program modules from the repository root.
import sys as _sys; from pathlib import Path as _Path
_ROOT = _Path(__file__).resolve().parent.parent; _sys.path[:0] = [str(_ROOT), str(_ROOT / 'packages')]
"""Re-verifying must not lose the previous download_report.json; it is moved to 核验记录/ first."""
import json, os, sys, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import verify_downloads as v

class ReportArchive(unittest.TestCase):
    def test_old_report_is_kept(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d); src = root / 'browser_downloads.json'
            src.write_text(json.dumps({'records': []}), encoding='utf-8')
            old = root / 'download_report.json'; old.write_text('{"old": true}', encoding='utf-8')
            os.utime(old, (1766200000, 1766200000))
            with patch.object(v, 'ROOT', root):
                v.prepare(src); v.prepare(src)
            kept = sorted((root / '核验记录').glob('download_report_*.json'))
            self.assertEqual(len(kept), 2)
            self.assertIn('{"old": true}', [p.read_text(encoding='utf-8') for p in kept])
            self.assertRegex(kept[0].name, r'^download_report_\d{8}_\d{6}(_\d+)?\.json$')
            self.assertEqual(json.loads(old.read_text(encoding='utf-8'))['version'], 2)

    def test_archived_record_is_not_remembered(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d); settings = root / 'local_settings.json'
            archived = root / 'browser_downloads_20261220_153000.json'; archived.write_text('{}', encoding='utf-8')
            with patch.object(v, 'ROOT', root):
                v.remember_source(archived)
                self.assertFalse(settings.exists(), 'an archive copy must not replace the remembered location')
                fixed = root / 'browser_downloads.json'; fixed.write_text('{}', encoding='utf-8')
                v.remember_source(fixed)
                self.assertTrue(settings.exists())

if __name__ == '__main__':
    unittest.main()
