// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const DMBR=require('../extension/core.js');
const row=(i,doi,url='')=>({libraryID:1,itemID:i,itemKey:`R${String(i).padStart(7,'0')}`,title:`Paper ${i}`,doi,url});

// Platform is read from the URL first, then from the DOI publisher prefix.
assert.equal(DMBR.platformGroup(row(1,'10.1016/j.x','https://www.sciencedirect.com/science/article/pii/S1')),'ScienceDirect');
assert.equal(DMBR.platformGroup(row(2,'10.1016/j.x')),'ScienceDirect');
assert.equal(DMBR.platformGroup(row(3,'10.1111/x')),'Wiley');
assert.equal(DMBR.platformGroup(row(4,'10.1002/x')),'Wiley');
assert.equal(DMBR.platformGroup(row(5,'10.9999/x')),'DOI 10.9999');
assert.equal(DMBR.platformGroup(row(6,'')),'其他');

// 20 Elsevier + 3 ACS + 2 manual-only: every paper is kept (15 is only a recommendation), platforms alternate, manual-only go last.
const sd=Array.from({length:20},(_,i)=>row(i+1,`10.1016/sd${i}`));
const acs=Array.from({length:3},(_,i)=>row(101+i,`10.1021/acs${i}`));
const manual=[{...row(201,''),manualOnly:true},{...row(202,''),manualOnly:true}];
const plan=DMBR.planRound([...sd.slice(0,10),...acs,...sd.slice(10),...manual],15);
assert.deepEqual(plan.over,{ScienceDirect:20});
assert.equal(plan.selected.length,20+3+2);
assert.deepEqual(plan.selected.slice(0,6).map(r=>r.itemID),[1,101,2,102,3,103]);
assert.deepEqual(plan.selected.slice(-2).map(r=>r.itemID),[201,202]);
assert.deepEqual(plan.selected.filter(r=>r.doi.startsWith('10.1016/')).map(r=>r.itemID),sd.map(r=>r.itemID),'Within a platform the original order is kept');
assert.deepEqual(DMBR.planRound(sd.slice(0,4),15),{selected:sd.slice(0,4),over:{}});

// One click downloads the whole list; a platform above the recommendation only gets a warning.
(async()=>{
 const rows=Array.from({length:17},(_,i)=>row(i+1,`10.1234/t${i}`,`https://www.sciencedirect.com/science/article/pii/S${i}`));
 const elements=new Map(),element=()=>({textContent:'',value:'',disabled:false,append(){},replaceChildren(){}});
 const get=id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id);};
 const event=()=>({listeners:[],addListener(f){this.listeners.push(f);},removeListener(f){this.listeners=this.listeners.filter(x=>x!==f);}});
 const created=event(),naming=event(),opened=[];let stored,current,tabID=0,downloadID=0,file;
 const chrome={
  storage:{local:{get:async()=>({queue:rows,results:{}}),set:async s=>stored=JSON.parse(JSON.stringify(s))}},
  tabs:{create:async({url})=>{
   if(!url.includes('/pdfft')){current=rows.find(r=>r.url===url);opened.push(current.itemID);}
   else{file={id:++downloadID,state:'complete',url,filename:`C:/Downloads/1_${current.itemKey}.pdf`,mime:'application/pdf',fileSize:1};created.listeners.forEach(f=>f(file));naming.listeners.forEach(f=>f(file,()=>{}));}
   return {id:++tabID};
  },remove:async()=>{}},
  scripting:{executeScript:async()=>[{result:{kind:'ready',publisher:'ScienceDirect',pii:`S${current.itemID-1}`,pdf:current.url+'/pdfft?download=true'}}]},
  downloads:{onCreated:created,onDeterminingFilename:naming,search:async()=>[file]}
 };
 const ctx=vm.createContext({finishDownloads:async()=>{},chrome,document:{getElementById:get,createElement:element},navigator:{locks:{request:async(n,o,f)=>f({})}},URL,Blob,setTimeout:f=>setTimeout(f,0),console});
 vm.runInContext(['platforms.js','core.js','panel.js'].map(f=>fs.readFileSync('extension/'+f,'utf8')).join('\n'),ctx);
 await new Promise(r=>setImmediate(r));await get('start').onclick();
 assert.deepEqual(opened,rows.map(r=>r.itemID));
 assert.equal(stored.currentBatch.keys.length,17);
 assert.match(get('status').textContent,/ScienceDirect 17 篇.*建议.*15 篇/);
 assert.doesNotMatch(get('status').textContent,/下一轮|下一批/);
 console.log('Round plan checks passed: platform from URL or DOI, whole list in one round, platforms interleaved, manual-only last, warning above 15 per platform.');
})().catch(e=>{console.error(e);process.exitCode=1;});
