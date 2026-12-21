// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
// JMIR article pages (checked live 2026-12-21 on www.jmir.org and
// publichealth.jmir.org) have no citation_pdf_url; the full text is the
// "Download PDF" link <article URL>/PDF, served inline as application/pdf.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const catalog=require('../extension/platforms.js'),D=require('../extension/core.js');
const probe=fs.readFileSync('extension/page_probe.js','utf8');
const manifest=JSON.parse(fs.readFileSync('extension/manifest.json','utf8'));
const title='Machine Learning Algorithms for the Prediction of Dengue Epidemics in Martinique';
const doi='10.2196/99618',page='https://publichealth.jmir.org/2026/1/e99618';
function inspect(url,links){
 const nodes=Object.entries({citation_title:title,citation_doi:doi}).map(([n,c])=>({content:c,getAttribute:k=>k==='name'?n:null}));
 const anchors=links.map(href=>({href,textContent:'Download PDF'}));
 const pick=sel=>anchors.filter(a=>sel.split(',').some(s=>{const m=s.match(/a\[href([$*^]?)="([^"]+)"\]/);if(!m)return false;
  return m[1]==='$'?a.href.endsWith(m[2]):m[1]==='*'?a.href.includes(m[2]):m[1]==='^'?a.href.startsWith(m[2]):a.href===m[2];}));
 const doc={body:{innerText:'Abstract'},querySelector:()=>null,querySelectorAll:s=>s==='meta'?nodes:s==='script'?[]:s==='a[href*="doi.org/"]'?[]:pick(s)};
 const ctx=vm.createContext({document:doc,location:new URL(url),URL});vm.runInContext(probe,ctx);
 return ctx.probeArticle({doi,title,url},catalog);
}
const rule=catalog.find(p=>p.id==='JMIR');
assert(rule,'JMIR is in the platform list');
for(const host of ['publichealth.jmir.org','www.jmir.org','mhealth.jmir.org','jmir.org'])assert.equal(D.publisher(`https://${host}/2026/1/e1`),'JMIR',host);
assert(!D.publisher('https://jmir.org.evil.example/2026/1/e1'));
assert(manifest.host_permissions.includes('https://*.jmir.org/*'));
// A related article's PDF listed before this article's own link must be ignored.
const p=inspect(page,['https://publichealth.jmir.org/2025/1/e11111/PDF',page+'/PDF']);
assert.equal(p.kind,'ready',JSON.stringify(p));
assert.equal(p.pdf,page+'/PDF');
assert(D.matchesDownload({url:page+'/PDF'},p),'the browser download (or viewer address) of this PDF is accepted');
assert(!D.matchesDownload({url:'https://publichealth.jmir.org/2025/1/e11111/PDF'},p),'another article is rejected');
// The PDF route is still found when the page lists no link at all.
assert.equal(inspect(page+'/',[]).pdf,page+'/PDF');
console.log('JMIR: <article>/PDF found without citation_pdf_url, other articles\' PDFs ignored, download bound to this article.');
