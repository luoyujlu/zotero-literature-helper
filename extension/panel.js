const $=id=>document.getElementById(id);
let queue=[], results={}, excluded=[], running=false, stopped=false, choice='', activeDownload=null;
let currentBatch={startedAt:null,keys:[]};
// Two papers start at least this many seconds apart, to stay well below publisher rate limits.
// 30 s is the recommended pace and the default; the user may choose a shorter one.
const RECOMMENDED_INTERVAL_SECONDS=30;
let intervalSeconds=RECOMMENDED_INTERVAL_SECONDS;
const validInterval=n=>Number.isSafeInteger(n)&&n>=0&&n<=86400;
const intervalHint='每篇间隔请输入 0–86400 的整数秒。';
const intervalWarning=n=>n<RECOMMENDED_INTERVAL_SECONDS?`每篇间隔 ${n} 秒，低于建议的 ${RECOMMENDED_INTERVAL_SECONDS} 秒，更容易触发数据库的访问限制。`:'';
// Each round requests at most this many papers from any one platform.
const PLATFORM_RECOMMENDED=15;
// Set when a site signals it is limiting access; the round ends so no further requests are made.
let haltReason='';
// manualFile is set by the补录 panel (manual_repair.js) while the queue waits on the current paper.
let manualWaiting=false,manualFile=null;
let activeItemKey=null,skipRequested=false;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let userWaitSeconds=180;
const labels={downloaded:'已下载，待核验',needs_user:'等待你处理',interrupted:'已停止',skipped:'已跳过',error:'出错'};
// One summary bucket per paper, shared by the summary line and the未下载 CSV.
const buckets={downloaded:'已下载',no_access:'无权限',blocked:'被网站拦截',manual:'需手动处理',pending:'未开始'};
function bucket(r){
  const result=results[DMBR.key(r)];
  if(result?.status==='downloaded')return 'downloaded';
  if(['no_access','institution_login'].includes(result?.skipReason))return 'no_access';
  if(['site_blocked','rate_limited'].includes(result?.skipReason))return 'blocked';
  if(!result&&!r.manualOnly)return 'pending';
  return 'manual';
}
async function save(){await chrome.storage.local.set({queue,results,excluded,currentBatch});render();}
function render(){
  $('loaded').textContent=queue.length?`已载入 ${queue.length} 篇。`:'';
  $('warnings').textContent=excluded.length?'旧版未保留以下论文的完整编号，请重新加载原论文清单后补录 PDF：\n'+excluded.map(r=>`${r.reason}：${r.title}`).join('\n'):'';
  const counts={};for(const r of queue){const b=bucket(r);counts[b]=(counts[b]||0)+1;}
  $('summary').textContent=queue.length?`共 ${queue.length} 篇：`+Object.keys(buckets).filter(b=>counts[b]).map(b=>`${buckets[b]} ${counts[b]}`).join(' · '):'';
  $('rows').replaceChildren();
  for(const r of queue){
    const tr=document.createElement('tr');const result=results[DMBR.key(r)];
    for(const v of [r.title,(labels[result?.status]||(r.manualOnly?'需手动下载':'未开始'))+(result?.detail?'：'+result.detail:'')]){const td=document.createElement('td');td.textContent=v;tr.append(td);}
    const action=document.createElement('td');
    if(result?.status!=='downloaded'){
      const button=document.createElement('button');button.textContent='补录 PDF';
      button.onclick=()=>globalThis.openManualRepair?.(DMBR.key(r));action.append(button);
    }
    tr.append(action);$('rows').append(tr);
  }
}
function showCurrentPaper(r,index,total){
  $('current-paper').hidden=false;
  // A lower bound: the remaining papers can start no sooner than one interval apart.
  const minutes=Math.ceil((total-index-1)*intervalSeconds/60);
  $('current-paper-label').textContent=`当前论文 · ${index+1}/${total}`+(minutes?` · 本批预计至少还需 ${minutes} 分钟`:'');
  $('current-paper-title').textContent=r.title;
  $('current-paper-doi').textContent=r.doi?'DOI：'+r.doi:'DOI：未提供';
  const href=DMBR.entry(r);
  $('current-paper-link').href=href;
  $('current-paper-link').textContent='打开论文网页';
}
function status(s){$('status').textContent=s;}
// A page that never finishes loading must not hold the queue inside executeScript.
function boundedRead(operation, timeout=10000){
  return new Promise((resolve,reject)=>{
    let settled=false;const deadline=Date.now()+timeout;
    const finish=(fn,value)=>{if(!settled){settled=true;fn(value);}};
    Promise.resolve().then(operation).then(v=>finish(resolve,v),e=>finish(reject,e));
    const tick=()=>{
      if(settled)return;
      if(skipRequested||stopped)return finish(reject,Error(skipRequested?'user_skipped':'stopped'));
      if(Date.now()>=deadline)return finish(reject,Error('page_read_timeout'));
      setTimeout(tick,250);
    };
    Promise.resolve().then(()=>Promise.resolve().then(tick));
  });
}
function readAccessState(){
  // Runs inside the publisher tab; inspect visible UI, not hidden account data.
  if(document.contentType==='application/pdf')return {kind:'pdf_viewer'};
  if(document.readyState==='loading')return {kind:'loading'};
  const host=location.hostname;
  const visible=node=>!!node&&!node.hidden&&node.getAttribute?.('aria-hidden')!=='true'&&(!node.getClientRects||node.getClientRects().length>0);
  const scope=document.querySelector('main')||document.body;
  const text=(scope?.innerText||'').slice(0,50000).replace(/\s+/g,' ').toLowerCase();
  const allText=(document.body?.innerText||'').slice(0,50000).replace(/\s+/g,' ').toLowerCase();
  const title=String(document.title||'').toLowerCase();
  if((host==='sciencedirect.com'||host.endsWith('.sciencedirect.com')||host.endsWith('.sciencedirectassets.com'))&&/there was a problem providing the content (?:you requested)?/.test(allText)&&/cpe0002|reference number/.test(allText))return {kind:'site_blocked',reason:'ScienceDirect 暂时封锁当前网络访问'};
  // Challenge and rate-limit pages are short and carry no article metadata. A
  // full-text article page can itself say "rate limiting" or "access denied"
  // in its science, so on such pages only the tab title counts as evidence.
  const articlePage=!!document.querySelector('meta[name="citation_title"]');
  const challengeText=(articlePage&&allText.length>3000)?title:allText+' '+title;
  if(/verify (?:that )?you are human|verifying you are human|are you a robot|checking your browser|just a moment|安全验证|人机验证|验证码/.test(challengeText))return {kind:'verification'};
  if(/too many requests|rate limit exceeded|you (?:have|'ve) been rate[- ]limited|\b429\b.*(?:too many|rate)|请求过于频繁|访问过于频繁|访问频率过高/.test(challengeText))return {kind:'rate_limited'};
  const controls=[...document.querySelectorAll('a,button')].filter(visible);
  const controlText=n=>String(n.innerText||n.textContent||'').replace(/\s+/g,' ').trim().toLowerCase();
  const usable=n=>!n.disabled&&n.getAttribute?.('aria-disabled')!=='true';
  const hasPDF=controls.some(n=>usable(n)&&/^(?:download|view|read|open|full[- ]?text)?\s*(?:article\s+)?pdf(?:\s*\([^)]*\))?$/.test(controlText(n)));
  const hasAccess=/you (?:have|currently have) (?:full )?access (?:to|through)|access (?:provided|granted) by/.test(text);
  if(hasAccess&&hasPDF)return {kind:'available'};
  // Institution entitlement banners can be outside <main>. The institution
  // may subscribe even though this browser session has not authenticated.
  if(!hasPDF&&/is subscribed to this content/.test(allText)&&/sign in to access (?:it|this (?:article|content))/.test(allText)){
    return {kind:'institution_login',reason:'页面提示学校已订阅，但当前需要机构登录；已跳过，可登录后重试'};
  }
  // Explicit article-level denials are stronger than an advertised PDF button.
  if(/(?:you|your institution|your organization|your organisation) (?:do not|don't|does not|doesn't) (?:currently )?have access to (?:this|the requested) (?:article|content|publication|document|full text)|(?:this|the requested) (?:article|content|document) is not (?:included|covered) (?:in|by) your subscription|your (?:institution|organization|organisation) (?:has not|hasn't) subscribed to this|you are not (?:currently )?(?:authorized|authorised|entitled) to access (?:this|the requested)|您(?:当前|目前)?(?:没有|无权)(?:访问|获取|下载)(?:本文|该文|此文|本篇)/.test(text)){
    return {kind:'no_access',reason:'页面明确提示当前无全文访问权限'};
  }
  if(/(?:access to )?this (?:article|content|document) requires (?:a |an active )?subscription|this (?:article|content) is (?:only )?available (?:only )?to subscribers|your (?:current )?subscription does not (?:include|cover) this|您(?:所在机构)?(?:尚未|未)(?:订阅|购买)(?:本文|该文|此文|本篇)/.test(text))return {kind:'no_access',reason:'页面提示该全文需要订阅或购买'};
  // Generic footer words such as Subscribe or Sign in are not paywall evidence.
  const getAccess=controls.some(n=>/^(?:get access|purchase (?:this )?(?:article|pdf)|buy (?:this )?article|rent (?:this )?article)$/.test(controlText(n)));
  const taylor=host==='www.tandfonline.com'||host==='tandfonline.com';
  const purchaseAccess=controls.some(n=>/^(?:purchase|buy) (?:access|options)|^purchase this article$/.test(controlText(n)));
  if(taylor&&!hasPDF&&(getAccess||purchaseAccess)&&/access options|purchase|buy|institutional access|access through|log in/.test(text))return {kind:'no_access',reason:'Taylor & Francis 页面提供获取权限或购买入口，未显示可用 PDF'};
  const cambridge=(host==='www.cambridge.org'||host==='resolve.cambridge.org')&&/\/core\//.test(location.pathname);
  if(cambridge&&getAccess&&!hasPDF)return {kind:'no_access',reason:'Cambridge 页面仅提供 Get access／购买入口，未显示可用 PDF'};
  const purchase=controls.some(n=>/^(?:purchase|buy|rent) (?:this )?(?:article|pdf|access)(?:\s|$)|^buy now$|^rent or buy$/.test(controlText(n)));
  const institutionAccess=controls.some(n=>/^(?:access|sign in|log in|login) (?:through|via|with) (?:your |an? |another )?(?:institution|organization|organisation)|^institutional (?:access|login|log in)$|^access through .*(?:university|college|institute|institution|organization|organisation|academy|library|school)/.test(controlText(n)));
  if((purchase&&institutionAccess&&!hasPDF)||
     (purchase&&!hasPDF&&/subscription required|subscribe to access|access through your institution|access options|purchase options/.test(text))){
    return {kind:'no_access',reason:'页面仅提供购买或机构访问入口，当前未取得全文权限'};
  }
  if(articlePage&&!hasPDF&&purchase&&getAccess)return {kind:'no_access',reason:'文章页仅显示获取权限与付费入口，未显示可用 PDF'};
  if((document.querySelector('input[type="password"]')||/\/(?:login|signin|sign-in)(?:\/|$)/i.test(location.pathname))&&!document.querySelector('meta[name="citation_title"]'))return {kind:'login_required'};
  // A bare 403 can be anti-bot protection; never label it as lack of subscription.
  if(/access denied|403 forbidden/.test(challengeText))return {kind:'verification'};
  return {kind:'unknown'};
}
async function inspectAccess(tab){
  try{return (await boundedRead(()=>chrome.scripting.executeScript({target:{tabId:tab.id},func:readAccessState})))[0]?.result||{kind:'loading'};}
  catch(_){return {kind:'loading'};}
}
function readPage(expectedDOI,expectedTitle){
  // Self-contained because Chrome serializes this function into the article tab.
  // Read public article metadata only; never cookies or challenge frames.
  const host=location.hostname;
  const publisher=host==='www.sciencedirect.com'?'ScienceDirect':host==='pubs.acs.org'?'ACS':
    (host==='onlinelibrary.wiley.com'||host.endsWith('.onlinelibrary.wiley.com'))?'Wiley':
    host==='www.nature.com'?'Nature':['link.springer.com','link.springernature.com'].includes(host)?'Springer':host==='pubs.rsc.org'?'RSC':['www.mdpi.com','mdpi.com'].includes(host)?'MDPI':null;
  if(!publisher)return {kind:'unsupported'};
  const text=(document.body?.innerText||'').slice(0,15000).toLowerCase();
  const fullArticle=!!document.querySelector('meta[name="citation_title"]')&&text.length>3000;
  if(!fullArticle&&/are you a robot|verify you are human|verifying you are human|access denied|checking your browser/.test(text)) return {kind:'verification'};
  const normal=s=>String(s||'').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').replace(/^doi:\s*/i,'').toLowerCase();
  const metas=[...document.querySelectorAll('meta')];
  const metaValue=name=>metas.find(m=>(m.getAttribute('name')||m.getAttribute('property')||'').toLowerCase()===name)?.content;
  const doiOK=['citation_doi','dc.identifier','dc.identifier.doi','prism.doi'].some(n=>normal(metaValue(n))===expectedDOI)||[...document.querySelectorAll('a[href*="doi.org/"]')].some(a=>normal(a.href)===expectedDOI);
  const title=metaValue('citation_title')||metaValue('dc.title')||document.querySelector('h1')?.textContent||'';
  const words=s=>new Set(s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]);
  const want=words(expectedTitle), got=words(title);
  const score=[...want].filter(w=>got.has(w)).length/Math.max(1,want.size);
  if(!doiOK||score<.75)return {kind:'identity_wait',reason:!doiOK?'网页尚未提供与清单一致的 DOI，无法确认当前论文':'网页标题与清单尚未匹配，暂未自动下载',pageURL:location.href};
  const metaPDF=metaValue('citation_pdf_url');
  const selectors={ScienceDirect:'a[href*="/pdfft"]',ACS:'a[href*="/article-pdf/"],a[href*="/doi/pdf/"],a[href*="/doi/epdf/"]',Wiley:'a[href*="/doi/pdfdirect/"],a[href*="/doi/pdf/"],a[href*="/doi/epdf/"]',Nature:'a[data-track-action="download pdf"],a[href$=".pdf"]',Springer:'a[href*="/content/pdf/"]',RSC:'a[href*="/article-pdf/"],a[href*="/content/articlepdf/"]'};
  selectors.MDPI='a[href*="/pdf"],a[href*="/article_deploy/"]';
  const anchor=document.querySelector(selectors[publisher]);
  let pdf=metaPDF||anchor?.href;
  if(publisher==='ACS'||publisher==='RSC'){
    const direct=[...document.querySelectorAll('a[href*="/article-pdf/"]')].find(a=>!/supplement|supporting/i.test((a.textContent||'')+' '+a.href));
    if(direct)pdf=direct.href;
  }
  const pii=location.pathname.match(/\/pii\/([A-Z0-9]+)/i)?.[1];
  if(!pdf){
    if(publisher==='ScienceDirect'&&pii)pdf=`https://www.sciencedirect.com/science/article/pii/${pii}/pdfft?download=true`;
    if(publisher==='ACS'&&location.pathname.startsWith('/doi/'))pdf=location.origin+'/doi/pdf/'+expectedDOI;
    if(publisher==='Wiley')pdf=location.origin+'/doi/pdfdirect/'+expectedDOI;
    if(publisher==='Nature'&&/^\/articles\/[^/]+$/.test(location.pathname))pdf=location.origin+location.pathname+'.pdf';
    if(publisher==='Springer')pdf=location.origin+'/content/pdf/'+expectedDOI+'.pdf';
    if(publisher==='RSC'&&/\/content\/article(?:landing|html)\//i.test(location.pathname))pdf=location.origin+location.pathname.replace(/\/article(?:landing|html)\//i,'/articlepdf/');
    if(publisher==='MDPI'&&/^\/\d{4}-\d{3}[\dXx]\/\d+\/\d+\/\d+\/?$/.test(location.pathname))pdf=location.origin+location.pathname.replace(/\/$/,'')+'/pdf';
  }
  if(!pdf)return {kind:'no_pdf',reason:'已确认论文，但页面中尚未找到可用的正文 PDF 链接',pageURL:location.href};
  const target=new URL(pdf,location.href);
  if(publisher==='RSC'&&(target.protocol!=='https:'||target.hostname!=='pubs.rsc.org'||target.username||target.password||/supplement|supporting|\/suppl/i.test(target.href)))return {kind:'no_pdf'};
  if(publisher==='Wiley')target.pathname=target.pathname.replace(/\/doi\/(?:epdf|pdf)\//,'/doi/pdfdirect/');
  if(publisher==='ACS'&&(target.hostname!=='pubs.acs.org'||/supplement|supporting|\/suppl/i.test(target.href)))return {kind:'no_pdf'};
  if(publisher==='ACS')target.pathname=target.pathname.replace('/doi/epdf/','/doi/pdf/');
  if(publisher==='MDPI'&&['www.mdpi.com','mdpi.com'].includes(target.hostname)&&/^\/\d{4}-\d{3}[\dXx]\/\d+\/\d+\/\d+\/?$/.test(location.pathname)){
    if(target.pathname!==location.pathname.replace(/\/$/,'')+'/pdf')return {kind:'no_pdf'};
  }
  return {kind:'ready',pageURL:location.href,pdf:target.href,pii,publisher,doi:expectedDOI,...(['ACS','RSC'].includes(publisher)?{identityEvidence:'doi',linkEvidence:(metaPDF||anchor?.href||pdf?.includes('/article-pdf/'))?'article_link':'doi_route'}:{})};
}
async function inspect(tab,r){
  try {
    const access=await inspectAccess(tab);
    if(['no_access','institution_login','site_blocked','verification','login_required','rate_limited'].includes(access.kind))return access;
    const out=await boundedRead(()=>chrome.scripting.executeScript({target:{tabId:tab.id},func:readPage,args:[r.doi,r.title]}));
    const page=out[0]?.result||{kind:'loading'};
    if(page.kind==='unsupported'){
      const extra=await boundedRead(()=>chrome.scripting.executeScript({target:{tabId:tab.id},func:probeArticle,args:[r,ExtraPlatforms]}));
      return extra[0]?.result||{kind:'loading'};
    }
    return page;
  }catch(e){return {kind:'loading',reason:String(e.message||e)==='page_read_timeout'?'读取网页超时，等待页面加载或你处理':'暂时无法读取网页：'+String(e.message||e)};}
}
async function waitChoice(message,itemDeadline=Infinity,allowRetry=true){
  $('manual-current').hidden=false;$('manual-current').disabled=false;$('skip').hidden=false;choice='';manualFile=null;manualWaiting=true;status(message);$('retry').disabled=!allowRetry;$('retry').hidden=!allowRetry;$('skip').disabled=false;
  const deadline=Math.min(itemDeadline,Date.now()+userWaitSeconds*1000);
  while(!stopped&&!choice&&Date.now()<deadline){
    status(`${message}（剩余 ${Math.max(0,Math.ceil((deadline-Date.now())/1000))} 秒，无操作将自动跳过。）`);
    await sleep(500);
  }
  $('manual-current').hidden=true;$('manual-current').disabled=true;$('retry').hidden=true;$('skip').hidden=!activeItemKey;manualWaiting=false;$('retry').disabled=true;$('skip').disabled=!activeItemKey;
  // The wait is over (skip, timeout, stop or a confirmed file): a补录 panel opened for this paper is no longer needed.
  globalThis.closeCurrentRepair?.();
  return stopped?'stop':choice||'timeout';
}
function markSkipped(row,reason,detail){
  row.status='skipped';row.skipReason=reason;row.detail=detail;
  row.attempts.push({time:new Date().toISOString(),outcome:reason});
}
function skipFromChoice(row,action){
  if(!['skip','timeout'].includes(action))return false;
  markSkipped(row,action==='timeout'?'wait_timeout':'user_skipped',action==='timeout'?'等你处理超时，已自动跳过（不算无权限）':row.detail||'用户跳过');
  return true;
}
async function recordManual(row){
  const d=manualFile&&((await chrome.downloads.search({id:manualFile.id}))[0]);
  if(!d||d.state!=='complete'||d.exists===false||!DMBR.isPDFDownload(d))throw Error('所选下载不是可用的完整 PDF，请重新选择');
  if(Object.values(results).some(other=>DMBR.key(other)!==DMBR.key(row)&&other.status==='downloaded'&&(other.downloadID===d.id||other.filename===d.filename)))throw Error('这个 PDF 已补录给另一篇论文，请选择正确文件');
  Object.assign(row,{status:'downloaded',filename:d.filename,bytes:d.fileSize,downloadID:d.id,manualAssociation:true,detail:'手动补录'});
  row.attempts.push({time:new Date().toISOString(),outcome:'manual_association'});
}
// The site is blocking or rate-limiting this browser: let the user record a manual PDF, then end the round.
async function haltForAccessLimit(row,kind,reason,deadline){
  row.detail=reason;await save();
  const action=await waitChoice(`${reason}。为免加重封锁，本篇处理后本轮将停止。若已手动下载当前论文，可先补录。`,deadline,false);
  if(action==='manual')await recordManual(row);
  else if(action!=='stop')markSkipped(row,kind,reason);
  haltReason=reason;
}
const limitReasons={site_blocked:'ScienceDirect 暂时封锁当前网络访问',rate_limited:'网站提示请求过于频繁'};
async function closeOwnedTabs(ownedTabs){
  // Only IDs returned by this item's tabs.create calls; never query other tabs.
  for(const id of ownedTabs){
    try{await chrome.tabs.remove(id);}catch(_){/* Already closed or unavailable. */}
  }
}
async function downloadPDF(url,r,identity,ownedTabs){
  let id=null;
  const started=Date.now();
  const belongs=d=>DMBR.matchesDownload(d,identity)&&(!d.startTime||Date.parse(d.startTime)>=started-2000);
  const onCreated=d=>{if(id===null&&belongs(d)){id=d.id;activeDownload=id;}};
  const onName=(d,suggest)=>{
    if(belongs(d)&&DMBR.isPDFDownload(d))suggest({filename:`论文下载/${DMBR.key(r)}.pdf`,conflictAction:'uniquify'});
    else suggest();
  };
  chrome.downloads.onCreated.addListener(onCreated);
  chrome.downloads.onDeterminingFilename.addListener(onName);
  try{
    // Crucial: navigate a real tab so ScienceDirect's Preparing-download JavaScript executes.
    // Do not download the HTML interstitial with chrome.downloads.download().
    const pdfTab=await chrome.tabs.create({url,active:true});
    if(Number.isInteger(pdfTab.id)&&pdfTab.id>=0)ownedTabs.add(pdfTab.id);
    const deadline=Date.now()+180000;
    let deniedCount=0,deniedKind='',lastProbe=0,viewerDownload=false;
    while(Date.now()<deadline){
      if(skipRequested)throw Error('user_skipped');
      if(stopped)throw Error('stopped_pending_download');
      if(id!==null){
        const d=(await chrome.downloads.search({id}))[0];
        if(!d)throw Error('download_missing');
        if(d.state==='complete'){
          if(!DMBR.isPDFDownload(d))throw Error('downloaded_html');
          return {filename:d.filename,bytes:d.fileSize,downloadID:id};
        }
        if(d.state==='interrupted')throw Error('download_interrupted');
      }else if(Date.now()-lastProbe>=2500){
        lastProbe=Date.now();
        const access=await inspectAccess(pdfTab);
        // The browser shows the PDF in its viewer instead of downloading it
        // (Edge's default). Download the shown document once, under our name,
        // and only when its address passes the same identity check as a download.
        if(access.kind==='pdf_viewer'&&!viewerDownload){
          viewerDownload=true;
          const shown=(await chrome.tabs.get(pdfTab.id).catch(()=>null))?.url;
          const target=shown&&DMBR.matchesDownload({url:shown},identity)?shown:null;
          if(target){
            id=await chrome.downloads.download({url:target,filename:`论文下载/${DMBR.key(r)}.pdf`,conflictAction:'uniquify',saveAs:false});
            activeDownload=id;continue;
          }
        }
        if(['site_blocked','rate_limited'].includes(access.kind)){const error=Error(access.kind);error.detail=access.reason||limitReasons[access.kind];throw error;}
        const blocked=['no_access','institution_login'].includes(access.kind);
        deniedCount=blocked?(deniedKind===access.kind?deniedCount+1:1):0;deniedKind=blocked?access.kind:'';
        if(deniedCount>=2){const error=Error(access.kind);error.detail=access.reason;throw error;}
      }
      if(Date.now()-started>10000)status('等待真实 PDF 下载。请在新标签页完成验证。');
      await sleep(1000);
    }
    throw Error('download_timeout');
  }finally{
    chrome.downloads.onCreated.removeListener(onCreated);
    chrome.downloads.onDeterminingFilename.removeListener(onName);
    activeDownload=null;
  }
}
async function processOne(r,index,total){
  const key=DMBR.key(r);
  const prior=results[key];
  if(prior?.status==='downloaded')return;
  const row={...r,status:'needs_user',attempts:prior?.attempts||[]};results[key]=row;await save();
  if(r.manualOnly){row.detail=r.manualReason||'需手动下载后补录 PDF';await save();return;}
  showCurrentPaper(r,index,total);
  activeItemKey=key;skipRequested=false;choice='';$('skip').hidden=false;$('skip').disabled=false;
  let tab;let stage='打开论文页面';
  const ownedTabs=new Set();
  const deadline=Date.now()+(15*60+userWaitSeconds)*1000;
  let unrecognized=0,deniedCount=0,deniedKind='';
  try {
    tab=await chrome.tabs.create({url:DMBR.entry(r),active:true});
    if(Number.isInteger(tab.id)&&tab.id>=0)ownedTabs.add(tab.id);
    stage='识别论文页面';
    while(!stopped&&Date.now()<deadline){
      status(`${index+1}/${total}：正在打开论文。需要验证时，请在论文标签页完成验证。`);
      const page=await inspect(tab,r);
      row.lastPageState={kind:page.kind,reason:page.reason||'',pageURL:page.pageURL||'',pdf:page.pdf||'',time:new Date().toISOString()};
      if(skipRequested){markSkipped(row,'user_skipped','用户跳过当前论文');return;}
      if(stopped)break;
      if(['site_blocked','rate_limited'].includes(page.kind)){
        await haltForAccessLimit(row,page.kind,page.reason||limitReasons[page.kind],deadline);
        if(stopped)break;return;
      }
      if(['no_access','institution_login'].includes(page.kind)){
        deniedCount=deniedKind===page.kind?deniedCount+1:1;deniedKind=page.kind;
        if(deniedCount>=2){markSkipped(row,page.kind,page.reason||'当前无全文访问权限，已自动跳过');return;}
        await sleep(2500);continue;
      }
      deniedCount=0;deniedKind='';
      if(page.kind!=='ready'||!DMBR.allowedPDF(page.pdf)){
        unrecognized++;
        row.detail=page.reason||({verification:'页面需要人工验证',login_required:'页面需要登录',rate_limited:'网站暂时限流',loading:'正在等待网页加载或读取页面'}[page.kind])||'正在查找与当前论文匹配的正文 PDF 链接';
        status(`${index+1}/${total}：${row.detail}（已检查 ${unrecognized} 次）`);
        await save();
        if(['no_pdf','unsupported','assisted'].includes(page.kind)||unrecognized>=12){
          row.detail=page.reason||({verification:'页面需要人工验证',login_required:'页面需要登录',rate_limited:'网站暂时限流'}[page.kind])||'尚未识别到匹配的正文链接';await save();
          const action=await waitChoice(`${r.title}：${row.detail}。可在网页完成验证后重试，或手动下载后补录，也可跳过。`,deadline);
          if(action==='manual'){await recordManual(row);return;}
          if(skipFromChoice(row,action))return;if(action==='stop')break;
          unrecognized=0;
        }
        await sleep(2500);continue;
      }
      unrecognized=0;
      const identity={...page,publisher:page.publisher||'ScienceDirect',doi:r.doi,pii:page.pii,pdf:page.pdf};
      if(!DMBR.matchesDownload({url:page.pdf},identity)){
        row.detail='已找到 PDF 链接，但下载地址未通过当前论文的匹配检查';await save();
        const action=await waitChoice('PDF 链接与当前论文标识不匹配，已暂停以免下载错文献。请检查页面后重试，或跳过。',deadline);
        if(action==='manual'){await recordManual(row);return;}
        if(skipFromChoice(row,action))return;if(action==='stop')break;continue;
      }
      try{
        status(`${index+1}/${total}：正在下载 PDF…`);
        row.attempts.push({time:new Date().toISOString(),outcome:'started'});
        await save();
        Object.assign(row,await downloadPDF(page.pdf,r,identity,ownedTabs),{status:'downloaded'});
        row.publisher=page.publisher||'ScienceDirect';row.identifier=page.identifier||'';row.identityEvidence=page.identityEvidence||'doi';row.sourceKind=page.sourceKind||'article';row.detail='';
        row.attempts.at(-1).outcome='downloaded';
        return;
      }catch(e){
        row.attempts.at(-1).outcome=String(e.message||'failed');await save();
        if(stopped)break;
        if(skipRequested||e.message==='user_skipped'){markSkipped(row,'user_skipped','用户跳过当前论文');return;}
        if(['no_access','institution_login'].includes(e.message)){markSkipped(row,e.message,e.detail||'PDF 页面提示当前不可访问，已自动跳过');return;}
        if(['site_blocked','rate_limited'].includes(e.message)){
          await haltForAccessLimit(row,e.message,e.detail,deadline);
          if(stopped)break;return;
        }
        const action=await waitChoice(e.message==='downloaded_html'?'下载的是网页而非 PDF，不会附回 Zotero。可手动下载正确的 PDF 后补录，或跳过。':'尚未取得匹配的 PDF。请检查 PDF 标签页，完成验证后重试，或跳过。',deadline);
        if(action==='manual'){await recordManual(row);return;}
        if(skipFromChoice(row,action))return;
        if(action==='stop')break;
        // Keep user-opened verification page; only retry after an explicit click.
        await chrome.tabs.update(tab.id,{active:false});
      }
    }
    if(stopped)row.status='interrupted';else markSkipped(row,'item_timeout','单篇处理超时，已自动跳过');
  }catch(e){row.status=stopped?'interrupted':'error';row.detail=stage+'失败：'+String(e.message||e);row.attempts.push({time:new Date().toISOString(),outcome:'error',stage,error:String(e.message||e)});}
  finally{
    $('current-paper-label').textContent='最近处理 · '+(labels[row.status]||row.status);
    activeItemKey=null;skipRequested=false;$('skip').hidden=true;$('skip').disabled=true;
    await save();
    // Close this paper's own tabs whatever the outcome so they do not pile up; keep them only when the user pressed Stop.
    if(row.status!=='interrupted')await closeOwnedTabs(ownedTabs);
  }
}
globalThis.loadPaperList=async(data,name)=>{
  if(running||globalThis.manualRepairOpen||globalThis.verifyingDownloads)throw Error('请先结束当前任务并关闭 PDF 补录面板');
  const prepared=DMBR.prepare(data);queue=prepared.records;excluded=prepared.excluded;$('current-paper').hidden=true;
  await save();$('listname').textContent='已加载：'+name;status('清单已载入。');
};
$('file').onchange=async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{await globalThis.loadPaperList(JSON.parse(await file.text()),file.name);}catch(err){status(err.message);}
};
$('start').onclick=async()=>{
  if(running||!queue.length)return;
  if(globalThis.manualRepairOpen){status('请先确认或取消补录，再开始下载。');return;}
  const interval=Number($('interval').value);
  if(String($('interval').value).trim()===''||!validInterval(interval)){status(intervalHint);return;}
  const wait=Number($('userwait').value);
  if(!Number.isSafeInteger(wait)||wait<1||wait>86400){status('“等你处理的时间”请输入 1–86400 秒。');return;}
  userWaitSeconds=wait;await chrome.storage.local.set({userWaitSeconds});
  intervalSeconds=interval;await chrome.storage.local.set({intervalSeconds});
  // Cross-tab lock prevents multiple assistant control pages running concurrent queues.
  await navigator.locks.request('dmbr-download-queue',{ifAvailable:true},async lock=>{
    if(!lock){status('另一个助手页面正在运行，请先停止它。');return;}
    $('current-paper').hidden=true;$('verifystatus').textContent='';
    running=true;stopped=false;haltReason='';$('start').disabled=true;$('file').disabled=true;$('interval').disabled=true;$('userwait').disabled=true;$('stop').disabled=false;
    try{
      const pending=queue.filter(r=>results[DMBR.key(r)]?.status!=='downloaded');
      const plan=DMBR.planRound(pending,PLATFORM_RECOMMENDED);
      const batch=plan.selected;
      const overNote=Object.keys(plan.over).length?`提醒：${Object.entries(plan.over).map(([g,n])=>`${g} ${n} 篇`).join('、')}，超过建议的同一平台一次 ${PLATFORM_RECOMMENDED} 篇，可能被网站限制访问；遇到封锁会立即停止。`:'';
      if(overNote)status(overNote);
      currentBatch={startedAt:new Date().toISOString(),keys:batch.map(r=>DMBR.key(r))};
      await save();
      for(let i=0;i<batch.length&&!stopped&&!haltReason;i++){
        const paperStarted=Date.now();
        await processOne(batch[i],i,batch.length);
        if(i+1<batch.length&&!stopped&&!haltReason){
          // Count from when this paper started, so the overall pace is one paper per interval.
          let secondsLeft=Math.max(0,Math.ceil((paperStarted+intervalSeconds*1000-Date.now())/1000));
          while(secondsLeft>0&&!stopped){status(`${secondsLeft} 秒后处理下一篇（每篇间隔 ${intervalSeconds} 秒）…${intervalWarning(intervalSeconds)}${overNote}`);await sleep(1000);secondsLeft--;}
        }
      }
      const remaining=queue.filter(r=>results[DMBR.key(r)]?.status!=='downloaded').length;
      const completed=batch.filter(r=>results[DMBR.key(r)]?.status==='downloaded').length;
      const ending=stopped?'队列已停止':haltReason?`${haltReason}，本轮已提前停止，未再请求后面的论文。建议隔几个小时、确认能正常打开论文页后再开始下一轮`:'本轮结束';
      status(`${ending}。本轮下载完成 ${completed} 篇；当前清单还有 ${remaining} 篇未下载。${overNote}${remaining?'可检查下方状态后再次开始。':'正在准备核验。'}`);
      if(!stopped&&typeof globalThis.finishDownloads==='function')await globalThis.finishDownloads();
    }
    catch(e){
      const detail=String(e.message||e);status('队列未完成：'+detail+'。请查看论文处理结果；已有下载文件保留。');
      try{await chrome.storage.local.set({lastQueueError:{time:new Date().toISOString(),itemKey:activeItemKey,error:detail}});}catch(_){}
    }
    finally{activeItemKey=null;skipRequested=false;$('skip').hidden=true;$('skip').disabled=true;running=false;$('start').disabled=false;$('file').disabled=false;$('interval').disabled=false;$('userwait').disabled=false;$('stop').disabled=true;await save();}
  });
};
$('stop').onclick=()=>{stopped=true;status('正在停止队列；已发起的下载可在 浏览器下载列表中查看。');};
$('retry').onclick=()=>choice='retry';$('skip').onclick=()=>{if(activeItemKey){skipRequested=true;choice='skip';status('正在跳过当前论文…');}};
// The one补录 panel (manual_repair.js) handles the current paper too; the queue keeps waiting meanwhile.
$('manual-current').onclick=()=>{if(manualWaiting)return globalThis.openManualRepair?.(activeItemKey);};
// A CSV of every paper not yet downloaded, for downloading by hand. The BOM lets Excel read the Chinese text.
$('export-failed').onclick=async()=>{
  const rows=queue.filter(r=>bucket(r)!=='downloaded');
  if(!rows.length){$('failedstatus').textContent='没有未下载的论文。';return;}
  const cell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const lines=[['标题','DOI','状态','原因','链接'],...rows.map(r=>{const result=results[DMBR.key(r)];return [r.title,r.doi,buckets[bucket(r)],result?.detail||r.manualReason||'',DMBR.entry(r)];})];
  const url=URL.createObjectURL(new Blob(['﻿'+lines.map(l=>l.map(cell).join(',')).join('\r\n')],{type:'text/csv'}));
  const pad=n=>String(n).padStart(2,'0'),now=new Date();
  try{
    await chrome.downloads.download({url,filename:`论文下载/未下载清单_${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}.csv`,saveAs:false,conflictAction:'uniquify'});
    $('failedstatus').textContent=`已导出 ${rows.length} 篇，保存在浏览器下载目录的“论文下载”文件夹。`;
  }catch(e){$('failedstatus').textContent='导出失败：'+String(e.message||e);}
  finally{setTimeout(()=>URL.revokeObjectURL(url),60000);}
};
$('folder').onclick=()=>chrome.downloads.showDefaultFolder();
const isEdgeBrowser=/Edg\//.test(navigator.userAgent||'');
$('pdfsettings').textContent=`打开 ${isEdgeBrowser?'Edge':'Chrome'} 的 PDF 下载设置`;
$('pdfsettings').onclick=()=>chrome.tabs.create({url:isEdgeBrowser?'edge://settings/content/pdfDocuments':'chrome://settings/content/pdfDocuments',active:true});
// The fixed-name record is overwritten each time; a timestamped copy keeps earlier lists recoverable.
async function archiveRecord(blob){
  const now=new Date(),pad=n=>String(n).padStart(2,'0');
  const stamp=`${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const url=URL.createObjectURL(blob);
  try{
    await chrome.downloads.download({url,filename:`论文下载/下载记录/browser_downloads_${stamp}.json`,saveAs:false,conflictAction:'uniquify'});
    return '另存了一份带时间的备份（论文下载/下载记录）。';
  }catch(e){return '带时间的备份未能保存：'+String(e.message||e);}
  finally{setTimeout(()=>URL.revokeObjectURL(url),60000);}
}
globalThis.exportDownloadRecords=async()=>{
  $('export').disabled=true;
  // The whole loaded list, across rounds (a round can be stopped or halted part way),
  // plus anything this round added from outside it, such as a manual 补录 for an older list.
  const scope=[...new Set([...queue.map(r=>DMBR.key(r)),...currentBatch.keys])];
  const records=scope.map(key=>results[key]).filter(r=>r?.status==='downloaded');
  const diagnostics=scope.map(key=>results[key]).filter(Boolean).map(r=>({itemKey:r.itemKey,doi:r.doi,title:r.title,status:r.status,detail:r.detail||'',lastPageState:r.lastPageState||null,attempts:r.attempts||[]}));
  const blob=new Blob([JSON.stringify({version:1,created:new Date().toISOString(),batchStartedAt:currentBatch.startedAt,records,diagnostics},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  try{
    $('exportstatus').textContent='正在保存下载记录…';
    const id=await chrome.downloads.download({url,filename:'论文下载/browser_downloads.json',saveAs:false,conflictAction:'overwrite'});
    const deadline=Date.now()+60000;
    while(Date.now()<deadline){
      const d=(await chrome.downloads.search({id}))[0];
      if(!d||d.state==='interrupted')throw Error('下载记录保存失败，请重试');
      if(d.state==='complete'){
        await chrome.storage.local.set({lastExportPath:d.filename});
        $('exportstatus').textContent=`下载记录已保存：${d.filename}。${await archiveRecord(blob)}`;
        return d.filename;
      }
      await sleep(500);
    }
    throw Error('下载记录尚未保存完成，请在浏览器下载列表确认后再核验');
  }catch(e){$('exportstatus').textContent=String(e.message||e);throw e;}
  finally{URL.revokeObjectURL(url);$('export').disabled=false;}
};
$('export').onclick=()=>globalThis.exportDownloadRecords().catch(()=>{});
$('interval').onchange=async()=>{
  const n=Number($('interval').value);
  if(String($('interval').value).trim()===''||!validInterval(n)){status(intervalHint);$('interval').value=String(intervalSeconds);return;}
  intervalSeconds=n;await chrome.storage.local.set({intervalSeconds});
  status(intervalWarning(n)||`每篇间隔已设为 ${n} 秒。`);
};
$('userwait').onchange=async()=>{const n=Number($('userwait').value);if(!Number.isSafeInteger(n)||n<1||n>86400){status('“等你处理的时间”请输入 1–86400 秒。');$('userwait').value=String(userWaitSeconds);return;}userWaitSeconds=n;await chrome.storage.local.set({userWaitSeconds});};
chrome.storage.local.get(['queue','results','excluded','intervalSeconds','userWaitSeconds','currentBatch']).then(s=>{userWaitSeconds=Number.isSafeInteger(s.userWaitSeconds)&&s.userWaitSeconds>=1&&s.userWaitSeconds<=86400?s.userWaitSeconds:180;$('userwait').value=String(userWaitSeconds);currentBatch=s.currentBatch&&Array.isArray(s.currentBatch.keys)?s.currentBatch:{startedAt:null,keys:[]};queue=s.queue||[];results=s.results||{};excluded=s.excluded||[];intervalSeconds=validInterval(s.intervalSeconds)?s.intervalSeconds:RECOMMENDED_INTERVAL_SECONDS;$('interval').value=String(intervalSeconds);render();});
