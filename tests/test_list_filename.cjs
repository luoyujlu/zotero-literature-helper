// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const W=require('../extension/workflow.js'),D=require('../extension/core.js');
async function run(folder,sep){
 const source=W.build(fs.readFileSync('01_导出所选条目.js','utf8'),folder);
 let path,data;
 const item={id:12,key:'ABCDEFGH',libraryID:1,itemTypeID:1,deleted:false,isRegularItem:()=>true,getAttachments:()=>[],getCreators:()=>[],getField:f=>({title:'Article',DOI:'10.1234/test',url:'https://example.com/article'}[f]||'')};
 const Zotero={getActiveZoteroPane:()=>({getSelectedItems:()=>[item]}),ItemTypes:{getName:()=> 'journalArticle'},File:{putContentsAsync:async(p,s)=>{path=p;data=JSON.parse(s);}}};
 const message=await vm.runInNewContext('(async()=>{'+source+'})()',{Zotero});
 assert(path.startsWith(folder+sep));assert.match(path.slice((folder+sep).length),/^论文清单_\d{8}_\d{6}_\d{3}\.json$/);assert(message.includes(path.slice((folder+sep).length)));assert(!Number.isNaN(Date.parse(data.created)));
 assert.equal(D.prepare(data).records[0].itemKey,'ABCDEFGH');
 // Import is content-based, so existing files named manifest.json still work.
 assert.equal(D.prepare({version:1,records:[{...data.records[0],title:'Existing list'}]}).records[0].title,'Existing list');
}
(async()=>{await run('/Users/test/文献下载助手','/');await run('D:\\文献下载助手','\\');console.log('Zotero export filename and content checks passed on Windows/Mac paths; old list content remains compatible.');})().catch(e=>{console.error(e);process.exitCode=1;});
