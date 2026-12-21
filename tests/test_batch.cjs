// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const rows=Array.from({length:7},(_,i)=>({libraryID:1,itemID:i+1,itemKey:`A000000${i}`,title:`Article ${i}`,doi:`10.1234/test${i}`,url:`https://www.sciencedirect.com/science/article/pii/S${i}`}));
async function run({allDone=false,stop=false,interval}={}){
 const statuses=[];
 const elements=new Map();const element=()=>({textContent:'',disabled:false,append(){},replaceChildren(){}});
 {const s=element();let t='';Object.defineProperty(s,'textContent',{get:()=>t,set:v=>{t=v;statuses.push(String(v));}});elements.set('status',s);}
 const get=id=>{assert.notEqual(id,'limit','Removed quantity setting must not be accessed');if(!elements.has(id))elements.set(id,element());return elements.get(id);};
 const event=()=>({listeners:[],addListener(f){this.listeners.push(f);},removeListener(f){this.listeners=this.listeners.filter(x=>x!==f);}});
 const created=event(),naming=event();const opened=[],closed=[];
 const results=Object.fromEntries((allDone?rows:rows.slice(0,1)).map(r=>[`1_${r.itemKey}`,{...r,status:'downloaded'}]));
 let finalized=0;let stored,current,tabID=100,downloadID=0,file,waits=0;
 const chrome={
  storage:{local:{get:async()=>({queue:rows,results,intervalSeconds:interval}),set:async s=>stored=JSON.parse(JSON.stringify(s))}},
  tabs:{create:async({url})=>{
   const id=++tabID;
   if(!url.includes('/pdfft')){current=rows.find(r=>r.url===url);assert(current);opened.push(current.itemID);}
   else {file={id:++downloadID,state:'complete',url,filename:`C:/Downloads/1_${current.itemKey}.pdf`,mime:'application/pdf',fileSize:1234};created.listeners.forEach(f=>f(file));naming.listeners.forEach(f=>f(file,()=>{}));}
   return {id};
  },remove:async id=>closed.push(id)},
  scripting:{executeScript:async()=>[{result:{kind:'ready',publisher:'ScienceDirect',pii:`S${current.itemID-1}`,pdf:current.url+'/pdfft?download=true'}}]},
  downloads:{onCreated:created,onDeterminingFilename:naming,search:async()=>{if(stop)get('stop').onclick();return [file];}}
 };
 const ctx=vm.createContext({finishDownloads:async()=>{finalized++;},chrome,document:{getElementById:get,createElement:element},navigator:{locks:{request:async(n,o,f)=>f({})}},URL,Blob,setTimeout:(f,ms)=>{if(ms===1000)waits++;return setTimeout(f,0);},console});
 vm.runInContext(fs.readFileSync('extension/core.js','utf8')+'\n'+fs.readFileSync('extension/panel.js','utf8'),ctx);
 await new Promise(r=>setImmediate(r));await get('start').onclick();
 assert.deepEqual(opened,allDone?[]:stop?[2]:[2,3,4,5,6,7]);
 assert.equal(finalized,stop?0:1);
 assert.deepEqual(stored.currentBatch.keys,allDone?[]:rows.slice(1).map(r=>'1_'+r.itemKey));
 assert.equal(vm.runInContext("currentBatch.keys.map(key=>results[key]).filter(r=>r?.status==='downloaded').length",ctx),allDone?0:stop?1:6);
 assert.equal(closed.length,opened.length*2);
 assert.equal(Object.values(stored.results).filter(r=>r.status==='downloaded').length,allDone?7:stop?2:7);
 assert(get('status').textContent.includes(`还有 ${stop?5:0} 篇未下载`));
 assert.equal(get('start').disabled,false);
 const expected=Number.isSafeInteger(interval)&&interval>=0?interval:30;
 assert.equal(waits,allDone||stop?0:5*expected);
 assert.equal(get('interval').value,String(expected));
 if(!allDone&&!stop&&expected>0&&expected<30)assert(statuses.some(s=>s.includes('低于建议的 30 秒')),'Short interval must show a warning');
 if(expected>=30)assert(!statuses.some(s=>s.includes('低于建议')),'No warning at or above 30 s');
 assert.equal(get('interval').disabled,false);
 if(!stop&&!allDone){
  await get('start').onclick();
  assert.deepEqual(stored.currentBatch.keys,[],'Second start must reset batch scope');
  assert.equal(Object.values(stored.results).filter(r=>r.status==='downloaded').length,7,'History remains available for duplicate prevention');
 }
 // Changing the setting: short values are accepted with a warning, invalid ones rejected.
 get('interval').value='5';await get('interval').onchange();
 assert.equal(stored.intervalSeconds,5);assert(get('status').textContent.includes('低于建议的 30 秒'));
 get('interval').value='60';await get('interval').onchange();
 assert.equal(stored.intervalSeconds,60);assert.equal(get('status').textContent,'每篇间隔已设为 60 秒。');
 get('interval').value='-1';await get('interval').onchange();
 assert.equal(get('interval').value,'60');assert(get('status').textContent.includes('0–86400'));
}
(async()=>{await run();await run({interval:0});await run({interval:7});await run({interval:45});await run({allDone:true});await run({stop:true});console.log('Batch checks passed: default 30 seconds, saved 0/7/45 kept, short interval warned, invalid input rejected, all pending processed, completed skipped and stop respected.');})().catch(e=>{console.error(e);process.exitCode=1;});
