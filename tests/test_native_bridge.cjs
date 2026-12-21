// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
async function run(mode){
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',disabled:false});return nodes.get(id);};
 let calls=[],stored;get('workfolder').value='D:\\papers';
 const chrome={runtime:{id:'a'.repeat(32),sendNativeMessage:async(host,m)=>{
  assert.equal(host,'org.literature_helper.verify');calls.push(m);
  if(mode==='missing')throw Error('Specified native messaging host not found.');
  if(mode==='rejected')return {ok:false,error:'目录不一致'};
  return {ok:true,folder:'D:\\papers',verified:2,needsReview:1,report:'D:\\papers\\download_report.json'};
 }},storage:{local:{get:async()=>mode==='noexport'?{}:{lastExportPath:'D:\\Downloads\\browser_downloads.json'},set:async s=>stored=s}}};
 const ctx=vm.createContext({exportDownloadRecords:async()=>{if(mode==='noexport')throw Error('export failed');return 'D:\\Downloads\\browser_downloads.json';},chrome,document:{getElementById:get},WorkflowScripts:require('../extension/workflow.js'),navigator:{clipboard:{writeText:async()=>{}},locks:{request:async(n,o,cb)=>cb(mode==='locked'?null:{})}}});
 vm.runInContext(fs.readFileSync('extension/native_verify.js','utf8'),ctx);
 await new Promise(r=>setImmediate(r));calls=[];
 await get('verify').onclick();assert.equal(get('verify').disabled,false);
 if(mode==='ok'){assert.match(get('verifystatus').textContent,/通过 2 篇.*需要你查看 1 篇/);assert.equal(calls[0].reportPath,'D:\\Downloads\\browser_downloads.json');}
 if(mode==='missing')assert.match(get('verifystatus').textContent,/尚未连接/);
 if(mode==='rejected')assert.match(get('verifystatus').textContent,/目录不一致/);
 if(mode==='noexport'||mode==='locked')assert.equal(calls.length,0);
 if(mode==='ok'){get('workfolder').value='';await get('checknative').onclick();assert.equal(stored.workFolder,'D:\\papers');}
}
(async()=>{for(const mode of ['ok','missing','rejected','noexport','locked'])await run(mode);console.log('Native button checks passed: actual request path, results, missing host, rejected request, no export and concurrent-run protection.');})().catch(e=>{console.error(e);process.exitCode=1;});
