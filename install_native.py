"""Register the local verifier for the current Windows user (Chrome and Edge)."""
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent
HOST = 'org.literature_helper.verify'

def install(extension_id):
    if not re.fullmatch('[a-p]{32}', extension_id):
        raise ValueError('扩展编号应为 32 个小写字母；请使用页面的复制按钮。')
    if sys.version_info < (3, 10):
        raise ValueError('需要 Python 3.10 或更高版本。')
    sys.path.insert(0, str(ROOT / 'packages'))
    from pypdf import PdfReader
    origin = f'chrome-extension://{extension_id}/'
    path = ROOT / 'native_host.json'
    origins = []
    if path.exists():
        old = json.loads(path.read_text(encoding='utf-8'))
        origins = [x for x in old.get('allowed_origins', []) if re.fullmatch(r'chrome-extension://[a-p]{32}/', x)]
    if origin not in origins: origins.append(origin)
    python = Path(sys.executable).resolve()
    if sys.platform == 'win32':
        import winreg
        if any(c in str(python) + str(ROOT) for c in '%!"\r\n'):
            raise ValueError('请把文献下载助手文件夹放在不含 %、! 或引号的路径中。')
        launcher = ROOT / 'native_host.cmd'
        launcher.write_text('@echo off\nchcp 65001 >nul\nset PYTHONUTF8=1\n"' + str(python) + '" "' + str(ROOT / 'native_verify.py') + '" %1\n', encoding='utf-8')
    elif sys.platform == 'darwin':
        import shlex
        launcher = ROOT / 'native_host.sh'
        launcher.write_text('#!/bin/sh\nexec '+shlex.quote(str(python))+' '+shlex.quote(str(ROOT/'native_verify.py'))+' "$@"\n', encoding='utf-8')
        launcher.chmod(0o700)
    else:
        raise ValueError('本安装程序支持 Windows 和 macOS。')
    manifest = {'name': HOST, 'description': 'Local literature PDF verification',
                'path': str(launcher), 'type': 'stdio', 'allowed_origins': origins}
    data=json.dumps(manifest, ensure_ascii=False, indent=2)
    path.write_text(data, encoding='utf-8')
    # Register each browser on its own: macOS can refuse writes to one app's
    # data folder (Errno 1) while the other browser is still fine to connect.
    connected, failed = [], []
    for name, win_key, mac_folder in (('Chrome', r'Software\Google\Chrome', 'Google/Chrome'),
                                      ('Edge', r'Software\Microsoft\Edge', 'Microsoft Edge')):
        try:
            if sys.platform == 'win32':
                with winreg.CreateKeyEx(winreg.HKEY_CURRENT_USER, win_key + '\\NativeMessagingHosts\\' + HOST, 0, winreg.KEY_WRITE) as key:
                    winreg.SetValueEx(key, '', 0, winreg.REG_SZ, str(path))
            else:
                dest = Path.home()/'Library/Application Support'/mac_folder/'NativeMessagingHosts'
                dest.mkdir(parents=True, exist_ok=True)
                (dest/(HOST+'.json')).write_text(data, encoding='utf-8')
            connected.append(name)
        except OSError as error:
            failed.append((name, str(error)))
    if not connected:
        raise ValueError('Chrome 和 Edge 都无法写入连接配置：' + '；'.join(f'{n}：{e}' for n, e in failed))
    result = {'folder': str(ROOT), 'connected': connected, 'failed': failed}
    # Seen on a real Mac (2026-12-21): with the verifier inside ~/Downloads the
    # browser starts it but it exits at once ("Native host has exited"); the same
    # files in a home-folder subfolder work, and still read PDFs in ~/Downloads.
    # Documents and Desktop are guarded by macOS the same way, so warn for them too.
    if sys.platform == 'darwin':
        for name, label in (('Downloads', '下载'), ('Documents', '文稿'), ('Desktop', '桌面')):
            guarded = Path.home() / name
            if ROOT == guarded or guarded in ROOT.parents:
                result['warning'] = (f'助手文件夹在“{label}”（{name}）里。放在这里时，浏览器启动的核验程序会立即退出，'
                                     '检查连接显示“Native host has exited”。请把整个文件夹放到个人文件夹下'
                                     '（例如 /Users/你的用户名/literature-helper），再运行一次本程序。下载的 PDF 留在“下载”里没有关系。')
    return result

def read_connection_request():
    path=ROOT/'connection_request.json'
    if not path.exists():return None
    data=json.loads(path.read_text(encoding='utf-8-sig'))
    if data.get('kind')!='literature-helper-connection' or not re.fullmatch('[a-p]{32}',str(data.get('extensionID',''))):
        raise ValueError('连接信息无效，请在助手中重新点击浏览文件夹。')
    return data['extensionID']

if __name__ == '__main__':
    try:
        value = sys.argv[1] if len(sys.argv) > 1 else read_connection_request() or input('请在助手页面“首次设置与本机连接”里点“复制扩展编号”，粘贴到这里后按回车：\n').strip()
        result = install(value)
        print('已连接 ' + ' 和 '.join(result['connected']) + '。本机核验目录：' + result['folder'])
        if result.get('warning'):
            print('注意：' + result['warning'])
        for name, reason in result['failed']:
            print(f'{name} 未连接（{reason}）。只用 {name} 以外的浏览器可以忽略；需要 {name} 时，Mac 上请在“系统设置 → 隐私与安全性”里允许终端访问后再运行一次。')
        print('请返回助手点击“检查连接”，以后下载结束会自动核验，也可点击“核验已下载文件”。')
    except Exception as error:
        print('连接未完成：' + str(error))
        sys.exit(1)
