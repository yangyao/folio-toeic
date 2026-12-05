export function configureBackup(readState, restoreState) {
  const key='folio.backup.v1';
  let profile=JSON.parse(localStorage.getItem(key)||'null');
  let busy=false;
  const status=document.querySelector('#sync-status');
  const backup=document.querySelector('#backup');
  const restore=document.querySelector('#restore');
  const code=document.querySelector('#code');
  const persist=()=>localStorage.setItem(key,JSON.stringify(profile));
  function display(message) {
    status.textContent=message;
    backup.textContent=profile?'立即备份':'启用自动备份';
    backup.disabled=restore.disabled=busy;
    code.hidden=!profile;
  }
  async function upload() {
    if(!profile || busy)return;
    busy=true;
    display('正在备份…');
    try {
      while(profile.pending){
        const snapshot=JSON.stringify(readState());
        const response=await fetch('/api/progress',{method:'PUT',headers:{Authorization:'Bearer '+profile.secret,'Content-Type':'application/json'},body:JSON.stringify({revision:profile.revision,state:JSON.parse(snapshot)})});
        if(response.status===409)throw Error('云端已有更新。请用恢复码读取云端进度。本机作答仍保存在此设备。');
        if(!response.ok)throw Error('备份服务暂不可用，进度已保存在本机。');
        profile.revision=(await response.json()).revision;
        profile.pending=snapshot!==JSON.stringify(readState());
        persist();
      }
      display('当前进度已备份。换设备时可用恢复码继续作答。');
    } catch(e){display(e instanceof TypeError?'网络不可用，进度已保存在本机。':e.message);}
    finally{busy=false;display(status.textContent);}
  }
  function changed(){
    if(!profile)return;
    profile.pending=true;persist();void upload();
  }
  backup.onclick=()=>{
    if(!profile){
      const bytes=crypto.getRandomValues(new Uint8Array(24));
      profile={secret:Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(''),revision:0};
    }
    changed();
  };
  code.onclick=()=>prompt('恢复码可读写你的进度，请私下保存。',profile.secret);
  restore.onclick=async()=>{
    const secret=prompt('输入要读取的恢复码',profile?.secret||'')?.trim();
    if(!secret)return;
    if(!/^[0-9a-f]{48}$/.test(secret)){display('恢复码格式有误。');return;}
    busy=true;display('正在读取备份…');
    try {
      const response=await fetch('/api/progress',{headers:{Authorization:'Bearer '+secret},cache:'no-store'});
      if(!response.ok)throw Error(response.status===404?'未找到此恢复码的备份。':'暂时无法读取备份。');
      const data=await response.json();
      if(!confirm('使用云端记录替换本机的答题进度？')){display('已取消恢复。');return;}
      profile={secret,revision:data.revision,pending:false};persist();
      restoreState(data.state);
      display('已恢复云端进度。');
    } catch(e){display(e instanceof TypeError?'网络不可用，请稍后重试。':e.message);}
    finally{busy=false;display(status.textContent);if(profile?.pending)void upload();}
  };
  display(profile?'已启用自动备份。':'当前进度保存在本机。启用备份后可用恢复码换设备续考。');
  const retry=()=>{if(profile?.pending)void upload();};
  window.addEventListener('online',retry);
  retry();
  return changed;
}
