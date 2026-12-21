// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const article={libraryID:1,itemID:12,itemKey:'ABCDEFGH',title:'Manually downloaded article',doi:'',url:'https://unsupported.example/article',manualOnly:true};
const other={libraryID:1,itemID:13,itemKey:'BBBBBBBB',title:'Previously downloaded article',status:'downloaded',downloadID:99,filename:'/Users/test/Downloads/other.pdf'};
async function run(mode){
 const nodes=new Map(),element=()=>({textContent:'',value:'',disabled:false,hidden:false,children:[],append(n){this.children.push(n);},replaceChildren(){this.children=[];},scrollIntoView(){}});
 const get=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
 const old={...article,status:mode==='needs_user'?'needs_user':'skipped',skipReason:'wait_timeout',attempts:[{outcome:'wait_timeout'}]};
 let state={queue:mode==='previous_batch'?[]:[article],results:{'1_BBBBBBBB':other,...(mode==='manual_only'?{}:{'1_ABCDEFGH':old})},excluded:[],intervalSeconds:0};
 const pdf={id:42,state:'complete',exists:true,mime:'application/pdf',filename:'/Users/test/Downloads/手动下载.pdf',fileSize:1234};
 let ctx,blob,release;
 class TestURL extends URL{static createObjectURL(b){blob=b;return 'blob:test';}static revokeObjectURL(){}}
 const chrome={
  storage:{local:{get:async()=>JSON.parse(JSON.stringify(state)),set:async s=>{if(mode==='save_failure')throw Error('storage unavailable');Object.assign(state,JSON.parse(JSON.stringify(s)));}}},
  tabs:{create:async()=>{throw Error('Manual repair must not download again');}},
  downloads:{search:async query=>{
   if(query.id===9000)return [{state:'complete',filename:'/Users/test/Downloads/论文下载/browser_downloads.json'}];
   if(query.id)return [{...pdf,exists:mode!=='removed'}];
   if(mode==='cancel_refresh')await new Promise(resolve=>{release=resolve;});
   return [pdf,{...pdf,id:43,filename:'/tmp/wrong.pdf',mime:'text/html'},other];
  },download:async()=>9000}
 };
 ctx=vm.createContext({chrome,document:{getElementById:get,createElement:element},navigator:{locks:{request:async(n,o,f)=>f(mode==='locked'?null:{})}},URL:TestURL,Blob,console,
  setTimeout:(fn,ms)=>{if(mode==='running'&&ms===200)vm.runInContext('running=false',ctx);queueMicrotask(fn);return 1;}});
 vm.runInContext(['core.js','panel.js','manual_repair.js'].map(f=>fs.readFileSync('extension/'+f,'utf8')).join('\n'),ctx);
 await new Promise(r=>setImmediate(r));
 if(mode==='manual_only'){
  await vm.runInContext('processOne(queue[0],0,1)',ctx);
  assert.equal(state.results['1_ABCDEFGH'].status,'needs_user');
 }
 if(mode==='running')vm.runInContext('running=true;activeItemKey="1_ABCDEFGH"',ctx);
 if(mode==='verifying')ctx.verifyingDownloads=true;
 const open=ctx.openManualRepair(mode==='running'?undefined:'1_ABCDEFGH');
 if(mode==='cancel_refresh'){
  await new Promise(r=>setImmediate(r));get('repair-cancel').onclick();release();await open;
  assert.equal(ctx.manualRepairOpen,false);assert.equal(get('repair-panel').hidden,true);return;
 }
 await open;
 if(mode==='verifying'){assert.equal(ctx.manualRepairOpen,false);assert.match(get('status').textContent,/等待完成/);return;}
 if(mode==='running')assert.equal(vm.runInContext('stopped',ctx),true);
 assert.equal(get('repair-paper').value,'1_ABCDEFGH');
 assert.equal(get('repair-file').value,'');
 assert.equal(get('repair-file').children.length,2,'Only unassigned completed PDF should be selectable');
 if(mode==='duplicate')state.results['1_BBBBBBBB']={...other,downloadID:42,filename:pdf.filename};
 if(mode==='changed')state.queue=[{...article,itemID:999}];
 if(mode==='unselected')get('repair-paper').value='';else get('repair-file').value='42';
 await get('repair-confirm').onclick();
 const failed=['duplicate','changed','removed','save_failure','locked','unselected'].includes(mode);
 assert.equal(state.results['1_ABCDEFGH'].status,failed?'skipped':'downloaded',mode);
 if(failed){assert.equal(ctx.manualRepairOpen,true);return;}
 assert.equal(ctx.manualRepairOpen,false);
 assert.equal(state.results['1_ABCDEFGH'].filename,pdf.filename);
 assert.equal(state.results['1_ABCDEFGH'].manualAssociation,true);
 assert.equal(state.results['1_ABCDEFGH'].skipReason,undefined);
 assert.equal(state.results['1_BBBBBBBB'].filename,other.filename);
 assert.match(get('verifystatus').textContent,/重新点击/);
 await ctx.exportDownloadRecords();
 assert.equal(JSON.parse(await blob.text()).records.length,1,'Manual repair must not export unrelated historical downloads');
 const exported=JSON.parse(await blob.text()).records.find(r=>r.itemKey==='ABCDEFGH');
 assert.equal(exported.status,'downloaded');assert.equal(exported.filename,pdf.filename);
 // A new assistant page gets the persisted association and will skip redownload.
 assert.equal((await chrome.storage.local.get()).results['1_ABCDEFGH'].downloadID,42);
}
(async()=>{for(const mode of ['skipped','needs_user','manual_only','previous_batch','removed','duplicate','changed','save_failure','unselected','locked','verifying','running','cancel_refresh'])await run(mode);console.log('13 manual-repair scenarios passed: skipped/unsupported/previous batch recovery, PDF selection, queue stop, stale/duplicate/changed-record protection, persistence and export.');})().catch(e=>{console.error(e);process.exitCode=1;});
