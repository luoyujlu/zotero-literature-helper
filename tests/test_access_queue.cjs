// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const rows=[0,1].map(i=>({libraryID:1,itemID:i+1,itemKey:`A000000${i}`,doi:`10.1234/test${i}`,title:`Test article ${i}`,url:`https://www.sciencedirect.com/science/article/pii/S${i}`}));
async function run(mode){
 const nodes=new Map(),element=()=>({value:'',textContent:'',disabled:false,append(){},replaceChildren(){}});
 const get=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
 let now=10000000,stored={},current,tabId=0,downloadId=0,finalized=0,firstAccess=0;
 const tabs=new Map(),opened=[],closed=[],files=new Map();
 const event=()=>({listeners:[],addListener(f){this.listeners.push(f);},removeListener(f){this.listeners=this.listeners.filter(x=>x!==f);}});
 const created=event(),naming=event();
 class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
 const chrome={
  storage:{local:{get:async()=>({queue:rows,results:{},intervalSeconds:0,userWaitSeconds:mode==='short_wait'?2:180}),set:async s=>{stored=JSON.parse(JSON.stringify(s));}}},
  tabs:{create:async({url})=>{
   const id=++tabId,isPDF=url.includes('/pdfft');
   if(!isPDF){current=rows.find(r=>url===r.url);assert(current);assert.equal(get('current-paper-title').textContent,current.title);assert.equal(get('current-paper-doi').textContent,'DOI：'+current.doi);assert.equal(get('current-paper-link').href,current.url);opened.push(current.itemID);if(mode==='create_error'&&current.itemID===1)throw Error('Tabs cannot be edited right now');}
   tabs.set(id,{isPDF,itemID:current.itemID});
   if(isPDF&&(current.itemID===2||mode==='transient')){
    const d={id:++downloadId,url,state:'complete',mime:'application/pdf',filename:`D:/Downloads/${current.itemKey}.pdf`,startTime:new Clock().toISOString()};
    files.set(d.id,d);created.listeners.forEach(f=>f(d));naming.listeners.forEach(f=>f(d,()=>{}));
   }
   return {id};
  },remove:async id=>closed.push(id),update:async()=>{}},
  scripting:{executeScript:async({target,func})=>{
   const tab=tabs.get(target.tabId);
   if(tab.itemID===1&&(['read_hang','read_timeout'].includes(mode)||(mode==='pdf_hang'&&tab.isPDF)))return new Promise(()=>{});
   if(func.name==='readAccessState'){
    if(tab.itemID===1){
     if(mode==='screenshot_login'||(mode==='pdf_login'&&tab.isPDF)){
      const nodes=['Access through Example University ...','Purchase PDF','Access through another organization'].map(innerText=>({innerText,getAttribute:()=>null,getClientRects:()=>[1]}));
      const document={readyState:'complete',contentType:'text/html',title:'Low-Cost Membranes for Use in a Submerged MBR',
       body:{innerText:'Example University of Science is subscribed to this content. Sign in to access it.'},
       querySelector:s=>s==='main'?{innerText:'Low-Cost Membranes for Use in a Submerged MBR Article preview'}:null,querySelectorAll:()=>nodes};
      return [{result:vm.runInNewContext('('+func.toString()+')()',{document,location:new URL(rows[0].url)})}];
     }
     if(['read_hang','pdf_hang'].includes(mode))assert.equal(first.skipReason,'user_skipped');
 if(mode==='article_paywall')return [{result:{kind:'no_access',reason:'No full text access'}}];
     if(mode==='transient'&&firstAccess++===0)return [{result:{kind:'no_access',reason:'Loading entitlement'}}];
     if(mode==='pdf_paywall'&&tab.isPDF)return [{result:{kind:'no_access',reason:'PDF access restricted'}}];
     if(['challenge_timeout','stop','short_wait'].includes(mode))return [{result:{kind:'verification'}}];
     if(mode==='login_timeout')return [{result:{kind:'login_required'}}];
     if(mode==='rate_timeout')return [{result:{kind:'rate_limited'}}];
    }
    return [{result:{kind:'unknown'}}];
   }
   return [{result:{kind:'ready',publisher:'ScienceDirect',pii:`S${tab.itemID-1}`,pdf:rows[tab.itemID-1].url+'/pdfft?download=true'}}];
  }},
  downloads:{onCreated:created,onDeterminingFilename:naming,search:async({id})=>[files.get(id)]}
 };
 const ctx=vm.createContext({chrome,document:{getElementById:get,createElement:element},navigator:{locks:{request:async(n,o,f)=>f({})}},URL,Blob,Date:Clock,console,
  finishDownloads:async()=>{finalized++;},setTimeout:(fn,ms)=>{now+=ms;if(['read_hang','pdf_hang'].includes(mode)&&ms===250&&current?.itemID===1){assert.equal(get('skip').hidden,false);assert.equal(get('skip').disabled,false);get('skip').onclick();}if(mode==='stop'&&ms===500)get('stop').onclick();queueMicrotask(fn);return 1;}});
 vm.runInContext(['core.js','panel.js'].map(f=>fs.readFileSync('extension/'+f,'utf8')).join('\n'),ctx);
 await new Promise(r=>setImmediate(r));await get('start').onclick();
 if(mode==='short_wait'){assert.equal(get('userwait').value,'2');assert(now<10000000+60000);}
 const first=stored.results['1_A0000000'];
 if(mode==='create_error'){assert.match(first.detail,/打开论文页面.*Tabs cannot be edited/);assert.equal(first.attempts[0].stage,'打开论文页面');}
 assert.equal(first.status,mode==='create_error'?'error':mode==='stop'?'interrupted':mode==='transient'?'downloaded':'skipped');
 if(mode==='article_paywall'||mode==='pdf_paywall')assert.equal(first.skipReason,'no_access');
 if(mode==='screenshot_login'||mode==='pdf_login'){
  assert.equal(first.skipReason,'institution_login');assert.match(first.detail,/需要机构登录/);
  // Allow the 30-second gap before the next paper; the manual wait it guards against is 180 seconds.
  assert(now<10000000+10000+30000,'Recognized institutional-login gate must skip without manual wait');
 }
 if(mode==='rate_timeout'){
  // "Too many requests" ends the round instead of moving on to the next paper.
  assert.equal(first.skipReason,'rate_limited');assert.deepEqual(opened,[1]);assert.equal(stored.results['1_A0000001'],undefined);assert.equal(finalized,1);
 }else if(mode.endsWith('_timeout'))assert.equal(first.skipReason,'wait_timeout');
 if(mode==='stop'){assert.deepEqual(opened,[1]);assert.equal(finalized,0);}else if(mode!=='rate_timeout'){
  assert.deepEqual(opened,[1,2]);assert.equal(stored.results['1_A0000001'].status,'downloaded');assert.equal(finalized,1);
 }
 // Every paper's own tabs are closed when it finishes, except after the user presses Stop.
 assert.equal(closed.length,mode==='stop'?0:tabs.size);
 assert.equal(created.listeners.length,0);assert.equal(naming.listeners.length,0);
 assert.equal(get('start').disabled,false);assert.equal(get('manual-current').hidden,['article_paywall','pdf_paywall','transient','screenshot_login','pdf_login','read_hang','pdf_hang','create_error'].includes(mode)?undefined:true,'The补录 button is shown only while waiting and hidden again after');
 assert(now<10000000+16*60*1000,'Must never wait indefinitely');
}
(async()=>{for(const mode of ['article_paywall','pdf_paywall','screenshot_login','pdf_login','challenge_timeout','login_timeout','rate_timeout','download_timeout','transient','stop','read_hang','pdf_hang','read_timeout','create_error','short_wait'])await run(mode);console.log('14 queue continuation checks passed, including actual screenshot classifier -> skipped institution_login -> next paper downloaded on article and PDF pages.');})().catch(e=>{console.error(e);process.exitCode=1;});
