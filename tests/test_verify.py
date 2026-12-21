# Tests import the program modules from the repository root.
import sys as _sys; from pathlib import Path as _Path
_ROOT = _Path(__file__).resolve().parent.parent; _sys.path[:0] = [str(_ROOT), str(_ROOT / 'packages')]
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from reportlab.pdfgen import canvas
import verify_downloads as v

class VerifyTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(dir=v.ROOT)
        self.root=Path(self.tmp.name)
        self.pdf=self.root/'source.pdf'
        self.row={'libraryID':1,'itemID':12,'itemKey':'ABCDEFGH','title':'Dynamic membrane reactor wastewater filtration study','doi':'10.1234/test','status':'downloaded','filename':str(self.pdf)}
        self.report=self.root/'source.json'
    def tearDown(self):self.tmp.cleanup()
    def run_report(self,doi='10.1234/test'):
        c=canvas.Canvas(str(self.pdf));c.drawString(50,760,self.row['title']);c.drawString(50,730,doi);c.save()
        self.report.write_text(json.dumps({'records':[self.row]}))
        with patch.object(v,'ROOT',self.root):return v.prepare(self.report)
    def test_good_and_source_preserved(self):
        r=self.run_report();self.assertEqual(r['records']['1_ABCDEFGH']['status'],'verified');self.assertTrue(self.pdf.exists())
    def test_wrong_doi_does_not_block_mapping(self):
        r=self.run_report('10.1234/another');self.assertEqual(r['records']['1_ABCDEFGH']['status'],'verified');self.assertTrue((self.root/'downloads/1_ABCDEFGH.pdf').exists())
    def test_html_rejected(self):
        self.pdf.write_text('<html>Verification</html>');self.assertFalse(v.validate_pdf(self.pdf,self.row)[0])
    def test_conflict_preserved(self):
        dest=self.root/'downloads';dest.mkdir();(dest/'1_ABCDEFGH.pdf').write_bytes(b'keep-existing')
        r=self.run_report();self.assertEqual(r['records']['1_ABCDEFGH']['status'],'needs_review');self.assertEqual((dest/'1_ABCDEFGH.pdf').read_bytes(),b'keep-existing')
    def test_duplicate_rejected(self):
        self.run_report();self.report.write_text(json.dumps({'records':[self.row,self.row]}))
        with patch.object(v,'ROOT',self.root),self.assertRaises(ValueError):v.prepare(self.report)

if __name__=='__main__':unittest.main()
