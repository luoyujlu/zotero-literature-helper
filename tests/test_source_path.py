# Tests import the program modules from the repository root.
import sys as _sys; from pathlib import Path as _Path
_ROOT = _Path(__file__).resolve().parent.parent; _sys.path[:0] = [str(_ROOT), str(_ROOT / 'packages')]
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import verify_downloads as v

class SourceTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(dir=v.ROOT)
        self.root=Path(self.tmp.name)
        self.root_patch=patch.object(v,'ROOT',self.root);self.root_patch.start()
        self.report=self.root/'browser_downloads.json';self.report.write_text('{}')
    def tearDown(self):self.root_patch.stop();self.tmp.cleanup()
    def test_explicit_argument(self):
        self.assertEqual(v.resolve_source(str(self.report)),self.report)
    def test_remembered_path_without_prompt(self):
        v.remember_source(self.report)
        with patch.object(v,'choose_source',side_effect=AssertionError('Should not ask')):
            self.assertEqual(v.resolve_source(),self.report)
    def test_default_detected_without_prompt(self):
        with patch.object(v,'default_sources',return_value=[self.report]),patch.object(v,'choose_source',side_effect=AssertionError('Should not ask')):
            self.assertEqual(v.resolve_source(),self.report)
    def test_missing_config_does_not_use_unrelated_old_default(self):
        v.remember_source(self.root/'moved.json')
        with patch.object(v,'default_sources',return_value=[self.report]),patch.object(v,'choose_source',return_value=self.report) as choose:
            self.assertEqual(v.resolve_source(),self.report);choose.assert_called_once()
    def test_ambiguous_defaults_require_selection(self):
        other=self.root/'other.json';other.write_text('{}')
        with patch.object(v,'default_sources',return_value=[self.report,other]),patch.object(v,'choose_source',return_value=other) as choose:
            self.assertEqual(v.resolve_source(),other);choose.assert_called_once()
    def test_renamed_folder_prefers_current_and_keeps_legacy_fallback(self):
        old=self.root/'Downloads'/'DMBR_PDF'/'browser_downloads.json'
        new=self.root/'Downloads'/'论文下载'/'browser_downloads.json'
        old.parent.mkdir(parents=True);old.write_text('{}')
        with patch.object(v.sys,'platform','darwin'),patch.object(Path,'home',return_value=self.root):
            self.assertEqual(v.resolve_source(),old)
            new.parent.mkdir(parents=True);new.write_text('{}')
            self.assertEqual(v.resolve_source(),new)
    def test_old_record_paths_are_not_renamed(self):
        old=self.root/'DMBR_PDF'/'browser_downloads.json'
        old.parent.mkdir();old.write_text('{}')
        v.remember_source(old)
        self.assertEqual(v.resolve_source(),old)

if __name__=='__main__':unittest.main()
