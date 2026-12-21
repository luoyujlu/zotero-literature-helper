// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const rows=[0,1,2].map(i=>({libraryID:1,itemID:i+1,itemKey:`A000000${i}`,doi:`10.1234/test${i}`,title:`Test article ${i}`,url:`https://www.sciencedirect.com/science/article/pii/S${i}`}));
rows[2].url='https://pubs.acs.org/doi/10.1234/test2';
async function run(mode){
 const nodes=new Map(),element=()=>({value:'',textContent:'',disabled:false,append(){},replaceChildren(){}});
 const get=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
 let now=10000000,stored={},current,tabId=0,downloadId=0,finalized=0,firstAccess=0;
 const tabs=new Map(),opened=[],closed=[],files=new Map();
 const event=()=>({listeners:[],addListener(f){this.listeners.push(f);},removeListener(f){this.listeners=this.listeners.filter(x=>x!==f);}});
 const created=event(),naming=event();
 class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
 const chrome={
  storage:{local:{get:async()=>({queue:rows,results:{},intervalSeconds:0}),set:async s=>{stored=JSON.parse(JSON.stringify(s));}}},
  tabs:{create:async({url})=>{
   const id=++tabId,isPDF=url.includes('/pdfft')||url.includes('/doi/pdf/');
   if(!isPDF){current=rows.find(r=>url===r.url);assert(current);opened.push(current.itemID);}
   tabs.set(id,{isPDF,itemID:current.itemID});
   if(isPDF&&(current.itemID===2||current.itemID===3)){
    const d={id:++downloadId,url,state:'complete',mime:'application/pdf',filename:`D:/Downloads/${current.itemKey}.pdf`,startTime:new Clock().toISOString()};
    files.set(d.id,d);created.listeners.forEach(f=>f(d));naming.listeners.forEach(f=>f(d,()=>{}));
   }
   return {id};
  },remove:async id=>closed.push(id),update:async()=>{}},
  scripting:{executeScript:async({target,func})=>{
   const tab=tabs.get(target.tabId);
   if(func.name==='readAccessState'){
    if(tab.itemID===1){
     if(mode==='article_block'||tab.isPDF)return [{result:{kind:'site_blocked',reason:'ScienceDirect temporary network block'}}];
     if(mode==='screenshot_login'||(mode==='pdf_login'&&tab.isPDF)){
      const nodes=['Access through Example University ...','Purchase PDF','Access through another organization'].map(innerText=>({innerText,getAttribute:()=>null,getClientRects:()=>[1]}));
      const document={readyState:'complete',contentType:'text/html',title:'Low-Cost Membranes for Use in a Submerged MBR',
       body:{innerText:'Example University of Science is subscribed to this content. Sign in to access it.'},
       querySelector:s=>s==='main'?{innerText:'Low-Cost Membranes for Use in a Submerged MBR Article preview'}:null,querySelectorAll:()=>nodes};
      return [{result:vm.runInNewContext('('+func.toString()+')()',{document,location:new URL(rows[0].url)})}];
     }
     if(mode==='article_paywall')return [{result:{kind:'no_access',reason:'No full text access'}}];
     if(mode==='transient'&&firstAccess++===0)return [{result:{kind:'no_access',reason:'Loading entitlement'}}];
     if(mode==='pdf_paywall'&&tab.isPDF)return [{result:{kind:'no_access',reason:'PDF access restricted'}}];
     if(['challenge_timeout','stop'].includes(mode))return [{result:{kind:'verification'}}];
     if(mode==='login_timeout')return [{result:{kind:'login_required'}}];
     if(mode==='rate_timeout')return [{result:{kind:'rate_limited'}}];
    }
    return [{result:{kind:'unknown'}}];
   }
   if(tab.itemID===3)return [{result:{kind:'ready',publisher:'ACS',pdf:'https://pubs.acs.org/doi/pdf/10.1234/test2'}}];
   return [{result:{kind:'ready',publisher:'ScienceDirect',pii:`S${tab.itemID-1}`,pdf:rows[tab.itemID-1].url+'/pdfft?download=true'}}];
  }},
  downloads:{onCreated:created,onDeterminingFilename:naming,search:async({id})=>[files.get(id)]}
 };
 const ctx=vm.createContext({chrome,document:{getElementById:get,createElement:element},navigator:{locks:{request:async(n,o,f)=>f({})}},URL,Blob,Date:Clock,console,
  finishDownloads:async()=>{finalized++;},setTimeout:(fn,ms)=>{now+=ms;if(mode==='stop'&&ms===500)get('stop').onclick();queueMicrotask(fn);return 1;}});
 vm.runInContext(['core.js','panel.js'].map(f=>fs.readFileSync('extension/'+f,'utf8')).join('\n'),ctx);
 await new Promise(r=>setImmediate(r));await get('start').onclick();
 const first=stored.results['1_A0000000'];
 assert.equal(first.skipReason,'site_blocked');
 // A block ends the round: no further paper is requested, from this or any other platform.
 assert.equal(stored.results['1_A0000001'],undefined);
 assert.equal(stored.results['1_A0000002'],undefined);
 assert.deepEqual(opened,[1]);assert.equal(finalized,1);
 assert.match(get('status').textContent,/本轮已提前停止/);
 assert.equal(closed.length,tabs.size,'Blocked paper tabs are closed');
 assert.equal(created.listeners.length,0);assert.equal(naming.listeners.length,0);
 assert(now<10000000+5*60*1000);
}
(async()=>{for(const mode of ['article_block','pdf_block'])await run(mode);console.log('Platform block: article/PDF block skips the current paper, ends the round without requesting further papers, and closes its tabs.');})().catch(e=>{console.error(e);process.exitCode=1;});
