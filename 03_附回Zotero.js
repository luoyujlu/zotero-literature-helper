// Zotero 工具 → 开发者 → 运行 JavaScript，勾选异步。
// 按下载记录附回有效 PDF；不比较标题、DOI 或作者，不创建论文主条目。
const folder = String.raw`D:\文献下载助手`;
const sep = folder.startsWith('/') ? '/' : '\\';
const report = JSON.parse(await Zotero.File.getContentsAsync(folder + sep + 'download_report.json'));
const results = [];
for (const row of Object.values(report.records)) {
    if (row.status !== 'verified') continue;
    const item = Zotero.Items.getByLibraryAndKey(row.libraryID, row.itemKey);
    if (!item || item.deleted || !item.isRegularItem() || item.id !== row.itemID) {
        results.push('未导入：原条目不存在或编号不匹配 — ' + row.title); continue;
    }
    const lib = Zotero.Libraries.get(item.libraryID);
    if (!lib?.editable || lib.filesEditable === false) { results.push('文献库不可写 — ' + row.title); continue; }
    let exists = false;
    for (const id of item.getAttachments()) {
        const a = await Zotero.Items.getAsync(id);
        if (a && !a.deleted && a.attachmentContentType === 'application/pdf' && await a.fileExists()) exists = true;
    }
    if (exists) { results.push('跳过已有 PDF — ' + row.title); continue; }
    const expected = `downloads\\${row.libraryID}_${row.itemKey}.pdf`;
    if (String(row.file).replaceAll('/', '\\') !== expected || !/^[A-Z0-9]{8}$/.test(row.itemKey)) {
        results.push('文件路径不匹配 — ' + row.title); continue;
    }
    try {
        const path = folder + sep + expected.replaceAll('\\', sep);
        if ((await Zotero.File.getContentsAsync(path, null, 5)) !== '%PDF-') throw new Error('非 PDF');
        await Zotero.Attachments.importFromFile({file: path, parentItemID: item.id, contentType: 'application/pdf'});
        results.push('已附回 — ' + row.title);
    } catch (_) { results.push('导入失败 — ' + row.title); }
}
const text = results.join('\n') || '没有核对通过且可导入的文件。请查看 download_report.json。';
await Zotero.File.putContentsAsync(folder + sep + 'import_result.txt', text);
return text;

