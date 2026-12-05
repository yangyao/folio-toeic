// The active learner and pending writes live only in this tab's memory.
export function cloudProgress(readState, status) {
  let name='', revision=0, pending=false, writing=null, conflict=false;
  const url=n=>'/api/learner?name='+encodeURIComponent(n);
  async function load(n) {
    const r=await fetch(url(n),{cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(r.status===404)return {revision:0,state:{latest:{},session:null}};
    if(!r.ok)throw Error('无法读取云端进度，请重试。');
    return r.json();
  }
  async function upload(){
    try {
      while(pending){
        status('', 'saving');
        const snapshot=JSON.stringify(readState());
        const r=await fetch(url(name),{method:'PUT',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({revision,state:JSON.parse(snapshot)}),signal:AbortSignal.timeout(15000)});
        if(r.status===409){
          const remote=await load(name);
          if(JSON.stringify(remote.state)!==snapshot){
            conflict=true;status('同名档案已更新，本页更改尚未保存。','reload');return;
          }
          revision=remote.revision;
        }else{
          if(!r.ok)throw Error();
          revision=(await r.json()).revision;
        }
        pending=snapshot!==JSON.stringify(readState());
      }
      status('已保存');
    }catch{status('尚未保存，请保持页面打开。','retry');}
  }
  function flush(){
    if(name && pending && !conflict && !writing)writing=upload().finally(()=>{writing=null;});
    return writing;
  }
  window.addEventListener('online',flush);
  window.addEventListener('beforeunload',event=>{if(pending){event.preventDefault();event.returnValue='';}});
  return {
    get name(){return name;},get pending(){return pending;},get conflict(){return conflict;},
    async open(n){
      await writing;
      const result=await load(n);
      return result;
    },
    use(n,rev){name=n;revision=rev;pending=false;conflict=false;status('');},
    save(){if(!name)throw Error('请选择学习者');pending=true;return flush();},flush
  };
}
