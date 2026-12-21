// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
// A browser set to open PDFs in its viewer (Edge's default) never starts a
// download by itself. The helper must download the shown PDF itself instead
// of waiting until the 3-minute download timeout.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const row={libraryID:1,itemID:1,itemKey:'A0000000',doi:'10.1234/test0',title:'Test article 0',url:'https://www.sciencedirect.com/science/article/pii/S0'};
async function run(viewerURL){
 const nodes=new Map(),element=()=>({value:'',textContent:'',disabled:false,append(){},replaceChildren(){}});
 const get=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
 let now=10000000,stored={},tabId=0,downloadId=0;
 const tabs=new Map(),closed=[],files=new Map(),requested=[];
 const event=()=>({listeners:[],addListener(f){this.listeners.push(f);},removeListener(f){this.listeners=this.listeners.filter(x=>x!==f);}});
 const created=event(),naming=event();
 class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
 const chrome={
  storage:{local:{get:async()=>({queue:[row],results:{},intervalSeconds:0}),set:async s=>{stored=JSON.parse(JSON.stringify(s));}}},
  tabs:{create:async({url})=>{const id=++tabId;tabs.set(id,{isPDF:url.includes('/pdfft'),url:url.includes('/pdfft')?viewerURL:url});return {id};},
   get:async id=>({id,url:tabs.get(id).url}),remove:async id=>closed.push(id),update:async()=>{}},
  scripting:{executeScript:async({target,func})=>{
   const tab=tabs.get(target.tabId);
   if(func.name==='readAccessState')return [{result:{kind:tab.isPDF?'pdf_viewer':'unknown'}}];
   return [{result:{kind:'ready',publisher:'ScienceDirect',pii:'S0',pdf:row.url+'/pdfft?download=true'}}];
  }},
  downloads:{onCreated:created,onDeterminingFilename:naming,search:async({id})=>[files.get(id)],
   download:async options=>{
    requested.push(options);
    const d={id:++downloadId,url:options.url,finalUrl:options.url,state:'complete',mime:'application/pdf',filename:'/Users/x/Downloads/'+options.filename,fileSize:1000,startTime:new Clock().toISOString()};
    files.set(d.id,d);created.listeners.forEach(f=>f(d));naming.listeners.forEach(f=>f(d,()=>{}));
    return d.id;
   }}
 };
 const ctx=vm.createContext({chrome,document:{getElementById:get,createElement:element},navigator:{locks:{request:async(n,o,f)=>f({})}},URL,Blob,Date:Clock,console,
  finishDownloads:async()=>{},setTimeout:(fn,ms)=>{now+=ms;queueMicrotask(fn);return 1;}});
 vm.runInContext(['core.js','panel.js'].map(f=>fs.readFileSync('extension/'+f,'utf8')).join('\n'),ctx);
 await new Promise(r=>setImmediate(r));
 const began=now;await get('start').onclick();
 return {result:stored.results['1_A0000000'],requested,elapsed:now-began,closed,tabs};
}

(async()=>{
 const viewerURL='https://pdf.sciencedirectassets.com/271768/1-s2.0-S0/main.pdf';
 const {result,requested,elapsed,closed,tabs}=await run(viewerURL);
 assert.equal(result.status,'downloaded',`expected the viewer PDF to be downloaded, got ${result.status}: ${result.detail}`);
 const pdfRequests=requested.filter(o=>o.url===viewerURL);
 assert.equal(pdfRequests.length,1,'downloads the PDF shown in the viewer exactly once');
 assert.equal(pdfRequests[0].filename,'论文下载/1_A0000000.pdf');
 assert(elapsed<60000,'does not wait for the 3-minute download timeout');
 assert.equal(closed.length,tabs.size,'closes the paper and PDF tabs');
 // A viewer showing some other paper's PDF must not be saved under this paper.
 const other=await run('https://pdf.sciencedirectassets.com/271768/1-s2.0-S9/main.pdf');
 assert.equal(other.requested.length,0,'never downloads a viewer PDF that fails the identity check');
 assert.notEqual(other.result.status,'downloaded');
 console.log('PDF viewer: the shown PDF is downloaded once when it is this paper, named, and its tabs closed; a different paper is never saved.');
})().catch(e=>{console.error(e);process.exitCode=1;});
