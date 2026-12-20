"""User-operated system folder dialog; does not execute selected files."""
import base64
from pathlib import Path
import subprocess
import sys

def choose_folder():
    if sys.platform == 'win32':
        script = """[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$literatureDialog=New-Object System.Windows.Forms.FolderBrowserDialog
$literatureDialog.Description='Select the literature assistant folder'
$literatureDialog.ShowNewFolderButton=$false
try { if($literatureDialog.ShowDialog() -eq 'OK'){[Console]::Write($literatureDialog.SelectedPath)} }
finally {$literatureDialog.Dispose()}
"""
        args=['powershell.exe','-NoProfile','-STA','-EncodedCommand',base64.b64encode(script.encode('utf-16le')).decode()]
        options={'creationflags':subprocess.CREATE_NO_WINDOW}
    elif sys.platform == 'darwin':
        args=['osascript','-e','try\nreturn POSIX path of (choose folder with prompt "选择文献下载助手文件夹")\non error number -128\nreturn ""\nend try']
        options={}
    else:
        raise ValueError('文件夹选择支持 Windows 和 Mac。')
    result=subprocess.run(args,capture_output=True,encoding='utf-8',timeout=180,**options)
    if result.returncode:raise ValueError('无法打开文件夹选择窗口，请使用手动填写路径。')
    value=result.stdout.strip().lstrip('\ufeff')
    if not value:return None
    folder=Path(value).resolve()
    if not (folder/'install_native.py').is_file() or not (folder/'extension'/'manifest.json').is_file():
        raise ValueError('请选择包含连接程序和 extension 的“文献下载助手”文件夹。')
    return str(folder)
