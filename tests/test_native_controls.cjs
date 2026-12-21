// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
async function run(mode){
 const nodes=new Map();const get=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',disabled:false});return nodes.get(id)};
 let loaded,saved,actions=[];
 const ctx=vm.createContext({running:false,document:{getElementById:get},navigator:{},chrome:{storage:{local:{set:async s=>saved=s}},runtime:{sendNativeMessage:async(host,m)=>{
  actions.push(m.action);
  if(m.action==='ping')return {ok:true,folder:'D:\\assistant'};
  if(mode==='fail')throw Error('Host not found');
  if(m.action==='choose_folder')return {ok:true,folder:mode==='cancel'?null:'D:\\selected'};
  return {ok:true,filename:'论文清单_20261123_163025_123.json',data:{records:[{title:'论文'}]}};
 }}},loadPaperList:async(data,name)=>loaded={data,name}});
 vm.runInContext(fs.readFileSync('extension/native_verify.js','utf8'),ctx);await new Promise(r=>setImmediate(r));actions=[];
 if(mode==='busy')ctx.running=true;
 await get('loadlatest').onclick();
 if(mode==='busy')assert.deepEqual(actions,[]);
 else if(mode==='fail')assert.match(get('verifystatus').textContent,/未加载清单/);
 else {assert.equal(loaded.data.records[0].title,'论文');assert.match(loaded.name,/163025/);assert.equal(get('loadlatest').disabled,false)}

}
(async()=>{for(const mode of ['ok','cancel','fail','busy'])await run(mode);console.log('Native folder/list controls: successful load, cancellation, errors and busy queue passed.');})().catch(e=>{console.error(e);process.exitCode=1});
