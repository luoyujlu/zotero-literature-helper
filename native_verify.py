"""On-demand local PDF verification. No web server or arbitrary command execution."""
import contextlib
import json
import os
from pathlib import Path
import struct
import sys

ROOT = Path(__file__).resolve().parent
HOST = 'org.literature_helper.verify'
MAX_MESSAGE = 65536

def read_message(stream):
    header = stream.read(4)
    if len(header) != 4:
        raise ValueError('Incomplete message header')
    length = struct.unpack('<I', header)[0]
    if not 0 < length <= MAX_MESSAGE:
        raise ValueError('Message size is invalid')
    data = stream.read(length)
    if len(data) != length:
        raise ValueError('Incomplete message')
    return json.loads(data.decode('utf-8'))

def write_message(stream, message):
    data = json.dumps(message, ensure_ascii=False).encode('utf-8')
    stream.write(struct.pack('<I', len(data)) + data)
    stream.flush()

def handle(message):
    if not isinstance(message, dict) or message.get('action') not in ('ping', 'verify', 'choose_folder', 'read_list'):
        raise ValueError('不支持的请求；本程序只提供 PDF 核验。')
    import verify_downloads as verifier
    if message['action'] == 'ping':
        token=None
        try:token=json.loads((ROOT/'connection_request.json').read_text(encoding='utf-8-sig')).get('selectionToken')
        except (OSError,ValueError):pass
        return {'ok': True, 'folder': str(ROOT), 'version': '1.3','selectionToken':token}
    if message['action'] == 'choose_folder':
        from folder_picker import choose_folder
        return {'ok':True, 'folder':choose_folder()}
    if message['action'] == 'read_list':
        if message.get('workFolder') and Path(message['workFolder']).resolve()!=ROOT.resolve():raise ValueError('所选文件夹与本机连接不一致，请重新连接。')
        import re
        files=[p for p in ROOT.glob('论文清单*.json') if re.fullmatch(r'论文清单(?:_\d{8}_\d{6}_\d{3})?\.json',p.name) and p.is_file() and p.resolve().parent == ROOT.resolve()]
        if not files:raise ValueError('助手文件夹中没有论文清单，请先在 Zotero 导出。')
        latest=max(files,key=lambda p:(p.stat().st_mtime_ns,p.name))
        if latest.stat().st_size>700000:raise ValueError('清单较大，请使用页面的选择文件按钮加载。')
        data=json.loads(latest.read_text(encoding='utf-8-sig'))
        return {'ok':True,'filename':latest.name,'data':data,'folder':str(ROOT)}
    # Output always remains in the registered package, never a caller-chosen directory.
    if Path(message.get('workFolder', '')).resolve() != ROOT:
        raise ValueError('页面中的文献下载助手文件夹与本机连接不一致，请在此目录重新连接。')
    source = Path(message.get('reportPath', ''))
    if not source.is_absolute() or source.name.lower() != 'browser_downloads.json' or not source.is_file():
        raise ValueError('未找到下载记录，请先执行第③步导出。')
    if source.with_name(source.name + '.crdownload').exists():
        raise ValueError('记录尚未保存完成，请稍后再核验。')
    # OS-held lock is released even if the browser or host exits unexpectedly.
    with (ROOT / '.verification.lock').open('a+b') as lock:
        if sys.platform == 'win32':
            import msvcrt
            lock.seek(0); lock.write(b'0'); lock.flush(); lock.seek(0)
            try: msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            except OSError: raise ValueError('已有核验任务正在运行，请等待完成。')
        else:
            import fcntl
            try: fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            except OSError: raise ValueError('已有核验任务正在运行，请等待完成。')
        report = verifier.prepare(source)
        verifier.remember_source(source)
    good = sum(r['status'] == 'verified' for r in report['records'].values())
    return {'ok': True, 'verified': good, 'needsReview': len(report['records']) - good,
            'report': str(ROOT / 'download_report.json'), 'folder': str(ROOT)}

def main():
    if sys.platform == 'win32':
        import msvcrt
        msvcrt.setmode(sys.stdin.fileno(), os.O_BINARY)
        msvcrt.setmode(sys.stdout.fileno(), os.O_BINARY)
    output = sys.stdout.buffer
    try:
        manifest = json.loads((ROOT / 'native_host.json').read_text(encoding='utf-8'))
        if len(sys.argv) < 2 or sys.argv[1] not in manifest['allowed_origins']:
            raise ValueError('未授权的扩展来源。请重新运行本机连接设置。')
        message = read_message(sys.stdin.buffer)
        with contextlib.redirect_stdout(sys.stderr):
            reply = handle(message)
    except Exception as error:
        reply = {'ok': False, 'error': str(error)}
    write_message(output, reply)

if __name__ == '__main__':
    main()
