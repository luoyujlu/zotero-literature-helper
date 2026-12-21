// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const D=require('../extension/core.js');
const source=fs.readFileSync('extension/panel.js','utf8');
const pageCode=source.slice(source.indexOf('function readPage('),source.indexOf('async function inspect('));
const title='Dynamic membrane filtration and cleaning performance';
const cases=[
 ['ScienceDirect','10.1016/j.test.2024.001','https://www.sciencedirect.com/science/article/pii/S123','https://www.sciencedirect.com/science/article/pii/S123/pdfft?download=true'],
 ['ACS','10.1021/acs.est.4c00123','https://pubs.acs.org/doi/10.1021/acs.est.4c00123','https://pubs.acs.org/doi/pdf/10.1021/acs.est.4c00123'],
 ['Wiley','10.1002/apj.2453','https://onlinelibrary.wiley.com/doi/10.1002/apj.2453','https://onlinelibrary.wiley.com/doi/pdfdirect/10.1002/apj.2453'],
 ['Wiley','10.1002/adma.202400001','https://advanced.onlinelibrary.wiley.com/doi/10.1002/adma.202400001','https://advanced.onlinelibrary.wiley.com/doi/pdfdirect/10.1002/adma.202400001'],
 ['Nature','10.1038/s41586-024-00001-1','https://www.nature.com/articles/s41586-024-00001-1','https://www.nature.com/articles/s41586-024-00001-1.pdf'],
 ['Springer','10.1007/s00001-024-00001-1','https://link.springer.com/article/10.1007/s00001-024-00001-1','https://link.springer.com/content/pdf/10.1007/s00001-024-00001-1.pdf'],
 ['Springer','10.1007/s00001-024-00001-1','https://link.springernature.com/article/10.1007/s00001-024-00001-1','https://link.springernature.com/content/pdf/10.1007/s00001-024-00001-1.pdf'],
 ['RSC','10.1039/d4ew00001a','https://pubs.rsc.org/en/content/articlelanding/2024/ew/d4ew00001a','https://pubs.rsc.org/en/content/articlepdf/2024/ew/d4ew00001a'],
 ['MDPI','10.3390/membranes12020214','https://www.mdpi.com/2077-0375/12/2/214','https://www.mdpi.com/2077-0375/12/2/214/pdf']
];
function read(c,overrides={},links=[]){
 const meta={citation_doi:c[1],citation_title:title,...overrides};
 const nodes=Object.entries(meta).map(([name,content])=>({content,getAttribute:n=>n==='name'?name:null}));
 const document={body:{innerText:'Article abstract'},querySelectorAll:s=>s==='meta'?nodes:s==='a[href*="/article-pdf/"]'?links:[],querySelector:()=>null};
 const ctx=vm.createContext({document,location:new URL(c[2]),URL});
 vm.runInContext(pageCode,ctx);
 return ctx.readPage(c[1],title);
}

