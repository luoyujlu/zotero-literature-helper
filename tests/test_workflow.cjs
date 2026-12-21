// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const W=require('../extension/workflow.js');
for(const path of ['/Users/研究者/Papers with spaces','D:\\工具\\论文助手','C:\\a"b`$test','\\\\server\\share\\folder']){
 const code=W.build('const folder = "old";\nreturn folder;',path);
 assert.equal(vm.runInNewContext('(function(){'+code+'})()'),path);
}
assert.throws(()=>W.folder('relative/path'));assert.throws(()=>W.folder('D:\\test\nrun'));
async function run(mode='ok'){
 const nodes=new Map();const get=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',focus(){this.focused=true;},select(){this.selected=true;},setSelectionRange(a,b){this.selection=[a,b];},scrollIntoView(){}});return nodes.get(id);};
 const outer={tagName:'DETAILS',open:false,parentElement:null};
 const preview=get('scriptpreview');Object.assign(preview,{tagName:'DETAILS',open:false,parentElement:outer});
 get('scripttext').parentElement=preview;
 let clipboard,stored;
 const doc={getElementById:get,execCommand:command=>{assert.equal(command,'copy');assert.equal(outer.open,true);assert.equal(preview.open,true);if(mode==='fallback'){clipboard=get('scripttext').value;return true;}return false;}};
 const nav=mode==='noapi'?{}:{clipboard:{writeText:async s=>{if(['denied','fallback'].includes(mode))throw Error('denied');clipboard=s;}}};
 const folder='/Users/研究者/文献下载助手';
 const ctx=vm.createContext({document:doc,chrome:{storage:{local:{get:async()=>mode==='empty'?{}:{workFolder:folder},set:async s=>{if(mode==='storagefail')throw Error('storage failed');stored=s;}}}},navigator:nav});
 vm.runInContext(fs.readFileSync('extension/step_scripts.js','utf8')+'\n'+fs.readFileSync('extension/workflow.js','utf8'),ctx);
 await new Promise(r=>setImmediate(r));
 for(const [which,file] of [['export','01_导出所选条目.js'],['import','03_附回Zotero.js']]){
  await get((mode==='manual'?'view':'copy')+which).onclick();
  if(mode==='empty'){
   assert.equal(clipboard,undefined);assert.equal(get('native-setup').open,true);assert.equal(get('workfolder').focused,true);assert.match(get('copyhint-'+which).textContent,/尚未设置有效的工作目录/);continue;
  }
  const expected=W.build(fs.readFileSync(file,'utf8'),folder);
  assert.equal(get('scripttext').value,expected);
  if(mode!=='storagefail')assert.equal(stored.workFolder,folder);
  new vm.Script('(async()=>{'+expected+'})()');
  if(['denied','noapi','manual'].includes(mode)){
   assert.equal(outer.open,true);assert.equal(preview.open,true);assert.equal(get('scripttext').selected,true);assert.equal(get('scripttext').selection[1],expected.length);assert.match(get('copyhint-'+which).textContent,/脚本已展开并选中/);assert.equal(clipboard,undefined);
  }else{assert.equal(clipboard,expected);assert.match(get('copyhint-'+which).textContent,/已复制/);}
 }
}
(async()=>{for(const mode of ['ok','denied','fallback','noapi','manual','empty','storagefail'])await run(mode);console.log('Workflow checks passed: both scripts across 7 copy modes, nested disclosure visibility, selection, directory guidance, and storage failure.');})().catch(e=>{console.error(e);process.exitCode=1;});
