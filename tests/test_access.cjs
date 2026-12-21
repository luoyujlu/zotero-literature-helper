// Tests run from the repository root, wherever they are started from.
process.chdir(require('node:path').join(__dirname, '..'));
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('extension/panel.js','utf8');
const code=src.slice(src.indexOf('function readAccessState('),src.indexOf('async function inspectAccess('));
const cambridge='https://www.cambridge.org/core/journals/psychological-medicine/article/abs/longitudinal-study-on-psychosocial-causes-and-consequences-of-internet-gaming-disorder-in-adolescence/2E4A26F452AF2C1FD31EAEF4E7ACCC60';
const sciencedirect='https://www.sciencedirect.com/science/article/abs/pii/S0376738820307754';
function read({url=cambridge,text='',body=text,buttons=[],loading=false,pdf=false,password=false,metadata=true}={}){
 const controls=buttons.map(b=>typeof b==='string'?{innerText:b,getAttribute:()=>null,getClientRects:()=>[1]}:b);
 const document={readyState:loading?'loading':'complete',contentType:pdf?'application/pdf':'text/html',title:'Article',body:{innerText:body},
  querySelector:s=>s==='main'?{innerText:text}:s.includes('password')?(password?{}:null):s.includes('citation_title')?(metadata?{}:null):null,
  querySelectorAll:()=>controls};
 const ctx=vm.createContext({document,location:new URL(url)});vm.runInContext(code,ctx);return ctx.readAccessState();
}
assert.equal(read({text:'Article contents Abstract References Get access',buttons:['Get access']}).kind,'no_access');
assert.equal(read({url:sciencedirect,text:'Abstract Access through your organization Purchase PDF',buttons:['Access through your organization','Purchase PDF']}).kind,'no_access');
assert.equal(read({text:'You do not have access to this article',buttons:['PDF']}).kind,'no_access');
assert.equal(read({text:'Your institution does not have access to this content'}).kind,'no_access');
assert.equal(read({text:'Get access',buttons:['Get access','PDF']}).kind,'unknown');
assert.equal(read({text:'You have full access to this article',buttons:['Get access','Download PDF']}).kind,'available');
assert.equal(read({url:sciencedirect,text:'Abstract',buttons:['Purchase PDF','View PDF','Access through your organization']}).kind,'unknown');
assert.equal(read({text:'Subscribe to our newsletter. Open access publishing. Sign in',buttons:['Subscribe','Sign in']}).kind,'unknown');
assert.equal(read({text:'Abstract',body:'Abstract Footer: You do not have access to this article'}).kind,'unknown');
assert.equal(read({text:'Abstract',buttons:[{innerText:'Get access',hidden:true}]}).kind,'unknown');
assert.equal(read({text:'Verify you are human. You do not have access to this article'}).kind,'verification');
assert.equal(read({text:'403 Forbidden Access denied'}).kind,'verification');
assert.equal(read({text:'Too many requests',buttons:['Get access']}).kind,'rate_limited');
// Full-text article whose science says "rate limiting" / "access denied" / "just a moment" (ACS es5025405 false alarm).
const science='Results and discussion. '.repeat(150)+'If the heterogeneous RCS generation is rate limiting, then the formation rates differ. Access denied to the electrode surface. Just a moment of reflection.';
assert.notEqual(read({url:'https://pubs.acs.org/doi/10.1021/es5025405',text:science,buttons:['PDF']}).kind,'rate_limited');
assert.notEqual(read({url:'https://pubs.acs.org/doi/10.1021/es5025405',text:science,buttons:['PDF']}).kind,'verification');
// Same wording on a short page without article metadata is still a block page.
assert.equal(read({text:'Rate limit exceeded. Please try again later.',metadata:false}).kind,'rate_limited');
assert.equal(read({text:'请求过于频繁，请稍后再试',metadata:false}).kind,'rate_limited');
assert.equal(read({text:'Just a moment...',metadata:false}).kind,'verification');
// A bare scientific "rate limited" on a short page is no longer enough.
assert.notEqual(read({text:'The reaction is rate limited by diffusion.',metadata:false}).kind,'rate_limited');
assert.equal(read({text:'Sign in',password:true,metadata:false}).kind,'login_required');
assert.equal(read({text:'You do not have access to this article',loading:true}).kind,'loading');
assert.equal(read({text:'Get access',pdf:true}).kind,'pdf_viewer');
const subscriptionBanner='Example University of Science is subscribed to this content. Sign in to access it.';
const institutionButtons=['Access through Example University ...','Purchase PDF','Access through another organization'];
assert.equal(read({url:sciencedirect,text:'Low-Cost Membranes for Use in a Submerged MBR Article preview',body:subscriptionBanner,buttons:institutionButtons}).kind,'institution_login');
assert.equal(read({url:sciencedirect,text:'Article preview',buttons:institutionButtons}).kind,'no_access');
assert.equal(read({url:sciencedirect,text:'Article preview',buttons:['Access through another organization','Purchase PDF']}).kind,'no_access');
assert.equal(read({url:sciencedirect,text:'Full article',body:subscriptionBanner,buttons:[...institutionButtons,'View PDF']}).kind,'unknown');
assert.equal(read({url:sciencedirect,text:'Article',buttons:['Access through Example University ...']}).kind,'unknown');
const hosts=['pubs.acs.org','onlinelibrary.wiley.com','www.nature.com','link.springernature.com','pubs.rsc.org','www.tandfonline.com','journals.sagepub.com','academic.oup.com','ieeexplore.ieee.org','dl.acm.org','journals.aps.org','pubs.aip.org','iopscience.iop.org','ascelibrary.org','iwaponline.com','psycnet.apa.org','www.jstor.org'];
for(const host of hosts){
 const url='https://'+host+'/article/test';
 assert.equal(read({url,text:'You do not have access to this article'}).kind,'no_access',host);
 assert.equal(read({url,text:'Access options',buttons:['Log in via an institution','Buy now']}).kind,'no_access',host);
 assert.equal(read({url,text:'Article',buttons:['Get access','Purchase this article']}).kind,'no_access',host);
 assert.equal(read({url,text:'This article requires a subscription'}).kind,'no_access',host);
 assert.equal(read({url,text:'Article',buttons:['Get access','Purchase this article','PDF']}).kind,'unknown',host);
}
console.log('106 access checks passed, including the user-provided institution login banner outside main, named institution buttons, alternate-organization access and accessible PDF exception.');

const blockText='There was a problem providing the content you requested Reference number: abc CPE0002';
assert.equal(read({url:sciencedirect,text:blockText}).kind,'site_blocked');
assert.equal(read({url:sciencedirect+'/pdfft',text:blockText}).kind,'site_blocked');
assert.equal(read({text:blockText}).kind,'unknown');

const taylor='https://www.tandfonline.com/doi/abs/10.1080/01496395.2013.804840';
assert.equal(read({url:taylor,text:'Access options Log in Purchase this article',buttons:['Get access','Purchase this article']}).kind,'no_access');
assert.equal(read({url:taylor,text:'Access options Purchase access',buttons:['Purchase access']}).kind,'no_access');
assert.equal(read({url:taylor,text:'Access options Purchase access',buttons:['Purchase access','Download PDF']}).kind,'unknown');
assert.equal(read({url:taylor,text:'Article abstract',buttons:[]}).kind,'unknown');
