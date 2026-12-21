// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
async function run(mode){
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',disabled:false});return nodes.get(id)};
 let stored={},written,closed=false,installed=false,calls=[];
 const dir={name:'文件下载助手',getDirectoryHandle:async()=>({getFileHandle:async()=>({})}),getFileHandle:async(name,options)=>{
  if(mode==='wrong')throw Error('not found');
  if(name==='install_native.py')return {getFile:async()=>({text:async()=>mode==='old'?'old':'def read_connection_request('})};
  assert.equal(name,'connection_request.json');assert.equal(options.create,true);
  return {createWritable:async()=>{if(mode==='denied')throw Error('Permission denied');return {write:async text=>written=JSON.parse(text),close:async()=>closed=true,abort:async()=>{}};}};
 }};
 const ctx=vm.createContext({crypto:{randomUUID:()=> 'chosen-folder-token'},document:{getElementById:get},chrome:{storage:{local:{get:async()=>stored,set:async s=>Object.assign(stored,s)}},runtime:{id:'a'.repeat(32),sendNativeMessage:async(host,m)=>{
  calls.push(m.action);if(!installed)throw Error('Specified native messaging host not found');
  return {ok:true,folder:'D:\\文件下载助手',selectionToken:mode==='old_host'?'wrong-token':'chosen-folder-token'};
 }}},showDirectoryPicker:async opts=>{assert.equal(opts.mode,'readwrite');if(mode==='cancel'){const e=Error('cancel');e.name='AbortError';throw e;}return dir;}});
 if(mode==='unavailable')delete ctx.showDirectoryPicker;
 vm.runInContext(fs.readFileSync('extension/native_verify.js','utf8'),ctx);await new Promise(r=>setImmediate(r));
 await get('browsefolder').onclick();
 assert(!calls.includes('choose_folder'),'First selection must not depend on a native host');
 assert.equal(get('browsefolder').disabled,false);
 if(['ok','old_host'].includes(mode)){
  assert(closed);assert.equal(written.extensionID,'a'.repeat(32));assert.equal(written.kind,'literature-helper-connection');assert.equal(stored.pendingFolderToken,written.selectionToken);
  assert.equal(get('scriptstatus').textContent,'');assert.equal(get('workfolder').value,'');
  installed=true;await get('checknative').onclick();
  if(mode==='ok'){assert.equal(get('workfolder').value,'D:\\文件下载助手');assert.equal(stored.pendingFolderToken,null)}
  else{assert.equal(get('workfolder').value,'');assert.match(get('verifystatus').textContent,/仍连接旧文件夹/)}
 }else{assert.equal(stored.pendingFolderToken,undefined);assert.equal(closed,false);assert(get('scriptstatus').textContent)}
}
(async()=>{for(const mode of ['ok','old_host','wrong','old','denied','cancel','unavailable'])await run(mode);console.log('First connection: browser folder selection without host, config write, path autofill, wrong host, denial/cancellation and old-package validation passed.');})().catch(e=>{console.error(e);process.exitCode=1});
