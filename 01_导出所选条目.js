// Zotero 工具 → 开发者 → 运行 JavaScript，勾选异步。
const folder = String.raw`D:\文献下载助手`;
const sep = folder.startsWith('/') ? '/' : '\\';
const records = [];
for (const item of Zotero.getActiveZoteroPane().getSelectedItems()) {
    if (!item.isRegularItem() || item.deleted) continue;
    let localPDF = false;
    for (const id of item.getAttachments()) {
        const a = await Zotero.Items.getAsync(id);
        if (a && !a.deleted && a.attachmentContentType === 'application/pdf' && await a.fileExists()) localPDF = true;
    }
    if (localPDF) continue;
    records.push({libraryID: item.libraryID, itemID: item.id, itemKey: item.key,
        title: item.getField('title'), doi: item.getField('DOI'), url: item.getField('url'),
        authors:item.getCreators().map(c=>c.lastName||c.name||'').filter(Boolean),
        year:(item.getField('date')||'').match(/\b(?:18|19|20)\d{2}\b/)?.[0]||'',
        itemType:Zotero.ItemTypes.getName(item.itemTypeID)});
}
if (!records.length) return '没有可导出的条目：请选择尚无本地 PDF 的论文主条目。';
const now = new Date();
const pad = (n, width=2) => String(n).padStart(width, '0');
const stamp = `${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}_${pad(now.getMilliseconds(),3)}`;
const filename = `论文清单_${stamp}.json`;
await Zotero.File.putContentsAsync(folder + sep + filename, JSON.stringify({version: 1, created:now.toISOString(), records}, null, 2));
return `已导出 ${records.length} 篇，文件名：${filename}。助手将处理全部未下载条目；首次测试时请只选择少量论文导出。`;