// RSC migrated-page fixtures: synthetic PDF paths, not a live download claim.
const rsc=['RSC','10.1039/d0ew01027h','https://pubs.rsc.org/ew/article/7/5/870/686369/Enhancing-the-performance-of-a-microbial','https://pubs.rsc.org/ew/article-pdf/7/5/870/123456/d0ew01027h.pdf'];
for(const page of [read(rsc,{citation_pdf_url:rsc[3]}),read(rsc,{},[{href:rsc[3],textContent:'Download PDF'}])]){
 assert.equal(page.kind,'ready');assert.equal(page.pdf,rsc[3]);
 assert(D.matchesDownload({url:rsc[3]},page));
 assert(!D.matchesDownload({url:rsc[3].replace('d0ew01027h.pdf','wrong.pdf')},page));
 assert(!D.matchesDownload({url:rsc[3]+'?other=1'},page));
 assert(!D.matchesDownload({url:rsc[3]}, {...page,identityEvidence:undefined}));
 assert(!D.matchesDownload({url:rsc[3]}, {...page,linkEvidence:undefined}));
 assert(!D.matchesDownload({url:rsc[3]}, {...page,doi:'10.1021/other'}));
}
assert.equal(read(rsc).kind,'no_pdf');
assert.equal(read(rsc,{citation_pdf_url:'https://evil.example/article-pdf/test.pdf'}).kind,'no_pdf');
assert.equal(read(rsc,{citation_pdf_url:rsc[3].replace('.pdf','-supplement.pdf')}).kind,'no_pdf');
assert.equal(read(rsc,{citation_doi:'10.1039/other',citation_pdf_url:rsc[3]}).kind,'identity_wait');
assert.equal(read(rsc,{},[{href:rsc[3].replace('.pdf','-supplement.pdf'),textContent:'Supporting information'},{href:rsc[3],textContent:'PDF'}]).pdf,rsc[3]);
for(const c of cases){
 const page=read(c);assert.equal(page.kind,'ready');assert.equal(page.publisher,c[0]);assert.equal(page.pdf,c[3]);
 assert(D.matchesDownload({url:c[3]},page));
 assert(!D.matchesDownload({url:'https://evil.example/file.pdf',referrer:c[3]},page));
 assert(!D.matchesDownload({url:c[3].replace(/(?:\?.*)?$/,'WRONG'),referrer:c[3]},page));
 assert.equal(read(c,{citation_doi:'10.9999/wrong'}).kind,'identity_wait');
 assert.equal(read(c,{citation_title:'Unrelated article about plants'}).kind,'identity_wait');
}
assert.equal(read(cases[2],{citation_pdf_url:cases[3][3]}).publisher,'Wiley');
assert(!D.matchesDownload({url:read(cases[2],{citation_pdf_url:cases[3][3]}).pdf},read(cases[2])));
assert.equal(read(cases[2],{citation_pdf_url:'https://onlinelibrary.wiley.com/doi/epdf/10.1002/apj.2453'}).pdf,cases[2][3]);
assert.equal(read(cases[1],{citation_pdf_url:'https://pubs.acs.org/doi/epdf/10.1021/acs.est.4c00123'}).pdf,cases[1][3]);
assert(D.matchesDownload({url:'https://link.springer.com/content/pdf/10.1007%2Fs00001-024-00001-1.pdf'},read(cases[5])));
assert(!D.allowedPDF('https://pubs.acs.org.evil.example/doi/pdf/10.1021/test'));
assert(!D.allowedPDF('https://user:pass@pubs.rsc.org/file.pdf'));
assert(!D.matchesDownload({url:'https://www.nature.com/articles/s41586-024-00001-1.pdf.extra'},read(cases[4])));
assert(!D.matchesDownload({url:'https://pubs.rsc.org/en/content/articlepdf/2024/ew/d4ew00001ab'},read(cases[7])));
const mdpi=cases[8],cdn='https://mdpi-res.com/d_attachment/membranes/membranes-12-00214/article_deploy/membranes-12-00214.pdf';
const cdnPage=read(mdpi,{citation_pdf_url:cdn});
assert(D.matchesDownload({url:cdn+'?version=123'},cdnPage));
assert(!D.matchesDownload({url:cdn.replace('article_deploy','supplementary')},cdnPage));
assert(!D.matchesDownload({url:cdn.replace(/00214/g,'00215'),referrer:mdpi[2]},cdnPage));
assert(!D.matchesDownload({url:cdn.replace('mdpi-res.com','evil.example')},cdnPage));
assert.equal(read(mdpi,{citation_pdf_url:mdpi[3].replace('/214/','/215/')}).kind,'no_pdf');
assert(!D.matchesDownload({url:mdpi[3]}, {...read(mdpi),doi:'10.3390/another',pdf:undefined}));
assert.equal(D.entry({doi:mdpi[1],url:mdpi[3]+'?version=123'}),mdpi[2]);
assert.equal(D.entry({doi:mdpi[1],url:cdn}),'https://doi.org/'+mdpi[1]);
assert(!D.allowedPDF('https://mdpi.com.evil.example/file.pdf'));
console.log('Publisher checks passed: 7 platforms; DOI/title rejection; PDF routes; MDPI CDN binding; encoded DOI; unrelated/supplementary URL rejection.');

// Fixtures for ACS's article/article-pdf layout; URLs below are synthetic PDF fixtures.
for(const [doi,article,pdf] of [
 ['10.1021/es025789n','https://pubs.acs.org/esthag/article/36/23/5245/3707454/Characteristics-of-a-Self-Forming-Dynamic-Membrane','https://pubs.acs.org/esthag/article-pdf/36/23/5245/123/test.pdf'],
 ['10.1021/acsestengg.1c00394','https://pubs.acs.org/aeecco/article/2/5/842/387031/Recirculating-Anaerobic-Dynamic-Membrane','https://pubs.acs.org/aeecco/article-pdf/2/5/842/456/test.pdf']]){
 const c=['ACS',doi,article,pdf];const page=read(c,{citation_pdf_url:pdf});
 assert.equal(page.kind,'ready');assert.equal(page.pdf,pdf);assert(D.matchesDownload({url:pdf},page));
 assert(!D.matchesDownload({url:pdf.replace('test.pdf','wrong.pdf')},page));
 assert(!D.matchesDownload({url:pdf}, {...page,linkEvidence:undefined}));
 assert.equal(read(c).kind,'no_pdf');
 assert.equal(read(c,{citation_pdf_url:'https://evil.example/test.pdf'}).kind,'no_pdf');
 assert.equal(read(c,{citation_pdf_url:pdf.replace('test.pdf','supplement.pdf')}).kind,'no_pdf');
}
