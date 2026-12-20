/* The one补录 panel: user-selected PDF -> original Zotero item. No publisher restriction.
   Two modes. "current": the queue is waiting on this paper; confirming hands the file to the
   queue, which records it and moves on. Otherwise: the queue is paused and the record is saved here. */
(() => {
  const el=id=>document.getElementById(id);
  let epoch=0,busy=false,options=new Map(),currentMode=false;
  globalThis.manualRepairOpen=false;
  const tell=s=>{el('repair-message').textContent=s;};
  const candidates=()=>{
    const all=new Map();
    for(const r of [...Object.values(results),...queue]){
      if(Number.isInteger(r.libraryID)&&Number.isInteger(r.itemID)&&/^[A-Z0-9]{8}$/.test(r.itemKey)&&r.title&&results[DMBR.key(r)]?.status!=='downloaded')all.set(DMBR.key(r),r);
    }
    return all;
  };
  const assigned=(d,records)=>Object.values(records).some(r=>r.status==='downloaded'&&(r.downloadID===d.id||r.filename===d.filename));
  const close=()=>{
    epoch++;globalThis.manualRepairOpen=false;currentMode=false;el('repair-panel').hidden=true;
    el('repair-confirm').disabled=false;el('repair-cancel').disabled=false;
    el('repair-paper').disabled=false;el('repair-file').disabled=false;
  };
  globalThis.closeCurrentRepair=()=>{if(currentMode&&!busy)close();};
  async function refresh(){
    if(!globalThis.manualRepairOpen||busy)return;
    const token=++epoch;el('repair-confirm').disabled=true;
    tell('正在读取最近下载的 PDF…');
    try{
      const files=await chrome.downloads.search({state:'complete',orderBy:['-startTime'],limit:1000});
      if(!globalThis.manualRepairOpen||epoch!==token)return;
      options=new Map();el('repair-file').replaceChildren();
      const blank=document.createElement('option');blank.value='';blank.textContent='请选择这篇论文对应的 PDF';el('repair-file').append(blank);
      for(const d of files){
        if(d.exists===false||!DMBR.isPDFDownload(d)||assigned(d,results))continue;
        options.set(String(d.id),d);const option=document.createElement('option');option.value=String(d.id);
        option.textContent=`${d.filename} · ${d.startTime||''}`;el('repair-file').append(option);
      }
      el('repair-file').value='';el('repair-confirm').disabled=!options.size;
      tell(options.size?'请核对论文和文件，再点“确认补录”。不会按文件名自动配对。':'最近 1000 条下载记录中没有可补录的 PDF。请确认文件已下载完成、仍在原位置，且下载记录没有被清除。');
    }catch(e){tell('读取下载记录失败：'+e.message);}
  }
  function fillPapers(available,preferred,locked){
    el('repair-paper').replaceChildren();
    const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='请选择需要补录的论文';el('repair-paper').append(placeholder);
    for(const [id,r] of available){const option=document.createElement('option');option.value=id;option.textContent=r.title;el('repair-paper').append(option);}
    el('repair-paper').value=available.has(preferred)?preferred:'';
    el('repair-paper').disabled=locked;
  }
  globalThis.openManualRepair=async key=>{
    if(busy)return;
    if(globalThis.verifyingDownloads){status('正在核验 PDF，请等待完成后再补录。');return;}
    if(running&&typeof manualWaiting!=='undefined'&&manualWaiting&&(!key||key===activeItemKey)){
      // The queue is already waiting on this paper: no need to pause it.
      const token=++epoch;currentMode=true;globalThis.manualRepairOpen=true;el('repair-panel').hidden=false;
      el('repair-title').textContent='补录当前论文的 PDF';
      fillPapers(new Map([[activeItemKey,candidates().get(activeItemKey)||results[activeItemKey]]]),activeItemKey,true);
      el('repair-panel').scrollIntoView?.({block:'center'});
      if(epoch===token)await refresh();
      return;
    }
    const preferred=key||activeItemKey;
    if(running){
      stopped=true;status('正在暂停下载队列，随后可选择已下载的 PDF；已有文件会保留。');
      while(running)await sleep(200);
    }
    const token=++epoch;currentMode=false;globalThis.manualRepairOpen=true;el('repair-panel').hidden=false;
    el('repair-title').textContent='补录 PDF';
    const available=candidates();
    fillPapers(available,preferred,false);
    el('repair-panel').scrollIntoView?.({block:'center'});
    if(!available.size){tell('没有待补录的论文。若旧版未载入某些论文，请重新加载原来的论文清单后补录，无需重新下载 PDF。');el('repair-confirm').disabled=true;return;}
    if(epoch===token)await refresh();
  };
  el('repair-open').onclick=()=>globalThis.openManualRepair();
  el('repair-refresh').onclick=refresh;
  el('repair-cancel').onclick=()=>{if(!busy)close();};
  async function confirmCurrent(selected){
    // Check the file now so a bad pick is refused here and the user can choose again.
    const d=(await chrome.downloads.search({id:selected.id}))[0];
    if(!d||d.state!=='complete'||d.exists===false||!DMBR.isPDFDownload(d)||d.filename!==selected.filename)throw Error('该 PDF 已移动、删除或尚未下载完成，请刷新列表');
    if(assigned(d,results))throw Error('这个 PDF 已补录给另一篇论文，请选择正确文件');
    if(!manualWaiting||!currentMode)throw Error('当前论文已不在等待中，请重新打开补录');
    manualFile=d;choice='manual';
    close();status('已补录当前论文，继续处理下一篇…');
  }
  el('repair-confirm').onclick=async()=>{
    if(busy||!globalThis.manualRepairOpen)return;
    const key=el('repair-paper').value,selected=options.get(el('repair-file').value),original=candidates().get(key);
    if(!original||!selected){tell('请同时选择一篇论文和对应的 PDF。');return;}
    if(currentMode){try{await confirmCurrent(selected);}catch(e){tell('未补录：'+e.message);}return;}
    busy=true;const token=epoch;
    for(const id of ['repair-confirm','repair-cancel','repair-paper','repair-file'])el(id).disabled=true;
    try{
      await navigator.locks.request('dmbr-download-queue',{ifAvailable:true},async lock=>{
        if(!lock)throw Error('另一个助手页面正在下载，请先停止它，再确认补录');
        if(globalThis.verifyingDownloads)throw Error('正在核验 PDF，请稍后再补录');
        const d=(await chrome.downloads.search({id:selected.id}))[0];
        if(!d||d.state!=='complete'||d.exists===false||!DMBR.isPDFDownload(d)||d.filename!==selected.filename)throw Error('该 PDF 已移动、删除或尚未下载完成，请刷新列表');
        const fresh=await chrome.storage.local.get(['queue','results','currentBatch']);
        const latestResults=fresh.results||{};
        const current=(fresh.queue||[]).find(r=>DMBR.key(r)===key)||latestResults[key];
        if(!current||current.itemID!==original.itemID)throw Error('论文清单已变化，请重新打开补录面板');
        if(latestResults[key]?.status==='downloaded')throw Error('这篇论文已经补录过，无需重复');
        if(assigned(d,latestResults))throw Error('这个 PDF 已补录给另一篇论文，请选择正确文件');
        if(epoch!==token||!globalThis.manualRepairOpen)throw Error('补录操作已取消，请重新选择');
        const row={...current,status:'downloaded',filename:d.filename,bytes:d.fileSize,downloadID:d.id,manualAssociation:true,
          detail:'手动补录',attempts:[...(latestResults[key]?.attempts||[]),{time:new Date().toISOString(),outcome:'manual_repair'}]};
        delete row.skipReason;
        const updated={...latestResults,[key]:row};
        const priorBatch=fresh.currentBatch||{startedAt:new Date().toISOString(),keys:[]};
        const updatedBatch={...priorBatch,keys:[...new Set([...priorBatch.keys,key])]};
        await chrome.storage.local.set({results:updated,currentBatch:updatedBatch});
        currentBatch=updatedBatch;
        results=updated;if(fresh.queue)queue=fresh.queue;render();
      });
      close();status('已补录：'+original.title+'。可继续补录；全部完成后点“核验已下载文件”，再做第③步附回 Zotero。');
      el('verifystatus').textContent='有新补录的 PDF。请重新点击“核验已下载文件”，生成包含这些文件的附回清单。';
    }catch(e){tell('未补录：'+e.message);}
    finally{busy=false;for(const id of ['repair-confirm','repair-cancel','repair-paper','repair-file'])el(id).disabled=false;}
  };
})();
