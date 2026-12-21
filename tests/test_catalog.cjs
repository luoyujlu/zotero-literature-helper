// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const catalog=require('../extension/platforms.js'),D=require('../extension/core.js');
const probe=fs.readFileSync('extension/page_probe.js','utf8');
const manifest=JSON.parse(fs.readFileSync('extension/manifest.json','utf8'));
const title='Cross disciplinary research methods for reliable evidence';
function inspect(rule,{url,doi='10.1234/test',metadata={},record={},links=[],scripts=[]}={}){
 const host=rule.hosts[0].replace('*.','www.');url=url||`https://${host}/article/123`;
 const meta={citation_title:title,citation_doi:doi,...metadata};
 const nodes=Object.entries(meta).map(([name,content])=>({content,getAttribute:k=>k==='name'?name:null}));
 const doc={body:{innerText:'Article abstract'},querySelector:()=>null,querySelectorAll:s=>s==='meta'?nodes:s==='script'?scripts.map(textContent=>({textContent})):s==='a[href*="doi.org/"]'?[]:links};
 const context=vm.createContext({document:doc,location:new URL(url),URL});vm.runInContext(probe,context);
 return context.probeArticle({doi,title,url,...record},catalog);
}
for(const rule of catalog){
 for(const host of rule.hosts){const h=host.replace('*.','www.');assert.equal(D.publisher(`https://${h}/article`),rule.id);assert(!D.publisher(`https://${h}.evil.example/article`));assert(manifest.host_permissions.includes(`https://${host}/*`));}
 const host=rule.hosts[0].replace('*.','www.');const pdf=`https://${host}/content/main.pdf?article=123`;
 const p=inspect(rule,{metadata:{citation_pdf_url:pdf}});
 if(rule.family==='assisted'){assert.equal(p.kind,'assisted');continue;}
 assert.equal(p.kind,'ready',rule.id);assert.equal(p.publisher,rule.id);assert.equal(p.pdf,pdf);
 assert(D.matchesDownload({url:pdf},p));
 assert(!D.matchesDownload({url:pdf.replace('123','456'),referrer:pdf},p));
 assert(!D.matchesDownload({url:'https://evil.example/main.pdf',referrer:pdf},p));
 assert.equal(inspect(rule,{metadata:{citation_pdf_url:pdf,citation_doi:'10.1234/wrong'}}).kind,'identity_wait');
 assert.equal(inspect(rule,{metadata:{citation_pdf_url:pdf,citation_title:'Completely different topic'}}).kind,'identity_wait');
 const evil=inspect(rule,{metadata:{citation_pdf_url:'https://evil.example/file.pdf'}});
 assert(!evil.pdf||!evil.pdf.includes('evil.example'));
}
for(const name of ['Taylor & Francis','SAGE','ACM','APS','AIP','IOPscience','SIAM','ASME','ASCE','IWA Publishing','APA PsycNet','INFORMS','JSTOR','Project MUSE','CNKI 知网','万方'])assert(catalog.some(p=>p.id===name));
const arxiv=catalog.find(p=>p.id==='arXiv');
let p=inspect(arxiv,{doi:'',url:'https://arxiv.org/abs/2301.12345v2'});
assert.equal(p.pdf,'https://arxiv.org/pdf/2301.12345v2');assert.equal(p.identifier,'2301.12345v2');assert.equal(p.sourceKind,'preprint');
assert.equal(inspect(arxiv,{doi:'',url:'https://arxiv.org/abs/2301.12345v2',record:{url:'https://arxiv.org/abs/2301.12345v1'}}).kind,'identity_wait');
assert.equal(D.entry({url:'https://arxiv.org/pdf/2301.12345v2.pdf',doi:''}),'https://arxiv.org/abs/2301.12345v2');
assert.equal(D.prepare({records:[{libraryID:1,itemID:1,itemKey:'ABCDEFGH',title,doi:'',url:'https://arxiv.org/abs/2301.12345'}]}).records.length,1);
const acm=catalog.find(p=>p.id==='ACM');p=inspect(acm,{url:'https://dl.acm.org/doi/10.1234/test'});assert.equal(p.pdf,'https://dl.acm.org/doi/pdf/10.1234/test?download=true');
const ieee=catalog.find(p=>p.id==='IEEE Xplore');p=inspect(ieee,{url:'https://ieeexplore.ieee.org/document/12345',metadata:{citation_doi:'',citation_title:''},scripts:[`xplGlobal.document.metadata = ${JSON.stringify({doi:'10.1234/test',title})};`]});
assert.equal(p.kind,'ready');assert(D.matchesDownload({url:'https://ieeexplore.ieee.org/iel7/10/20/00012345.pdf?arnumber=12345'},p));assert(!D.matchesDownload({url:'https://ieeexplore.ieee.org/iel7/10/20/00012346.pdf?arnumber=12346'},p));
const pmc=catalog.find(p=>p.id==='PMC');p=inspect(pmc,{doi:'',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC123456/',metadata:{citation_pdf_url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC123456/pdf/article.pdf'}});assert.equal(p.identityEvidence,'pmcid');
const chinese='跨学科文献下载与身份核验研究';p=inspect(catalog.find(p=>p.id==='J-STAGE'),{record:{title:chinese},metadata:{citation_title:chinese,citation_pdf_url:'https://www.jstage.jst.go.jp/article/test/_pdf'}});assert.equal(p.kind,'ready');
assert(!manifest.host_permissions.includes('<all_urls>'));assert(!manifest.permissions.includes('cookies'));
console.log(`Catalog checks passed: ${catalog.length} additional platform groups, permissions, metadata identity, DOI-less arXiv/PMC, version mismatch, CJK title, IEEE gateway and unrelated-download rejection.`);
