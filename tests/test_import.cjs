// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(__dirname + '/../03_附回Zotero.js', 'utf8');
async function check(change, expectImports) {
  let imports = 0;
  const row = {status:'verified',libraryID:1,itemID:123,itemKey:'ABCDEFGH',doi:'10.1234/test',title:'Test paper',file:'downloads/1_ABCDEFGH.pdf'};
  Object.assign(row, change.row);
  const item = {id:change.itemID??123,libraryID:1,deleted:!!change.deleted,isRegularItem:()=>true,getField:f=>f==='DOI'?(change.doi ?? '10.1234/test'):f==='url'?(change.url||''):(change.title??'Test paper'),getAttachments:()=>change.existing?[1]:[]};
  const Zotero = {
    Items:{getByLibraryAndKey:()=>change.missing?null:item,getAsync:async()=>({deleted:false,attachmentContentType:'application/pdf',fileExists:async()=>true})},
    Libraries:{get:()=>({editable:!change.readonly,filesEditable:true})},
    File:{getContentsAsync:async p=>p.endsWith('.json')?JSON.stringify({records:{x:row}}):(change.html?'<html':'%PDF-'),putContentsAsync:async()=>{},createDirectoryIfMissingAsync:async()=>{}},
    Attachments:{importFromFile:async args=>{assert.equal(args.parentItemID,123);imports++;}}
  };
  await vm.runInNewContext('(async()=>{'+source+'})()', {Zotero});
  assert.equal(imports,expectImports);
}
(async()=>{
  await check({},1);
  await check({existing:true},0);
  await check({doi:'10.1234/wrong'},1);
  await check({title:'Edited title'},1);
  await check({itemID:999},0);
  await check({deleted:true},0);
  await check({missing:true},0);
  await check({readonly:true},0);
  await check({row:{file:'../wrong.pdf'}},0);
  await check({row:{status:'needs_review'}},0);
  await check({html:true},0);
  await check({doi:'',url:'https://arxiv.org/abs/2301.12345',row:{doi:'',url:'https://arxiv.org/abs/2301.12345',verificationMethod:'arxiv_title'}},1);
  await check({doi:'',url:'https://arxiv.org/abs/2301.12345',row:{doi:'',url:'https://arxiv.org/abs/2301.12345'}},1);
  await check({doi:'',url:'https://arxiv.org/abs/2301.12346',row:{doi:'',url:'https://arxiv.org/abs/2301.12345',verificationMethod:'arxiv_title'}},1);
  console.log('14 importer checks passed: mapping, metadata edits, missing/deleted items, duplicate PDF and invalid file protection');
})().catch(e=>{console.error(e);process.exitCode=1;});
