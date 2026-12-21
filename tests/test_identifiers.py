# Tests import the program modules from the repository root.
import sys as _sys; from pathlib import Path as _Path
_ROOT = _Path(__file__).resolve().parent.parent; _sys.path[:0] = [str(_ROOT), str(_ROOT / 'packages')]
"""Regression checks: acceptance no longer depends on bibliographic text."""
import base64
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
import verify_downloads as v
from pypdf import PdfWriter
from pypdf._page import PageObject

class MappingTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(dir=v.ROOT)
        self.pdf = Path(self.tmp.name) / 'article.pdf'
    def tearDown(self):
        self.tmp.cleanup()
    def test_image_only_pdf_without_text_extraction(self):
        image = ImageReader(io.BytesIO(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1ioAAAAASUVORK5CYII=')))
        c = canvas.Canvas(str(self.pdf)); c.drawImage(image, 30, 30, 200, 200); c.save()
        with patch.object(PageObject, 'extract_text', side_effect=AssertionError('Must not extract text')):
            self.assertEqual(v.validate_pdf(self.pdf), (True, 'download_mapping'))
    def test_no_metadata_needed(self):
        c = canvas.Canvas(str(self.pdf)); c.drawString(50, 700, 'Unrelated text'); c.save()
        self.assertTrue(v.validate_pdf(self.pdf, {})[0])
        self.assertTrue(v.validate_pdf(self.pdf, {'title':'Different title','doi':'10.1234/different'})[0])
    def test_corrupt_pdf_rejected(self):
        self.pdf.write_bytes(b'%PDF-1.7 broken')
        self.assertFalse(v.validate_pdf(self.pdf)[0])
    def test_unfinished_download_rejected(self):
        writer = PdfWriter(); writer.add_blank_page(100, 100); writer.write(self.pdf)
        self.pdf.with_name(self.pdf.name + '.crdownload').touch()
        self.assertFalse(v.validate_pdf(self.pdf)[0])
    def test_zero_pages_rejected(self):
        PdfWriter().write(self.pdf)
        self.assertFalse(v.validate_pdf(self.pdf)[0])
    def test_password_required_rejected(self):
        writer = PdfWriter(); writer.add_blank_page(100, 100); writer.encrypt('secret'); writer.write(self.pdf)
        self.assertFalse(v.validate_pdf(self.pdf)[0])

if __name__ == '__main__': unittest.main()
