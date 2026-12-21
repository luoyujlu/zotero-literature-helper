// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
// Every saved record keeps a timestamped copy, so loading a new list cannot wipe out
// the records of an earlier list before it was verified and attached to Zotero.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
(async()=>{
 // 1. Browser: browser_downloads.json keeps its fixed name and also gets an archive copy.
 const elements=new Map(),el=()=>({textContent:'',disabled:false,append(){},replaceChildren(){}});
 const get=id=>{if(!elements.has(id))elements.set(id,el());return elements.get(id);};
 const calls=[],blobs=[];
 class TestURL extends URL{static createObjectURL(b){blobs.push(b);return 'blob:'+blobs.length;}static revokeObjectURL(){}}
 const results={'1_AAAAAAAA':{libraryID:1,itemKey:'AAAAAAAA',title:'P',status:'downloaded'}};
 const chrome={storage:{local:{get:async()=>({results,queue:[{libraryID:1,itemKey:'AAAAAAAA'}]}),set:async()=>{}}},
  downloads:{download:async o=>{calls.push(o);return calls.length;},search:async({id})=>[{state:'complete',filename:'D:/Downloads/'+calls[id-1].filename}]}};
 const ctx=vm.createContext({navigator:{userAgent:'Chrome/142.0'},chrome,document:{getElementById:get,createElement:el},URL:TestURL,Blob,setTimeout:f=>setTimeout(f,0),console});
 vm.runInContext(fs.readFileSync('extension/core.js','utf8')+'\n'+fs.readFileSync('extension/panel.js','utf8'),ctx);
 await new Promise(r=>setImmediate(r));
 const saved=await ctx.exportDownloadRecords();
 assert.equal(saved,'D:/Downloads/论文下载/browser_downloads.json','the verifier still gets the fixed-name file');
 assert.equal(calls[0].filename,'论文下载/browser_downloads.json');assert.equal(calls[0].conflictAction,'overwrite');
 const archive=calls.find(c=>c!==calls[0]);
 assert(archive,'an archive copy is saved');
 assert.match(archive.filename,/^论文下载\/下载记录\/browser_downloads_\d{8}_\d{6}\.json$/);
 assert.equal(archive.conflictAction,'uniquify');assert.equal(archive.saveAs,false);
 assert.equal(await blobs[blobs.length-1].text(),await blobs[0].text(),'the archive holds the same content');

 // 2. Zotero attach: import_result.txt keeps its fixed name and also gets a timestamped copy.
 const src=fs.readFileSync('03_附回Zotero.js','utf8'),written=[],dirs=[];
 const Zotero={Items:{getByLibraryAndKey:()=>null},Libraries:{get:()=>({})},
  File:{getContentsAsync:async()=>JSON.stringify({records:{}}),putContentsAsync:async(p,t)=>written.push([p,t]),createDirectoryIfMissingAsync:async p=>dirs.push(p)}};
 await vm.runInNewContext('(async()=>{'+src+'})()',{Zotero});
 assert(written.some(([p])=>p==='D:\\文献下载助手\\import_result.txt'));
 const copy=written.find(([p])=>/\\附回记录\\import_result_\d{8}_\d{6}\.txt$/.test(p));
 assert(copy,'a timestamped attach result is written');
 assert.deepEqual(dirs,['D:\\文献下载助手\\附回记录']);
 console.log('Record archive checks passed: download record and attach result each keep a timestamped copy next to the fixed-name file.');
})().catch(e=>{console.error(e);process.exitCode=1;});
