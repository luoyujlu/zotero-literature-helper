# Tests import the program modules from the repository root.
import sys as _sys; from pathlib import Path as _Path
_ROOT = _Path(__file__).resolve().parent.parent; _sys.path[:0] = [str(_ROOT), str(_ROOT / 'packages')]
import io
import json
from pathlib import Path
import struct
import tempfile
import unittest
from unittest.mock import patch
from reportlab.pdfgen import canvas
import native_verify as n
import verify_downloads as v

class NativeTests(unittest.TestCase):
    def test_frames_unicode(self):
        out=io.BytesIO();n.write_message(out,{'ok':True,'message':'核验'});out.seek(0)
        self.assertEqual(n.read_message(out)['message'],'核验')
    def test_invalid_frames(self):
        for data in (b'',struct.pack('<I',999999),struct.pack('<I',20)+b'{}'):
            with self.assertRaises(ValueError):n.read_message(io.BytesIO(data))
    def test_invalid_action(self):
        with self.assertRaises(ValueError):n.handle({'action':'exec','command':'anything'})
    def test_wrong_folder(self):
        with self.assertRaises(ValueError):n.handle({'action':'verify','workFolder':'elsewhere'})
    def test_end_to_end_and_failure(self):
        with tempfile.TemporaryDirectory(dir=n.ROOT) as tmp:
            root=Path(tmp);pdf=root/'sample.pdf'
            c=canvas.Canvas(str(pdf));c.drawString(50,750,'Dynamic membrane wastewater filtration study');c.drawString(50,720,'10.1234/test');c.save()
            row={'libraryID':1,'itemID':12,'itemKey':'ABCDEFGH','title':'Dynamic membrane wastewater filtration study','doi':'10.1234/test','status':'downloaded','filename':str(pdf)}
            source=root/'browser_downloads.json';source.write_text(json.dumps({'records':[row]}))
            with patch.object(n,'ROOT',root),patch.object(v,'ROOT',root):
                message={'action':'verify','workFolder':str(root),'reportPath':str(source)}
                result=n.handle(message);self.assertEqual(result['verified'],1)
                self.assertTrue((root/'downloads/1_ABCDEFGH.pdf').is_file())
                row['doi']='10.1234/wrong';source.write_text(json.dumps({'records':[row]}))
                result=n.handle(message);self.assertEqual(result['verified'],1);self.assertEqual(result['needsReview'],0)
                pdf.write_bytes(b'<html>Not PDF</html>')
                result=n.handle(message);self.assertEqual(result['verified'],0);self.assertEqual(result['needsReview'],1)
                source.with_name(source.name+'.crdownload').touch()
                with self.assertRaises(ValueError):n.handle(message)
                self.assertTrue(pdf.exists())

if __name__=='__main__':unittest.main()
