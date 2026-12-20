const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
async function run(fail=false, legacy=false){
 const elements=new Map();const el=()=>({textContent:'',disabled:false,append(){},replaceChildren(){}});
 const get=id=>{if(!elements.has(id))elements.set(id,el());return elements.get(id);};
 let options,blob,revoked=false,polls=0,saved;
 class TestURL extends URL{static createObjectURL(b){blob=b;return 'blob:test';}static revokeObjectURL(u){assert.equal(u,'blob:test');revoked=true;}}
 const records={old:{title:'Previous batch',status:'downloaded'},new:{title:'New batch',status:'downloaded'},failed:{title:'ACS failure',status:'skipped',detail:'no_pdf',lastPageState:{kind:'no_pdf'}}};
 const chrome={storage:{local:{get:async()=>({results:records,queue:[],...(legacy?{}:{currentBatch:{startedAt:"2026-11-23T01:00:00Z",keys:["new","failed"]}})}),set:async s=>{saved=s;}}},downloads:{download:async o=>{options=o;return 42;},search:async({id})=>{assert.equal(id,42);polls++;return [{state:fail?'interrupted':polls===1?'in_progress':'complete',filename:'D:/Downloads/论文下载/browser_downloads.json'}];}}};
 const ctx=vm.createContext({navigator:{userAgent:'Edg/142.0'},chrome,document:{getElementById:get,createElement:el},URL:TestURL,Blob,setTimeout:f=>setTimeout(f,0),console});
 vm.runInContext(fs.readFileSync('extension/core.js','utf8')+'\n'+fs.readFileSync('extension/panel.js','utf8'),ctx);
 await new Promise(r=>setImmediate(r));await get('export').onclick();
 assert.equal(options.filename,'论文下载/browser_downloads.json');assert.equal(options.saveAs,false);assert.equal(options.conflictAction,'overwrite');
 assert.equal(JSON.parse(await blob.text()).records.length,legacy?0:1);
 if(!legacy)assert.equal(JSON.parse(await blob.text()).records[0].title,'New batch');
 const diagnostics=JSON.parse(await blob.text()).diagnostics;
 assert.equal(diagnostics.length,legacy?0:2);
 if(!legacy){assert.equal(diagnostics[1].lastPageState.kind,'no_pdf');assert(!diagnostics.some(r=>r.title==='Previous batch'));}
 assert.equal(revoked,true);assert.equal(get('export').disabled,false);
 assert(get('exportstatus').textContent.includes(fail?'失败':'已保存'));
 assert.equal(polls,fail?1:2);
 assert.equal(saved?.lastExportPath, fail?undefined:'D:/Downloads/论文下载/browser_downloads.json');
 assert.equal(get('pdfsettings').textContent,'打开 Edge 的 PDF 下载设置');
}
(async()=>{await run();await run(true);await run(false,true);console.log('Fixed-path export checks passed: latest batch only, restored after reopening, legacy history excluded, no file chooser, overwrite latest, success only after completion, interrupted export reported.');})().catch(e=>{console.error(e);process.exitCode=1;});
