"""Build the release zip: user files only; .command/.sh marked as Unix executables so macOS keeps +x."""
import sys, zipfile
from pathlib import Path

src = Path(sys.argv[1]); dest = Path(sys.argv[2])
top = ['01_导出所选条目.js', '03_附回Zotero.js', '00_Connect_Verifier.cmd', '00_Connect_Verifier.command',
       '02_Verify_Downloads.cmd', '02_Verify_Downloads.command', 'find_python.cmd', 'find_python.sh',
       'python_missing.txt', 'python_rejected.txt', 'verify_downloads.py', 'native_verify.py',
       'install_native.py', 'folder_picker.py', '使用说明.txt', 'Mac使用说明.txt', '更新记录.txt']
files = [src / f for f in top]
files += sorted(p for p in (src / 'extension').iterdir() if p.is_file() and p.name != 'connection_setup.js')
files += sorted(p for p in (src / 'packages').rglob('*') if p.is_file() and '__pycache__' not in p.parts)
if dest.exists():
    dest.unlink()
with zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED) as z:
    for p in files:
        name = p.relative_to(src).as_posix()
        info = zipfile.ZipInfo.from_file(p, name)
        info.compress_type = zipfile.ZIP_DEFLATED
        if p.suffix in ('.command', '.sh'):
            info.create_system = 3                     # made on Unix, so the mode below is honoured
            info.external_attr = 0o100755 << 16        # regular file, rwxr-xr-x
        z.writestr(info, p.read_bytes())
with zipfile.ZipFile(dest) as z:
    print('entries:', len(z.infolist()))
    for i in z.infolist():
        if i.create_system == 3:
            print(i.filename, oct(i.external_attr >> 16))
    print('test:', z.testzip() or 'ok')
