// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
// First-time connection guidance: open the setup when not connected, show the extension ID
// with a copy button, and re-check the connection automatically when the user comes back.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ID='a'.repeat(32);
async function setup({installed=false}={}){
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',disabled:false,hidden:false,open:false});return nodes.get(id);};
 const listeners={};let copied=null,pings=0;
 const state={installed};
 const document={getElementById:get,visibilityState:'visible',addEventListener:(t,f)=>{(listeners[t]=listeners[t]||[]).push(f);}};
 const ctx=vm.createContext({document,window:{addEventListener:(t,f)=>{(listeners[t]=listeners[t]||[]).push(f);}},
  navigator:{clipboard:{writeText:async t=>{copied=t;}}},crypto:{randomUUID:()=>'t'},
  chrome:{storage:{local:{get:async()=>({}),set:async()=>{}}},runtime:{id:ID,sendNativeMessage:async(host,m)=>{
   if(m.action==='ping')pings++;
   if(!state.installed)throw Error('Specified native messaging host not found');
   if(state.exited)throw Error('Native host has exited.');
   return {ok:true,folder:'D:\\文献下载助手',selectionToken:null};
  }}}});
 vm.runInContext(fs.readFileSync('extension/native_verify.js','utf8'),ctx);
 await new Promise(r=>setImmediate(r));
 const fire=async type=>{for(const f of listeners[type]||[])f();await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));};
 return {get,state,fire,copied:()=>copied,pings:()=>pings};
}
(async()=>{
 // 1. Not connected at first open: the setup opens itself and says to do it first.
 let t=await setup();
 assert.equal(t.get('native-setup').open,true,'Setup opens when not connected');
 assert.equal(t.get('setup-hint').hidden,false);
 assert.match(t.get('setup-hint').textContent,/第一次使用/);
 // 2. The extension ID is shown and can be copied, as a fallback for the connector's prompt.
 assert.equal(t.get('ext-id').textContent,ID);
 await t.get('copy-ext-id').onclick();
 assert.equal(t.copied(),ID);
 assert.match(t.get('ext-id-status').textContent,/已复制/);
 // 3. After running the connector, coming back to the page checks the connection by itself.
 t.state.installed=true;
 await t.fire('visibilitychange');
 assert.equal(t.get('connection-summary').textContent,'本机已连接 · 设置');
 assert.equal(t.get('native-setup').open,false);
 assert.equal(t.get('setup-hint').hidden,true);
 assert.match(t.get('verifystatus').textContent,/已连接/);
 const after=t.pings();await t.fire('focus');
 assert.equal(t.pings(),after,'No more automatic checks once connected');
 // 4. Already connected at open: nothing is forced open, no hint.
 t=await setup({installed:true});
 assert.equal(t.get('native-setup').open,false);
 assert.equal(t.get('setup-hint').hidden,true);
 // 5. The connector's prompt points to the copy button that now exists.
 assert.match(fs.readFileSync('install_native.py','utf8'),/复制扩展编号/);
 // 6. A failed check is shown next to the 检查连接 button, not only far down in step 2,
 //    and "Native host has exited" points to the macOS protected-folder cause.
 t=await setup({installed:true});
 t.state.exited=true;
 await t.get('checknative').onclick();
 assert.match(t.get('scriptstatus').textContent,/Native host has exited/);
 assert.match(t.get('scriptstatus').textContent,/下载|文稿|桌面/);
 t.state.exited=false;
 await t.get('checknative').onclick();
 assert.match(t.get('scriptstatus').textContent,/已连接/,'a successful check is also shown next to the button');
 console.log('Connection guide checks passed: setup opens when not connected, extension ID shown and copied, automatic re-check on return, no re-check once connected, connector prompt points to the copy button.');
})().catch(e=>{console.error(e);process.exitCode=1;});
