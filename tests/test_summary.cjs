// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const paper=(i,extra={})=>({libraryID:1,itemID:i,itemKey:`S${String(i).padStart(7,'0')}`,title:`Paper ${i}`,doi:`10.1016/p${i}`,url:'',...extra});
const queue=[paper(1),paper(2),paper(3),paper(4),paper(5),paper(6,{doi:'',manualOnly:true,manualReason:'缺少 DOI'}),paper(7,{title:'Has "quotes", and comma'})];
const results={
 '1_S0000001':{...queue[0],status:'downloaded'},
 '1_S0000002':{...queue[1],status:'skipped',skipReason:'no_access',detail:'页面提示无权限'},
 '1_S0000003':{...queue[2],status:'skipped',skipReason:'institution_login',detail:'需要机构登录'},
 '1_S0000004':{...queue[3],status:'skipped',skipReason:'site_blocked',detail:'ScienceDirect 暂时封锁当前网络访问'},
 '1_S0000005':{...queue[4],status:'skipped',skipReason:'wait_timeout',detail:'等你处理超时'}
};
(async()=>{
 const nodes=new Map(),element=()=>({textContent:'',value:'',disabled:false,append(){},replaceChildren(){}});
 const get=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
 let blob,download;
 class TestURL extends URL{static createObjectURL(b){blob=b;return 'blob:test';}static revokeObjectURL(){}}
 const chrome={storage:{local:{get:async()=>({queue,results}),set:async()=>{}}},downloads:{download:async d=>{download=d;return 1;}}};
 const ctx=vm.createContext({chrome,document:{getElementById:get,createElement:element},navigator:{locks:{request:async(n,o,f)=>f({})}},URL:TestURL,Blob,setTimeout:()=>1,console});
 vm.runInContext(['platforms.js','core.js','panel.js'].map(f=>fs.readFileSync('extension/'+f,'utf8')).join('\n'),ctx);
 await new Promise(r=>setImmediate(r));
 assert.equal(get('summary').textContent,'共 7 篇：已下载 1 · 无权限 2 · 被网站拦截 1 · 需手动处理 2 · 未开始 1');
 await get('export-failed').onclick();
 assert.match(download.filename,/^论文下载\/未下载清单_\d{8}_\d{4}\.csv$/);
 // blob.text() drops a UTF-8 BOM when decoding, so check the saved bytes.
 assert.deepEqual([...new Uint8Array(await blob.arrayBuffer()).slice(0,3)],[0xef,0xbb,0xbf],'BOM so Excel reads Chinese');
 const lines=(await blob.text()).split('\r\n');
 assert.equal(lines.length,1+6,'Header plus every paper not downloaded');
 assert.equal(lines[0],'"标题","DOI","状态","原因","链接"');
 assert(lines.some(l=>l.startsWith('"Paper 4","10.1016/p4","被网站拦截","ScienceDirect 暂时封锁当前网络访问","https://doi.org/10.1016/p4"')));
 assert(lines.some(l=>l.startsWith('"Paper 6","","需手动处理","缺少 DOI"')));
 assert(lines.includes('"Has ""quotes"", and comma","10.1016/p7","未开始","","https://doi.org/10.1016/p7"'));
 assert.match(get('failedstatus').textContent,/已导出 6 篇/);
 console.log('Summary checks passed: status buckets counted, CSV of undownloaded papers with BOM, quoting and links.');
})().catch(e=>{console.error(e);process.exitCode=1;});
