"""Validate PDFs from the extension report before making them eligible for Zotero import."""
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/'packages'))
sys.path.insert(0,str(ROOT.parent/'zotero_browser_pilot_20261120'/'packages'))
from pypdf import PdfReader

def settings_path():
    return ROOT/'local_settings.json'

def remember_source(path):
    # A timestamped archive copy is a one-off re-verify; keep remembering the live record.
    if re.fullmatch(r'browser_downloads_\d{8}_\d{6}(?: \(\d+\))?\.json',path.name,re.I):return
    settings_path().write_text(json.dumps({'report_path':str(path.resolve())},ensure_ascii=False,indent=2),encoding='utf-8')

def default_sources():
    # Windows' Downloads folder may have been moved to another drive.
    folders=[]
    if sys.platform=='win32':
        try:
            import os, winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER,r'Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders') as key:
                value,_=winreg.QueryValueEx(key,'{374DE290-123F-4565-9164-39C4925E467B}')
                folders.append(Path(os.path.expandvars(value)))
        except OSError:pass
    folders.append(Path.home()/'Downloads')
    folders=list(dict.fromkeys(folders))
    current=[p/'论文下载'/'browser_downloads.json' for p in folders]
    # Prefer the new folder; retain discovery of earlier downloads on upgrade.
    if any(p.is_file() for p in current):return current
    return current+[p/'DMBR_PDF'/'browser_downloads.json' for p in folders]

def choose_source():
    print('首次定位下载记录：请选择 Chrome 导出的 browser_downloads.json；之后会记住此位置。')
    try:
        import tkinter as tk
        from tkinter import filedialog
        window=tk.Tk();window.withdraw()
        try:
            value=filedialog.askopenfilename(parent=window,title='选择下载记录（只需配置一次）',filetypes=[('下载记录 JSON','*.json')])
        finally:window.destroy()
        if not value:raise ValueError('已取消选择，没有执行核验')
    except ImportError:
        value=input('请拖入 browser_downloads.json，再按回车：\n').strip().strip('"')
    return Path(value)

def resolve_source(explicit=None):
    if explicit:return Path(explicit)
    if settings_path().is_file():
        settings=json.loads(settings_path().read_text(encoding='utf-8-sig'))
        path=Path(settings['report_path'])
        if path.is_file():return path
        print(f'未找到已配置的下载记录：{path}。请选择新的位置。')
        return choose_source()
    candidates=[p for p in default_sources() if p.is_file()]
    return candidates[0] if len(candidates)==1 else choose_source()

def validate_pdf(path, row=None):
    """Check PDF structure only; do not extract or compare bibliographic text."""
    try:
        if path.with_name(path.name + '.crdownload').exists():
            return False, 'PDF 尚未下载完成'
        with path.open('rb') as f:
            if f.read(5) != b'%PDF-':
                return False, '文件不是 PDF，可能是验证网页'
        pdf = PdfReader(path)
        if pdf.is_encrypted and not pdf.decrypt(''):
            return False, 'PDF 需要密码，请人工处理'
        if not len(pdf.pages):
            return False, 'PDF 没有页面'
        for page in pdf.pages:
            # Read page structure/content streams, including image-only pages.
            # No OCR or text extraction is required for a scanned PDF.
            _ = page.mediabox
            contents = page.get_contents()
            if contents is not None:
                contents.get_data()
        return True, 'download_mapping'
    except Exception:
        return False, 'PDF 无法解析，可能损坏或下载不完整'

def archive_report(out):
    # Keep the previous report under the time it was written, so re-verifying never loses it.
    import time
    folder=ROOT/'核验记录';folder.mkdir(exist_ok=True)
    stamp=time.strftime('%Y%m%d_%H%M%S',time.localtime(out.stat().st_mtime))
    dest=folder/f'download_report_{stamp}.json';n=1
    while dest.exists():dest=folder/f'download_report_{stamp}_{n}.json';n+=1
    out.replace(dest)

def prepare(report_path):
    source=json.loads(report_path.read_text(encoding='utf-8-sig'))
    report={'version':2,'attachmentMode':'download_mapping','records':{}}
    folder=ROOT/'downloads';folder.mkdir(exist_ok=True)
    for row in source['records']:
        if row.get('status')!='downloaded':continue
        key=f"{row.get('libraryID')}_{row.get('itemKey')}"
        if not re.fullmatch(r'[1-9]\d*_[A-Z0-9]{8}',key) or type(row.get('itemID')) is not int or row['itemID'] <= 0:raise ValueError('条目 ID 无效')
        if key in report['records']:raise ValueError('下载记录含重复条目 ID')
        item={**row,'status':'needs_review'}
        report['records'][key]=item
        path=Path(row['filename'])
        if not path.is_absolute() or not path.is_file() or path.suffix.lower()!='.pdf':
            item['detail']='PDF 路径不存在或扩展名不正确';continue
        ok,reason=validate_pdf(path,row)
        item['detail']=reason
        if not ok:continue
        digest=hashlib.sha256(path.read_bytes()).hexdigest()
        dest=folder/(key+'.pdf')
        if dest.exists() and hashlib.sha256(dest.read_bytes()).hexdigest()!=digest:
            item['detail']='目标文件已存在但内容不同，请人工核对';continue
        if not dest.exists():shutil.copy2(path,dest)
        item.update(status='verified',file='downloads/'+key+'.pdf',sha256=digest,verificationMethod=reason)
    out=ROOT/'download_report.json'
    if out.is_file():archive_report(out)
    pending=out.with_suffix('.json.tmp')
    pending.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    pending.replace(out)
    return report

if __name__=='__main__':
    try:
        path=resolve_source(sys.argv[1] if len(sys.argv)>1 else None)
        if path.with_name(path.name+'.crdownload').exists():raise ValueError('记录仍在下载，请等扩展显示保存完成后再运行')
        print(f'读取下载记录：{path}')
        report=prepare(path)
        remember_source(path)
        good=sum(r['status']=='verified' for r in report['records'].values())
        print(f'核对通过 {good} 篇；待人工核对 {len(report["records"])-good} 篇。')
        print('现在可以在 Zotero 中运行 03_附回Zotero.js。原下载文件保留不动。')
    except Exception as e:
        print('未完成核对：'+str(e));sys.exit(1)
