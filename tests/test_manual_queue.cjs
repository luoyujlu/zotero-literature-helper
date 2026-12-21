// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
async function run(mode){
 const elements=new Map(),el=()=>({textContent:'',disabled:true,value:'',append(){},replaceChildren(){}});
 const get=id=>{if(!elements.has(id))elements.set(id,el());return elements.get(id);};
 const item={libraryID:1,itemID:22,itemKey:'ABCDEFGH',title:'中文文献全文身份核验测试',doi:'',url:'https://kns.cnki.net/article/test',authors:['张三'],year:'2024'};
 const file={id:55,state:'complete',mime:'application/pdf',filename:'D:/Downloads/paper.pdf',fileSize:2345,exists:true};
 const closed=[];let stored,created=0,inspectCalls=0,scheduled=false;
 const act=async()=>{
   if(!vm.runInContext('manualWaiting',ctx)){setImmediate(act);return;}
   assert.equal(get('current-paper').hidden,false);assert.equal(get('current-paper-title').textContent,item.title);assert.match(get('current-paper-label').textContent,/当前论文/);
   if(mode==='stop'){get('stop').onclick();return;}
   // Both the button and the general entry open the same panel, locked to the current paper, without pausing the queue.
   if(mode==='routed')await ctx.openManualRepair();else await get('manual-current').onclick();
   assert.equal(vm.runInContext('stopped',ctx),false);assert.equal(vm.runInContext('running',ctx),true);
   assert.equal(get('repair-panel').hidden,false);assert.equal(get('repair-paper').value,'1_ABCDEFGH');assert.equal(get('repair-paper').disabled,true);
   get('repair-file').value='55';await get('repair-confirm').onclick();
   if(mode==='stale'){
     // A moved file is refused in the panel; the user can still skip.
     assert.match(get('repair-message').textContent,/已移动/);assert.equal(get('repair-panel').hidden,false);get('skip').onclick();
   }else assert.equal(get('repair-panel').hidden,true);
 };
 const chrome={storage:{local:{get:async()=>({queue:[item],results:{}}),set:async s=>stored=JSON.parse(JSON.stringify(s))}},
  tabs:{create:async()=>({id:++created}),remove:async id=>closed.push(id)},
  scripting:{executeScript:async({func,args})=>{
    inspectCalls++;
    if(func.name==='readAccessState')return [{result:{kind:'unknown'}}];
    if(func.name==='readPage')return [{result:{kind:'unsupported'}}];
    assert.equal(func.name,'probeArticle');assert(args[1].some(r=>r.id==='CNKI 知网'));
    if(!scheduled){scheduled=true;setImmediate(act);}
    return [{result:{kind:'assisted',publisher:'CNKI 知网',reason:'人工下载关联'}}];
  }},
  downloads:{search:async q=>q.id?[{...file,exists:mode!=='stale'}]:[file,{...file,id:56,mime:'text/html',filename:'bad.pdf'}]}
 };
 const ctx=vm.createContext({chrome,document:{getElementById:get,createElement:el},navigator:{locks:{request:async(n,o,f)=>f({})}},URL,Blob,setTimeout:f=>setTimeout(f,1),console});
 vm.runInContext(['platforms.js','core.js','page_probe.js','panel.js','manual_repair.js'].map(f=>fs.readFileSync('extension/'+f,'utf8')).join('\n'),ctx);
 await new Promise(r=>setImmediate(r));await get('start').onclick();
 const result=stored.results['1_ABCDEFGH'];assert.equal(created,1);assert.equal(inspectCalls,3);
 assert.equal(result.status,mode==='stop'?'interrupted':mode==='stale'?'skipped':'downloaded');
 assert.deepEqual(closed,mode==='stop'?[]:[1]);
 if(['good','routed'].includes(mode)){assert.equal(result.manualAssociation,true);assert.equal(result.filename,file.filename);}
 if(mode!=='stop')assert.equal(get('repair-panel').hidden,true,'The panel closes when the wait ends');
 assert.equal(ctx.manualRepairOpen,false);
 assert.match(get('current-paper-label').textContent,/最近处理/);assert.equal(get('current-paper-title').textContent,item.title);
}
(async()=>{for(const mode of ['good','routed','stale','stop'])await run(mode);console.log('Current-paper补录 passed: one panel locked to the current paper, queue not paused, stale file refused in panel, stop preserves page, no extra PDF request.');})().catch(e=>{console.error(e);process.exitCode=1;});
