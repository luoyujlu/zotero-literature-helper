/* Executed in the article tab. No remote scripts, cookie access, or form submission. */
function probeArticle(record,catalog){
  const url=new URL(location.href);
  const hostMatches=(host,pattern)=>pattern.startsWith('*.')?(host===pattern.slice(2)||host.endsWith('.'+pattern.slice(2))):host===pattern;
  const rule=catalog.find(p=>p.hosts.some(h=>hostMatches(url.hostname,h)));
  if(!rule)return {kind:'unsupported'};
  if(rule.family==='assisted')return {kind:'assisted',publisher:rule.id,reason:'该平台需手动下载：请在文章页下载正文 PDF，再点“补录这篇的 PDF”选择该文件。'};
  const body=(document.body?.innerText||'').slice(0,20000);
  if(/verify you are human|checking your browser|just a moment|访问验证|安全验证|验证码/i.test(body)&&!document.querySelector('meta[name="citation_title"]'))return {kind:'verification'};
  const metas=[...document.querySelectorAll('meta')];
  const values=name=>metas.filter(m=>(m.getAttribute('name')||m.getAttribute('property')||'').toLowerCase()===name).map(m=>m.content);
  const first=(...names)=>names.flatMap(values).find(Boolean)||'';
  let embedded={};
  if(rule.family==='ieee'){
    for(const script of document.querySelectorAll('script')){
      const match=(script.textContent||'').match(/(?:xplGlobal|global)\.document\.metadata\s*=\s*(\{[\s\S]*?\})\s*;/);
      if(match){try{embedded=JSON.parse(match[1]);}catch(_){}break;}
    }
  }
  const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const doi=s=>String(s||'').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').replace(/^doi:\s*/i,'').toLowerCase();
  const observedTitle=first('citation_title','dc.title','dcterms.title','og:title')||embedded.title||document.querySelector('h1')?.textContent||'';
  const expected=normalize(record.title),pageTitle=normalize(observedTitle);
  const tokens=s=>new Set(String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]);
  const wanted=tokens(record.title),got=tokens(observedTitle);
  const titleOK=expected.length>=4&&(pageTitle===expected||pageTitle.includes(expected)||(!/[\u3400-\u9fff]/.test(record.title)&&[...wanted].filter(w=>got.has(w)).length/Math.max(1,wanted.size)>=.85));
  const pageDOIs=['citation_doi','dc.identifier','dc.identifier.doi','prism.doi'].flatMap(values).map(doi).filter(s=>/^10\.\d+\//.test(s));
  if(embedded.doi)pageDOIs.push(doi(embedded.doi));
  for(const a of document.querySelectorAll('a[href*="doi.org/"]'))pageDOIs.push(doi(a.href));
  const arxivID=s=>{try{return new URL(s).pathname.match(/^\/(?:abs|pdf|html)\/(.+?)(?:\.pdf)?\/?$/)?.[1]||'';}catch(_){return '';}};
  const pmcid=s=>String(s||'').match(/\bPMC\d+\b/i)?.[0]?.toUpperCase()||'';
  let identifier='',identityEvidence='';
  if(rule.family==='arxiv'){
    const want=arxivID(record.url),actual=arxivID(url.href);
    if(want&&actual&&(want===actual||(!/v\d+$/.test(want)&&want===actual.replace(/v\d+$/,'')))){identifier=actual;identityEvidence='arxiv';}
  }else if(rule.family==='pmc'||rule.id==='Europe PMC'){
    const want=pmcid(record.url),actual=pmcid(url.href);
    if(want&&want===actual){identifier=actual;identityEvidence='pmcid';}
  }
  if(record.doi){
    if(!pageDOIs.includes(doi(record.doi)))return {kind:'identity_wait',publisher:rule.id};
    identityEvidence='doi';
  }else if(!identityEvidence){
    try{const original=new URL(record.url);original.hash='';const here=new URL(url);here.hash='';if(original.href===here.href)identityEvidence='article_url';}catch(_){}
  }
  if(!titleOK||!identityEvidence)return {kind:'identity_wait',publisher:rule.id};
  const allowed=s=>{try{const u=new URL(s,url);return u.protocol==='https:'&&!u.username&&!u.password&&rule.hosts.some(h=>hostMatches(u.hostname,h));}catch(_){return false;}};
  const candidates=[];
  const add=(s,evidence)=>{if(!s||!allowed(s))return;const u=new URL(s,url);u.hash='';if(/supplement|supporting|\/suppl|\.caj(?:$|\?)/i.test(u.href))return;
    const linkDOI=decodeURIComponent(u.pathname).match(/\/(10\.\d{4,9}\/.+)$/)?.[1]?.replace(/\/pdf$/,'');
    if(record.doi&&linkDOI&&doi(linkDOI)!==doi(record.doi))return;
    candidates.push({href:u.href,evidence});};
  for(const s of values('citation_pdf_url'))add(s,'citation_pdf_url');
  const selectors={
    silverchair:'a[href*="/article-pdf/"],a[href*="/chapter-pdf/"]',
    doi:'a[href*="/doi/pdf/"],a[href*="/doi/epdf/"]',
    highwire:'a[href*=".full.pdf"],a[href*=".full.pdf+"]',
    ieee:'a[href*="stampPDF/getPDF.jsp"],a[href*="/stamp/stamp.jsp"]',
    metadata:'a[href$=".pdf"],a[href*=".pdf?"],a[type="application/pdf"]',
    aps:'a[href*="/pdf/"]',iop:'a[href$="/pdf"]',
    plos:'a[href*="article/file"],a[href*="type=printable"]',
    frontiers:'a[href$="/pdf"]',jstor:'a[href*="/stable/pdf/"]',muse:'a[href$="/pdf"]',
    jstage:'a[href*="/_pdf"]',jmir:'a[href$="/PDF"]',pmc:'a[href*="/pdf/"]',arxiv:'a[href*="/pdf/"]'
  };
  for(const a of document.querySelectorAll(selectors[rule.family]||selectors.metadata)){
    if(/supplement|supporting|附录|补充/i.test(a.textContent||''))continue;
    // JMIR pages also list related articles' PDFs: keep only this article's own.
    if(rule.family==='jmir'&&a.href!==url.origin+url.pathname.replace(/\/$/,'')+'/PDF')continue;
    add(a.href,'article_link');
  }
  // Only use deterministic publisher routes once article identity has passed.
  const d=doi(record.doi);
  if(rule.family==='doi'&&d)add(url.origin+'/doi/pdf/'+d+(rule.id==='ACM'?'?download=true':''),'doi_route');
  if(rule.family==='aps'&&d)add(url.origin+url.pathname.replace(/\/(?:abstract|full)\//,'/pdf/'),'doi_route');
  if(rule.family==='iop'&&d)add(url.origin+'/article/'+d+'/pdf','doi_route');
  if(rule.family==='arxiv'&&identifier)add(url.origin+'/pdf/'+identifier,'identifier_route');
  if(rule.family==='frontiers'&&d)add(url.origin+'/articles/'+d+'/pdf','doi_route');
  if(rule.family==='plos'&&d)add(url.origin+url.pathname.replace(/\/article(?:\/.*)?$/,'/article/file')+'?id='+encodeURIComponent(d)+'&type=printable','doi_route');
  if(rule.family==='ieee'){
    const number=url.pathname.match(/\/document\/(\d+)/)?.[1]||url.searchParams.get('arnumber');
    if(/^\d+$/.test(number||''))add(url.origin+'/stamp/stamp.jsp?tp=&arnumber='+number,'identifier_route');
  }
  if(rule.family==='jstor'&&/^\/stable\/[^/]+$/.test(url.pathname))add(url.origin+url.pathname.replace('/stable/','/stable/pdf/')+'.pdf','identifier_route');
  if(rule.family==='muse'&&/^\/article\/\d+$/.test(url.pathname))add(url.origin+url.pathname+'/pdf','identifier_route');
  if(rule.family==='jmir'&&/^\/\d{4}\/\d+\/e\d+\/?$/.test(url.pathname))add(url.origin+url.pathname.replace(/\/$/,'')+'/PDF','identifier_route');
  if(rule.family==='jstage'&&url.pathname.includes('/_article'))add(url.origin+url.pathname.replace('/_article','/_pdf'),'identifier_route');
  if(!candidates.length)return {kind:'no_pdf',publisher:rule.id};
  const selected=candidates[0];
  if(rule.family==='doi')selected.href=selected.href.replace('/doi/epdf/','/doi/pdf/');
  return {kind:'ready',publisher:rule.id,pdf:selected.href,doi:record.doi||'',identifier,identityEvidence,linkEvidence:selected.evidence,articleURL:url.href,sourceKind:['arxiv','highwire'].includes(rule.family)&&['arXiv','bioRxiv','medRxiv'].includes(rule.id)?'preprint':'article'};
}
if(typeof module!=='undefined')module.exports=probeArticle;
