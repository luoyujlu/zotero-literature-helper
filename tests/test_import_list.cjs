// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const assert=require('node:assert/strict'),fs=require('node:fs'),D=require('../extension/core.js');
const row={libraryID:1,itemID:1,itemKey:'ABCDEFGH',title:'Test article',doi:'10.1002/test',url:''};
let p=D.prepare({records:[row,{...row,itemID:2,itemKey:'BBBBBBBB',doi:''}]});
assert.equal(p.records.length,2);assert.equal(p.excluded.length,0);assert.equal(p.records[1].manualOnly,true);
p=D.prepare({records:[{...row,doi:'not-a-doi'}]});
assert.equal(p.records.length,1);assert.equal(p.records[0].manualOnly,true);
assert.throws(()=>D.prepare({records:[{...row,itemKey:'../bad'}]}));
assert.throws(()=>D.prepare({records:[row,row]}));
assert.throws(()=>D.prepare({manifest_version:3}));
assert.throws(()=>D.prepare({records:[null]}));
assert.throws(()=>D.prepare({records:[{...row,doi:'',itemKey:'../bad'}]}));
assert.equal(D.prepare({records:[{...row,doi:'',url:'https://unknown.example/article'}]}).records[0].manualOnly,true);
if(process.argv[2]){
 p=D.prepare(JSON.parse(fs.readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,'')));
 assert.equal(p.records.length,5);assert.equal(p.excluded.length,0);
 assert.equal(p.records.filter(r=>r.manualOnly).length,1);
 console.log('Provided test.json: all 5 retained; missing-DOI record available for manual PDF association.');
}
console.log('Manual-only list entries retained; invalid identities and duplicates remain rejected.');
