/* Pure helpers shared with tests. */
const ExtraPlatforms=typeof PlatformRegistry!=='undefined'?PlatformRegistry:(typeof require==='function'?require('./platforms.js'):[]);
const DMBR = {
  doi(s) {return String(s||'').trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').replace(/^doi:\s*/i,'').toLowerCase();},
  key(r) {return `${r.libraryID}_${r.itemKey}`;},
  prepare(data) {
    if(!data||!Array.isArray(data.records)||!data.records.length)throw Error('清单中没有 records；请选择 Zotero 导出的论文清单');
    const accepted=[],excluded=[];
    for(const [i,r] of data.records.entries()){
      if(!r||typeof r!=='object')throw Error(`第 ${i+1} 条不是有效论文记录`);
      if(!/^10\.\d{4,9}\/\S+$/.test(this.doi(r.doi))&&!(this.doi(r.doi)===''&&this.publisher(r.url))){
        accepted.push({...r,manualOnly:true,manualReason:this.doi(r.doi)?'DOI 格式无效，可手动下载后补录 PDF':'缺少 DOI 或不支持自动下载，可手动下载后补录 PDF'});
      }else accepted.push(r);
    }
    return {records:accepted.length?this.validate({records:accepted}):[],excluded};
  },
  validate(data) {
    if (!Array.isArray(data.records) || !data.records.length) throw Error('清单中没有 records');
    const keys = new Set();
    return data.records.map(r => {
      if (!Number.isInteger(r.libraryID)||r.libraryID<1||!Number.isInteger(r.itemID)||r.itemID<1||! /^[A-Z0-9]{8}$/.test(r.itemKey)||!r.title||(!r.manualOnly&&!/^10\.\d{4,9}\/\S+$/.test(this.doi(r.doi))&&!(this.doi(r.doi)===''&&this.publisher(r.url)))) throw Error('清单含无效条目身份/DOI，或缺少支持的网站网址');
      const k=this.key(r); if(keys.has(k)) throw Error('清单中条目重复'); keys.add(k);
      return {libraryID:r.libraryID,itemID:r.itemID,itemKey:r.itemKey,title:String(r.title),doi:this.doi(r.doi),url:String(r.url||''),authors:Array.isArray(r.authors)?r.authors.map(String):[],year:String(r.year||''),itemType:String(r.itemType||''),...(r.manualOnly?{manualOnly:true,manualReason:String(r.manualReason||'需手动下载后补录 PDF')}:{})};
    });
  },
  entry(r) {
    try {const u=new URL(r.url); if(u.protocol==='https:'&&!u.username&&!u.password&&this.publisher(u.href)) {
      if(this.publisher(u.href)==='arXiv')return u.origin+u.pathname.replace(/^\/(?:pdf|html)\//,'/abs/').replace(/\.pdf$/,'');
      if(this.publisher(u.href)==='MDPI'){
        if(u.hostname==='mdpi-res.com')return 'https://doi.org/'+this.doi(r.doi);
        return u.origin+u.pathname.replace(/\/pdf\/?$/i,'');
      }
      if(u.hostname==='www.sciencedirect.com'&&/\/pii\/[A-Z0-9]+$/i.test(u.pathname)) return u.origin+u.pathname.replace('/abs/pii/','/pii/');
      if(u.hostname!=='www.sciencedirect.com'&&!/\.pdf$|\/doi\/(?:e?pdf|pdfdirect)\//i.test(u.pathname))return u.href;
    }} catch(_){}
    return 'https://doi.org/'+this.doi(r.doi);
  },
  publisher(s) {
    try {const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password)return null;
      const h=u.hostname;
      if(h==='www.sciencedirect.com'||h==='pdf.sciencedirectassets.com')return 'ScienceDirect';
      if(h==='pubs.acs.org')return 'ACS';
      if(h==='onlinelibrary.wiley.com'||h.endsWith('.onlinelibrary.wiley.com'))return 'Wiley';
      if(h==='www.nature.com')return 'Nature';
      if(h==='link.springer.com'||h==='link.springernature.com')return 'Springer';
      if(h==='pubs.rsc.org')return 'RSC';
      if(h==='www.mdpi.com'||h==='mdpi.com'||h==='mdpi-res.com')return 'MDPI';
      const rule=ExtraPlatforms.find(p=>p.hosts.some(pattern=>pattern.startsWith('*.')?(h===pattern.slice(2)||h.endsWith('.'+pattern.slice(2))):h===pattern));
      if(rule)return rule.id;
    }catch(_){}return null;
  },
  allowedPDF(s) {
    return !!this.publisher(s);
  },
  matchesDownload(d,identity) {
    // Require identity in the download URL, not merely a shared article referrer.
    const info=typeof identity==='string'?{pii:identity,publisher:'ScienceDirect'}:identity;
    if(!info)return false;
    if(ExtraPlatforms.some(p=>p.id===info.publisher)){
      if(!info.pdf||!info.identityEvidence||!info.linkEvidence)return false;
      try{
        const approved=new URL(info.pdf);approved.hash='';
        if(this.publisher(approved.href)!==info.publisher)return false;
        return [d.url,d.finalUrl].some(s=>{try{
          const u=new URL(s);u.hash='';if(u.href===approved.href)return true;
          if(info.publisher==='IEEE Xplore'&&this.publisher(u.href)===info.publisher){
            const number=approved.searchParams.get('arnumber')||(info.articleURL||'').match(/\/document\/(\d+)/)?.[1];
            if(!/^\d+$/.test(number||''))return false;
            const pdf=/\.pdf$/i.test(u.pathname)||/\/getPDF\.jsp$/i.test(u.pathname);
            return pdf&&(u.searchParams.get('arnumber')===number||u.pathname.match(/\/(\d+)\.pdf$/i)?.[1]?.replace(/^0+/,'')===number.replace(/^0+/,''));
          }
          return false;
        }catch(_){return false;}});
      }catch(_){return false;}
    }
    return [d.url,d.finalUrl].some(s=>{
      try{const u=new URL(s);if(this.publisher(s)!==info.publisher)return false;
        const path=decodeURIComponent(u.pathname).toLowerCase();
        if(info.publisher==='ScienceDirect'){
          if(!/^[A-Z0-9]+$/i.test(info.pii||''))return false;
          const article=new RegExp('(?:^|[^A-Z0-9])'+info.pii+'(?:$|[^A-Z0-9])','i').test(path);
          return article&&(u.hostname==='www.sciencedirect.com'?/\/pdfft$/.test(path):/\/main\.pdf$/.test(path));
        }
        const doi=this.doi(info.doi);
        if(!/^10\.\d{4,9}\/\S+$/.test(doi))return false;
        if(['ACS','RSC'].includes(info.publisher)&&/\/article-pdf\//.test(path)){
          if(!info.pdf||info.identityEvidence!=='doi'||info.linkEvidence!=='article_link'||/supplement|supporting|\/suppl/i.test(u.href))return false;
          if(info.publisher==='RSC'&&!doi.startsWith('10.1039/'))return false;
          const approved=new URL(info.pdf);
          return approved.protocol==='https:'&&!approved.username&&!approved.password&&this.publisher(approved.href)===info.publisher&&u.origin===approved.origin&&u.pathname===approved.pathname&&u.search===approved.search;
        }
        if(info.publisher==='ACS'||info.publisher==='Wiley')return path.replace(/^\/doi\/(?:pdfdirect|epdf|pdf)\//,'')===doi;
        if(info.publisher==='Springer')return path==='/content/pdf/'+doi+'.pdf';
        if(info.publisher==='Nature')return doi.startsWith('10.1038/')&&path==='/articles/'+doi.slice(8)+'.pdf';
        if(info.publisher==='RSC')return doi.startsWith('10.1039/')&&/^\/[a-z-]+\/content\/articlepdf\//.test(path)&&path.split('/').at(-1)===doi.slice(8);
        if(info.publisher==='MDPI'){
          // MDPI's numeric article paths do not contain the DOI. Bind downloads
          // to the exact main-PDF link read from a DOI/title-verified article.
          if(!doi.startsWith('10.3390/')||!info.pdf)return false;
          const approved=new URL(info.pdf);
          if(this.publisher(approved.href)!=='MDPI')return false;
          const approvedPath=decodeURIComponent(approved.pathname).toLowerCase();
          const main=approved.hostname==='mdpi-res.com'
            ? /^\/d_attachment\/[^/]+\/[^/]+\/article_deploy\/[^/]+\.pdf$/.test(approvedPath)
            : /^\/\d{4}-\d{3}[\dx]\/\d+\/\d+\/\d+\/pdf$/.test(approvedPath);
          return main&&u.hostname===approved.hostname&&path===approvedPath;
        }
      }catch(_){}return false;
    });
  },
  // Which site a paper will be requested from: its URL's platform, else its DOI publisher.
  platformGroup(r) {
    const site=this.publisher(r.url);if(site)return site;
    const prefix=this.doi(r.doi).match(/^10\.\d{4,9}(?=\/)/)?.[0];
    const known={'10.1016':'ScienceDirect','10.1021':'ACS','10.1002':'Wiley','10.1111':'Wiley','10.1007':'Springer','10.1038':'Nature','10.1039':'RSC','10.3390':'MDPI','10.1080':'Taylor & Francis','10.2166':'IWA Publishing'};
    return prefix?(known[prefix]||'DOI '+prefix):'其他';
  },
  // One round takes the whole list, platforms in turn so the same site is not hit back to back.
  // `recommended` is advice only: platforms above it are reported in `over` (platform -> count) for a warning.
  // Manual-only papers make no requests, so they go last and never count.
  planRound(records,recommended) {
    const groups=new Map(),manual=[],over={};
    for(const r of records){
      if(r.manualOnly){manual.push(r);continue;}
      const g=this.platformGroup(r);if(!groups.has(g))groups.set(g,[]);groups.get(g).push(r);
    }
    const lists=[];
    for(const [g,list] of groups){if(list.length>recommended)over[g]=list.length;lists.push(list);}
    const selected=[];
    for(let i=0;lists.some(l=>i<l.length);i++)for(const l of lists)if(i<l.length)selected.push(l[i]);
    return {selected:[...selected,...manual],over};
  },
  isPDFDownload(d) {
    if(/html/i.test(d.mime||''))return false;
    return d.mime==='application/pdf'||/\.pdf$/i.test(d.filename||'');
  }
};
if (typeof module !== 'undefined') module.exports=DMBR;
