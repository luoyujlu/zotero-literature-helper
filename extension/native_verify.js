/* Browser -> on-demand local verifier; no persistent local server. */
(() => {
  const el = id => document.getElementById(id);
  const tell = text => { el('verifystatus').textContent = text; };
  // Connection checks also report next to the 检查连接 button in the setup.
  const tellSetup = text => { tell(text); el('scriptstatus').textContent = text; };
  const call = async message => {
    const reply = await chrome.runtime.sendNativeMessage('org.literature_helper.verify', message);
    if (!reply?.ok) throw Error(reply?.error || '本机程序未返回有效结果');
    return reply;
  };
  const fail = e => {
    const message = String(e.message || e);
    tell(/host not found|not registered|Specified native messaging host|Access to the specified native messaging host/i.test(message)
      ? '尚未连接本机核验程序。请按页面上方“首次设置与本机连接”的步骤完成设置。' : '未完成核验：' + message);
    el('native-setup').open = true;
  };
  let selectingFolder=false,folderSelectionEpoch=0;
  el('browsefolder').onclick=async()=>{
    if(selectingFolder)return;
    if((typeof running!=='undefined'&&running)||globalThis.verifyingDownloads){el('scriptstatus').textContent='请等待当前任务结束后再选择文件夹。';return;}
    selectingFolder=true;folderSelectionEpoch++;el('browsefolder').disabled=true;
    try {
      if(typeof globalThis.showDirectoryPicker!=='function')throw Error('此浏览器未提供文件夹选择器，请使用 Chrome 或 Edge 打开助手。');
      // Called directly from the user's click; no native host is needed.
      const dir=await globalThis.showDirectoryPicker({id:'literature-helper-folder',mode:'readwrite'});
      let installer;
      try {
        installer=await (await dir.getFileHandle('install_native.py')).getFile();
        const ext=await dir.getDirectoryHandle('extension');await ext.getFileHandle('manifest.json');
      }catch(_){throw Error('请选择包含连接程序和 extension 的“文献下载助手”文件夹。');}
      if(!(await installer.text()).includes('def read_connection_request('))throw Error('所选文件夹是旧版，请选择本次更新后的文件夹。');
      const token=crypto.randomUUID();
      const file=await dir.getFileHandle('connection_request.json',{create:true});
      const writer=await file.createWritable();
      try {await writer.write(JSON.stringify({kind:'literature-helper-connection',extensionID:chrome.runtime.id,selectionToken:token},null,2));await writer.close();}
      catch(e){try{await writer.abort();}catch(_){}throw e;}
      await chrome.storage.local.set({pendingFolderToken:token,selectedFolderName:dir.name,workFolder:''});
      el('workfolder').value='';el('folder-selection').textContent='已选择：'+dir.name;
      el('scriptstatus').textContent='';
      el('connection-summary').textContent='已选择文件夹 · 等待首次连接';el('native-setup').open=true;
    }catch(e){
      el('scriptstatus').textContent=e.name==='AbortError'?'文件夹选择未完成，未更改连接。':('未完成文件夹选择：'+e.message);
    }finally{selectingFolder=false;el('browsefolder').disabled=false;}
  };
  el('loadlatest').onclick=async()=>{
    if((typeof running!=='undefined'&&running)||globalThis.manualRepairOpen||globalThis.verifyingDownloads){tell('请等待当前任务结束后再加载清单。');return;}
    el('loadlatest').disabled=true;
    try {
      const pending=await chrome.storage.local.get?.(['pendingFolderToken'])||{};
      if(pending.pendingFolderToken)throw Error('请先完成刚选文件夹的本机连接并点击检查连接');
      const reply=await call({action:'read_list',workFolder:el('workfolder').value.trim()});
      await globalThis.loadPaperList(reply.data,reply.filename);
    }catch(e){tell('未加载清单：'+e.message+'。也可使用旁边的选择文件按钮。');}
    finally{el('loadlatest').disabled=false;}
  };
  // Not connected yet: open the setup and say so, instead of leaving a closed section nobody notices.
  let connected=false,checking=false;
  const notConnected=()=>{
    connected=false;el('native-setup').open=true;
    el('setup-hint').textContent='第一次使用请先完成下面“首次设置与本机连接”的三步，否则无法加载清单和核验。';el('setup-hint').hidden=false;
  };
  el('ext-id').textContent=chrome.runtime.id;
  el('copy-ext-id').onclick=async()=>{
    try{await navigator.clipboard.writeText(chrome.runtime.id);el('ext-id-status').textContent=' 已复制。';}
    catch(_){el('ext-id-status').textContent=' 自动复制未成功，请手动选中上面的编号复制。';}
  };
  async function checkConnection(quiet=false) {
    const epoch=folderSelectionEpoch;
    try {
      const state=await chrome.storage.local.get?.(['pendingFolderToken','selectedFolderName'])||{};
      const reply = await call({action:'ping'});
      if(selectingFolder||epoch!==folderSelectionEpoch)return;
      if(state.pendingFolderToken&&reply.selectionToken!==state.pendingFolderToken){
        el('native-setup').open=true;
        if(!quiet)tellSetup('浏览器仍连接旧文件夹。请先双击刚选文件夹中的连接程序，再检查连接。');
        return;
      }
      if(state.pendingFolderToken){await chrome.storage.local.set({pendingFolderToken:null,workFolder:reply.folder});el('workfolder').value=reply.folder;}

      if (!el('workfolder').value.trim()) {
        el('workfolder').value = reply.folder;
        await chrome.storage.local.set({workFolder:reply.folder});
      }
      el('connection-summary').textContent='本机已连接 · 设置';el('native-setup').open=false;
      const wasConnected=connected;connected=true;el('setup-hint').hidden=true;
      if(!quiet||(quiet==='auto'&&!wasConnected))tellSetup('本机核验已连接：' + reply.folder);
    } catch (e) {
      if(/host not found|not registered|Specified native messaging host|Access to the specified native messaging host/i.test(String(e.message||e)))notConnected();
      if(!quiet){
        fail(e);
        const message=String(e.message||e);
        el('scriptstatus').textContent=/Native host has exited/i.test(message)
          ? '连接未成功：Native host has exited（本机程序启动后立即退出）。Mac 上多半是助手文件夹放在“下载”“文稿”或“桌面”里：请把整个文件夹放到个人文件夹下（例如 /Users/你的用户名/literature-helper），再双击一次那里的 00_Connect_Verifier.command。'
          : el('verifystatus').textContent;
      }
    }
  }
  el('checknative').onclick=()=>checkConnection();
  // After double-clicking the connector the user comes back to this tab: check again by itself.
  const recheck=async()=>{
    if(connected||checking||document.visibilityState==='hidden')return;
    checking=true;try{await checkConnection('auto');}finally{checking=false;}
  };
  document.addEventListener?.('visibilitychange',recheck);
  globalThis.window?.addEventListener?.('focus',recheck);
  checkConnection(true);
  globalThis.finishDownloads = async () => {
    if(globalThis.manualRepairOpen){tell('请先确认或取消补录，再核验。');return;}
    globalThis.verifyingDownloads=true;
    el('verify').disabled = true;el('start').disabled=true;el('file').disabled=true;
    try {
      let workFolder;
      let reportPath;
      tell('正在本机核验 PDF，请保持本页面打开…');
      const run = async () => {
        reportPath=await globalThis.exportDownloadRecords();
        workFolder=WorkflowScripts.folder(el('workfolder').value);
        const reply = await call({action:'verify', workFolder, reportPath});
        tell(`核验完成：通过 ${reply.verified} 篇；需要你查看 ${reply.needsReview} 篇。结果：${reply.report}。现在可执行第③步。`);
      };
      await navigator.locks.request('literature-pdf-verification', {ifAvailable:true}, async lock => {
        if (!lock) throw Error('已有核验任务正在运行，请等待完成。');
        await run();
      });
    } catch (e) { fail(e); }
    finally { globalThis.verifyingDownloads=false;el('verify').disabled = false;if(typeof running==='undefined'||!running){el('start').disabled=false;el('file').disabled=false;} }
  };
  el('verify').onclick=()=>{if(typeof running!=='undefined'&&running){tell('请等待下载完成，或先停止队列。');return;}return globalThis.finishDownloads();};
})();
