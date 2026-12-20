/* Local templates only. Copying does not execute code in Zotero. */
const WorkflowScripts={
  folder(value){
    const path=String(value||'').trim().replace(/^"|"$/g,'');
    if((!path.startsWith('/')&&!/^(?:[A-Za-z]:\\|\\\\[^\\]+\\[^\\]+)/.test(path))||/[\r\n\x00]/.test(path))throw Error('请填写完整文件夹路径，例如 D:\\文献下载助手 或 /Users/你的用户名/文献下载助手。');
    return path.startsWith('/') ? (path.replace(/\/+$/,'')||'/') : path.replace(/\\+$/,'')+( /^[A-Za-z]:\\$/.test(path)?'\\':'');
  },
  build(source,folder){
    const path=this.folder(folder);
    if(!/^const folder =.*;$/m.test(source))throw Error('脚本模板缺少工作目录设置');
    return source.replace(/^const folder =.*;$/m,()=>`const folder = ${JSON.stringify(path)};`);
  }
};
if(typeof module!=='undefined')module.exports=WorkflowScripts;
if(typeof document!=='undefined'){
  const el=id=>document.getElementById(id);
  const message=s=>{el('scriptstatus').textContent=s;};
  let folderTouched=false;
  el('workfolder').oninput=()=>{folderTouched=true;};
  el('savefolder').onclick=async()=>{try{const folder=WorkflowScripts.folder(el('workfolder').value);el('workfolder').value=folder;await chrome.storage.local.set({workFolder:folder});message('工作文件夹已保存。两个脚本会自动使用此路径。');}catch(e){message(e.message);}};
  function revealScript(){
    const box=el('scripttext');
    for(let parent=box.parentElement;parent;parent=parent.parentElement){
      if(parent.tagName==='DETAILS')parent.open=true;
    }
    el('scriptpreview').open=true;
    box.scrollIntoView?.({block:'center'});box.focus();box.select();
    box.setSelectionRange?.(0,box.value.length);
  }
  async function copyStep(which,manual=false){
    const tell=s=>{message(s);el('copyhint-'+which).textContent=s;};
    try{
      let folder;
      try { folder=WorkflowScripts.folder(el('workfolder').value); }
      catch (_) {
        el('native-setup').open=true;el('workfolder').focus();
        tell('尚未设置有效的工作目录。请先点击“检查连接”自动填写；也可以手动填写本机“文献下载助手”文件夹的完整路径。');
        return;
      }
      const code=WorkflowScripts.build(ZoteroStepScripts[which],folder);
      el('scripttext').value=code;
      let copied=false;
      if(!manual){
        // Attempt clipboard write in the button handler, before storage operations.
        try{await navigator.clipboard.writeText(code);copied=true;}
        catch(_){
          revealScript();
          try{copied=document.execCommand?.('copy')===true;}catch(_){}
        }
      }
      if(copied){
        tell(`已复制${which==='export'?'导出清单':'附回 PDF'}脚本。到 Zotero 的“运行 JavaScript”窗口按 Ctrl+V（Mac：Command+V）粘贴，勾选异步后运行。若粘贴内容不对，请点击旁边的“查看脚本”。`);
      }else{
        revealScript();
        tell((manual?'':'自动复制未成功。')+'脚本已展开并选中，请按 Ctrl+C（Mac：Command+C），再到 Zotero 粘贴。');
      }
      try{await chrome.storage.local.set({workFolder:folder});}catch(_){/* Keep the actual copy result visible. */}
    }catch(e){tell(e.message);}
  }
  el('copyexport').onclick=()=>copyStep('export');
  el('copyimport').onclick=()=>copyStep('import');
  el('viewexport').onclick=()=>copyStep('export',true);
  el('viewimport').onclick=()=>copyStep('import',true);
  chrome.storage.local.get(['workFolder']).then(s=>{if(!folderTouched&&!el('workfolder').value.trim()&&s.workFolder)el('workfolder').value=s.workFolder;}).catch(()=>{});
}
