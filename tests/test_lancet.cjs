// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
// Shapes copied from a live The Lancet Primary Care article (2026-12-21):
// citation_pdf_url is /pdfs/journals/<journal>/PII….pdf; the page also has
// /action/showPdf links and reference "linkout … cf=pdf" links to other papers.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const catalog=require('../extension/platforms.js'),D=require('../extension/core.js');
const probe=fs.readFileSync('extension/page_probe.js','utf8');
const manifest=JSON.parse(fs.readFileSync('extension/manifest.json','utf8'));
const title='Integration of a polygenic risk score to tailor colorectal cancer screening in general practice in Victoria, Australia (SCRIPT)';
const doi='10.1016/j.lanprc.2026.100237';
const page='https://www.thelancet.com/journals/lanprc/article/PIIS3050-5143(26)00133-0/fulltext';
const pdf='https://www.thelancet.com/pdfs/journals/lanprc/PIIS3050-5143(26)00133-0.pdf';
const links=['https://www.thelancet.com/action/showPdf?pii=S3050-5143%2826%2900133-0',
 'https://www.thelancet.com/servlet/linkout?suffix=e_1_5_1_2_3_2&dbid=4&doi=10.1016%2Fj.lanprc.2026.100237&key=10.1016%2FS2468-2667%2817%2930105-6&cf=pdf&site=lancet-site'];
function inspect(meta){
 const nodes=Object.entries({citation_title:title,citation_doi:doi,...meta}).map(([n,c])=>({content:c,getAttribute:k=>k==='name'?n:null}));
 const anchors=links.map(href=>({href,textContent:'Download PDF'}));
 const pick=sel=>anchors.filter(a=>sel.split(',').some(s=>{const m=s.match(/a\[href([$*]?)="([^"]+)"\]/);if(!m)return false;
  return m[1]==='$'?a.href.endsWith(m[2]):m[1]==='*'?a.href.includes(m[2]):a.href===m[2];}));
 const doc={body:{innerText:'Summary'},querySelector:()=>null,querySelectorAll:s=>s==='meta'?nodes:s==='script'?[]:s==='a[href*="doi.org/"]'?[]:pick(s)};
 const ctx=vm.createContext({document:doc,location:new URL(page),URL});vm.runInContext(probe,ctx);
 return ctx.probeArticle({doi,title,url:page},catalog);
}
assert(catalog.some(p=>p.id==='The Lancet'),'The Lancet is in the platform list');
assert.equal(D.publisher(page),'The Lancet');
assert(!D.publisher('https://www.thelancet.com.evil.example/x'));
assert(manifest.host_permissions.includes('https://www.thelancet.com/*'));
const p=inspect({citation_pdf_url:pdf});
assert.equal(p.kind,'ready',JSON.stringify(p));
assert.equal(p.pdf,pdf,'uses the article\'s own citation_pdf_url');
assert(D.matchesDownload({url:pdf},p));
assert(!D.matchesDownload({url:'https://www.thelancet.com/pdfs/journals/lanprc/PIIS3050-5143(26)00999-0.pdf'},p),'another article is rejected');
assert.equal(inspect({}).kind,'no_pdf','reference linkout and showPdf links are never taken as the full text');
console.log('The Lancet: citation_pdf_url used, reference linkouts ignored, download bound to this article.');
