// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const row={libraryID:1,itemID:12,itemKey:'ABCDEFGH',title:'A dynamic membrane test',doi:'10.1234/test',url:'https://www.sciencedirect.com/science/article/pii/S123'};
async function run(fail=false,profile=null,options={}){
  const item=profile?{...row,doi:profile.doi,url:profile.article}:row;
  const elements=new Map();const el=()=>({textContent:'',disabled:false,value:'1',append(){},replaceChildren(){}});
  const get=id=>{if(!elements.has(id))elements.set(id,el());return elements.get(id);};
  let stored={},downloadCount=0,tabs=0,nameSuggestion;
  const closed=[];let closedTooEarly=false;
  const event=()=>({listeners:[],addListener(fn){this.listeners.push(fn);},removeListener(fn){this.listeners=this.listeners.filter(f=>f!==fn);}});
  const created=event(),naming=event();
  const file=()=>{const html=fail||(options.retry&&tabs===2);return {id:10,state:options.stop?'in_progress':'complete',url:profile?.pdf||'https://pdf.sciencedirectassets.com/1-s2.0-S123/main.pdf',filename:html?'C:/Downloads/file.htm':'C:/Downloads/论文下载/1_ABCDEFGH.pdf',mime:html?'text/html':'application/pdf',fileSize:1234};};
  const chrome={
    storage:{local:{get:async()=>({queue:[item],results:{}}),set:async x=>stored=JSON.parse(JSON.stringify(x))}},
    tabs:{create:async()=>{tabs++;if(tabs>=2){for(const fn of created.listeners){fn({...file(),id:999,url:'https://unrelated.example/file.pdf'});fn(file());}for(const fn of naming.listeners)fn(file(),s=>nameSuggestion=s);}return {id:tabs};},update:async()=>{},remove:async id=>{
      closed.push(id);if(stored.results['1_ABCDEFGH']?.status!=='downloaded')closedTooEarly=true;
      if(options.closeThrows)throw Error('Tab already closed');
    }},
    scripting:{executeScript:async()=>[{result:profile?{kind:'ready',publisher:profile.publisher,doi:profile.doi,pdf:profile.pdf,identityEvidence:'doi',linkEvidence:'citation_pdf_url',articleURL:profile.article}:{kind:'ready',pii:'S123',pdf:'https://www.sciencedirect.com/science/article/pii/S123/pdfft?download=true'}}]},
    downloads:{onCreated:created,onDeterminingFilename:naming,download:async()=>{downloadCount++;throw Error('Do not download an HTML interstitial');},search:async({id})=>{assert.equal(id,10);if(options.stop)get('stop').onclick();else if(fail)setImmediate(()=>get('skip').onclick());else if(options.retry&&tabs===2)setImmediate(()=>get('retry').onclick());return [file()];}}
  };
  const ctx=vm.createContext({chrome,document:{getElementById:get,createElement:el},navigator:{locks:{request:async(n,o,fn)=>fn({})}},URL,Blob,setTimeout:(fn)=>setTimeout(fn,1),clearTimeout,console});
  vm.runInContext(['platforms.js','core.js','page_probe.js','panel.js'].map(f=>fs.readFileSync('extension/'+f,'utf8')).join('\n'),ctx);
  await new Promise(r=>setImmediate(r));
  await get('start').onclick();
  assert.equal(downloadCount,0);
  assert.equal(stored.results['1_ABCDEFGH'].status,options.stop?'interrupted':fail?'skipped':'downloaded');
  assert.equal(get('start').disabled,false);
  assert.equal(tabs,options.retry?3:2);
  assert.deepEqual(closed,options.stop?[]:options.retry?[1,2,3]:[1,2]);
  // Tabs close only after the paper's result is final: saved success, or a skip.
  assert.equal(closedTooEarly,fail);
  assert.equal(created.listeners.length,0);
  assert.equal(naming.listeners.length,0);
  assert.equal(nameSuggestion?.filename,fail?undefined:'论文下载/1_ABCDEFGH.pdf');
}
(async()=>{await run();await run(true);await run(false,null,{stop:true});await run(false,null,{retry:true});await run(false,null,{closeThrows:true});
  const profiles=[
    ['ACS','10.1021/test','https://pubs.acs.org/doi/10.1021/test','https://pubs.acs.org/doi/pdf/10.1021/test'],
    ['Wiley','10.1002/test','https://onlinelibrary.wiley.com/doi/10.1002/test','https://onlinelibrary.wiley.com/doi/pdfdirect/10.1002/test'],
    ['Nature','10.1038/test','https://www.nature.com/articles/test','https://www.nature.com/articles/test.pdf'],
    ['Springer','10.1007/test','https://link.springernature.com/article/10.1007/test','https://link.springernature.com/content/pdf/10.1007/test.pdf'],
    ['RSC','10.1039/test','https://pubs.rsc.org/en/content/articlelanding/2024/ew/test','https://pubs.rsc.org/en/content/articlepdf/2024/ew/test'],
    ['MDPI','10.3390/membranes12020214','https://www.mdpi.com/2077-0375/12/2/214','https://www.mdpi.com/2077-0375/12/2/214/pdf']
  ];
  for(const [publisher,doi,article,pdf] of profiles){await run(false,{publisher,doi,article,pdf});await run(true,{publisher,doi,article,pdf});}
  for(const rule of require('../extension/platforms.js').filter(p=>p.family!=='assisted')){
    const origin='https://'+rule.hosts[0].replace('*.','www.');const profile={publisher:rule.id,doi:'10.1234/test',article:origin+'/article/123',pdf:origin+'/content/main.pdf?article=123'};
    await run(false,profile);await run(true,profile);
  }
  console.log('Queue checks passed for 58 automatic platform groups: PDF accepted; HTML rejected; only owned tabs closed after the result is saved (success or skip); stops retained; retries cleaned; close errors tolerated.');
})().catch(e=>{console.error(e);process.exitCode=1;});
