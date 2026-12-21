# Tests import the program modules from the repository root.
import sys as _sys; from pathlib import Path as _Path
_ROOT = _Path(__file__).resolve().parent.parent; _sys.path[:0] = [str(_ROOT), str(_ROOT / 'packages')]
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import native_verify as native
import folder_picker

class NativeFiles(unittest.TestCase):
    def test_latest_list_and_legacy(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as tmp, patch.object(native,'ROOT',Path(tmp)):
            root=Path(tmp)
            with self.assertRaises(ValueError):native.handle({'action':'read_list'})
            old=root/'论文清单.json';old.write_text('{"records":[]}',encoding='utf-8')
            self.assertEqual(native.handle({'action':'read_list'})['filename'],old.name)
            new=root/'论文清单_20261123_163025_123.json';new.write_text('{"records":[{"title":"中文"}]}',encoding='utf-8')
            os.utime(old,(1,1));os.utime(new,(2,2))
            (root/'论文清单_other.json').write_text('{}')
            result=native.handle({'action':'read_list','path':'ignored'})
            self.assertEqual(result['filename'],new.name)
            self.assertEqual(result['data']['records'][0]['title'],'中文')
            new.write_bytes(b' '*700001)
            with self.assertRaises(ValueError):native.handle({'action':'read_list'})

    def test_folder_dialog_cancel_and_validation(self):
        with patch.object(folder_picker.sys,'platform','darwin'), patch.object(folder_picker.subprocess,'run') as run:
            run.return_value.returncode=0;run.return_value.stdout=''
            self.assertIsNone(folder_picker.choose_folder())
            with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as tmp:
                run.return_value.stdout=tmp+'\n'
                with self.assertRaises(ValueError):folder_picker.choose_folder()
                root=Path(tmp);(root/'install_native.py').touch();(root/'extension').mkdir();(root/'extension/manifest.json').touch()
                self.assertEqual(folder_picker.choose_folder(),str(root.resolve()))
                self.assertEqual(run.call_args.args[0][0],'osascript')
            run.return_value.returncode=1
            with self.assertRaises(ValueError):folder_picker.choose_folder()

    def test_native_dialog_cancellation(self):
        with patch.object(folder_picker,'choose_folder',return_value=None):
            self.assertEqual(native.handle({'action':'choose_folder'}),{'ok':True,'folder':None})

class ConnectionRequest(unittest.TestCase):
    def test_read_saved_id_without_input(self):
        import install_native as installer
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as tmp, patch.object(installer,'ROOT',Path(tmp)):
            p=Path(tmp)/'connection_request.json'
            self.assertIsNone(installer.read_connection_request())
            p.write_text(json.dumps({'kind':'literature-helper-connection','extensionID':'a'*32}))
            self.assertEqual(installer.read_connection_request(),'a'*32)
            p.write_text(json.dumps({'kind':'literature-helper-connection','extensionID':'wrong'}))
            with self.assertRaises(ValueError):installer.read_connection_request()

if __name__=='__main__':unittest.main()
