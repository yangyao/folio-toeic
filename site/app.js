import {schedule,dueCards,normalizeTerm,recordQuestionReview,dailyQuestions,sentenceWithTerm,meaningOptions} from './vocabulary.js';
import {dayKey,relativeDay,recordAnswer,recordFinish,dayStats,weekStats} from './journal.js';
import {cloudProgress} from './cloud.js';
import {newId} from './id.js';
const app = document.querySelector('#app');
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtExp = value => {
  let html = '', list = null;
  const flush = () => { if (list) { html += '<ul>' + list.join('') + '</ul>'; list = null; } };
  for (const line of escape(value).split('\n')) {
    const item = line.match(/^- (.*)$/);
    if (item) (list ??= []).push('<li>' + item[1].replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>') + '</li>');
    else { flush(); html += line.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>') + '<br>'; }
  }
  flush();
  return html.replace(/<br>$/, '');
};
const button = (label, action, cls='') => `<button class="${cls}" data-action="${escape(action)}">${escape(label)}</button>`;
const names = ['','照片描述','应答问题','简短对话','简短独白','句子填空','短文填空','阅读理解'];
let state = {latest:{},session:null};
let page = 'home', part = 0, set = 'day1', timer;
let bank;
try {
  const response = await fetch('data/catalog.json');
  if (!response.ok) throw Error(response.status);
  bank = await response.json();
} catch (error) {
  app.setAttribute('aria-busy','false');
  app.innerHTML='<section class="panel" role="alert"><p>题库加载失败，请检查网络。</p><button class="primary">重新加载</button></section>';
  app.querySelector('button').onclick=()=>location.reload();
  throw error;
}
const all = Object.entries(bank.catalog).flatMap(([set,rows])=>rows.map(([id,p,n,a])=>({id,set,p,n,a})));
bank.groups={};
const setRequests=new Map();
const loadedSets=new Set();
function loadSet(set){
  if(!setRequests.has(set)){
    const request=fetch('data/sets/'+encodeURIComponent(set)+'.json',{signal:AbortSignal.timeout(30000)})
      .then(response=>{
        if(!response.ok)throw Error(response.status);
        return response.json();
      }).then(data=>{
        for(const question of data.questions)byId.set(question.id,question);
        Object.assign(bank.groups,data.groups);
        loadedSets.add(set);
      }).catch(error=>{setRequests.delete(set);throw error;});
    setRequests.set(set,request);
  }
  return setRequests.get(set);
}
const byId = new Map(all.map(q => [q.id,q]));
const dialog=document.querySelector('#learner-dialog');
const learnerForm=document.querySelector('#learner-form');
const nameButton=document.querySelector('#learner-name');
const syncButton=document.querySelector('#cloud-action');
const navToggle=document.querySelector('#nav-toggle');
const navScrim=document.querySelector('#nav-scrim');
const setNav=open=>{
  document.body.classList.toggle('nav-open',open);
  navScrim.hidden=!open;
  navToggle.setAttribute('aria-expanded',String(open));
  navToggle.setAttribute('aria-label',open?'关闭菜单':'打开菜单');
};
navToggle.onclick=()=>setNav(!document.body.classList.contains('nav-open'));
document.querySelector('#nav-close').onclick=()=>setNav(false);
navScrim.onclick=()=>setNav(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape')setNav(false);});
const cloudStatus=document.querySelector('#cloud-status');
let statusTimer;
const setStatus=(message,action='')=>{
  clearTimeout(statusTimer);
  const saving=action==='saving';
  cloudStatus.textContent=saving?'保存中':message;
  cloudStatus.classList.remove('saving','saved','error');
  if(cloudStatus.textContent){
    cloudStatus.classList.add(saving?'saving':action?'error':'saved');
    cloudStatus.setAttribute('aria-label',saving?'正在保存进度':message);
    if(!saving&&!action)statusTimer=setTimeout(()=>{cloudStatus.textContent='';cloudStatus.removeAttribute('aria-label');cloudStatus.classList.remove('saved');},2600);
  }else cloudStatus.removeAttribute('aria-label');
};
const cloud=cloudProgress(()=>state,(message,action)=>{
  setStatus(message,action);
  syncButton.hidden=!action || action==='saving';
  syncButton.dataset.action=action||'';
  syncButton.textContent=action==='retry'?'重试':action==='reload'?'读取云端':'';
});
const save=()=>cloud.save();
const DEFAULT_GROUP='default';
const groupDialog=document.querySelector('#group-dialog');
const confirmDialog=document.querySelector('#confirm-dialog');
const confirmForm=document.querySelector('#confirm-form');
const confirmTitle=document.querySelector('#confirm-title');
const confirmOk=document.querySelector('#confirm-ok');
let confirmResolve=null;
const askConfirm=(message,label='继续')=>new Promise(resolve=>{
  confirmTitle.textContent=message;
  confirmOk.textContent=label;
  confirmResolve=resolve;
  confirmDialog.showModal();
});
confirmForm.onsubmit=event=>{event.preventDefault();const r=confirmResolve;confirmResolve=null;confirmDialog.close();r?.(true);};
document.querySelector('#confirm-close').onclick=()=>confirmDialog.close();
confirmDialog.addEventListener('close',()=>{const r=confirmResolve;confirmResolve=null;r?.(false);});
const groupForm=document.querySelector('#group-form');
function favGroups(){
  if(!Array.isArray(state.wordGroups)||!state.wordGroups.length)state.wordGroups=[{id:DEFAULT_GROUP,name:'默认分组'}];
  return state.wordGroups;
}
let groupResolve=null;
function openGroupDialog(mode='choose'){
  const choices=document.querySelector('#group-choices');
  document.querySelector('#group-title').textContent=mode==='create'?'新建分组':'收藏到分组';
  document.querySelector('#group-submit').textContent=mode==='create'?'创建分组':'新建并收藏';
  choices.hidden=mode==='create';
  choices.innerHTML=favGroups().map(g=>`<button type="button" class="group-choice" data-group="${g.id}">${escape(g.name)}</button>`).join('');
  groupForm.elements.name.value='';
  document.querySelector('#group-error').textContent='';
  groupDialog.showModal();
  return new Promise(resolve=>{groupResolve=resolve;});
}
document.querySelector('#group-close').onclick=()=>groupDialog.close();
document.querySelector('#group-choices').addEventListener('click',event=>{
  const choice=event.target.closest('[data-group]');if(!choice)return;
  const resolve=groupResolve;groupResolve=null;groupDialog.close();resolve?.(choice.dataset.group);
});
groupDialog.addEventListener('close',()=>{const resolve=groupResolve;groupResolve=null;resolve?.(null);});
groupForm.onsubmit=event=>{
  event.preventDefault();
  const name=groupForm.elements.name.value.trim();
  const error=document.querySelector('#group-error');
  if(!name){error.textContent='请输入分组名称。';return;}
  const groups=favGroups();
  const existing=groups.find(g=>g.name===name);
  if(!existing){groups.push({id:newId(),name});save();}
  const resolve=groupResolve;groupResolve=null;groupDialog.close();resolve?.(existing?.id||groups[groups.length-1].id);
};
const learnerKey='folio.learner.name';
let rememberedName='';
try{rememberedName=localStorage.getItem(learnerKey)||'';}catch{}
let afterSelect=null;
const learnerList=document.querySelector('#learner-list');
const learnerListStatus=document.querySelector('#learner-list-status');
const learnerMore=document.querySelector('#learner-more');
let listRequest=0;
let listCursor=null;
async function loadLearnerNames(append=false){
  const request=++listRequest;
  if(!append)learnerList.replaceChildren();
  learnerMore.hidden=true;
  learnerListStatus.textContent='';
  learnerListStatus.classList.add('sk-inline');
  try{
    const query=new URLSearchParams({list:'1',after:append?listCursor||'':''});
    const response=await fetch('/api/learner?'+query,{cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error(response.status);
    const {names,next}=await response.json();
    if(request!==listRequest || !dialog.open)return;
    for(const name of names){
      const choice=document.createElement('button');
      choice.type='button';
      choice.textContent=name;
      choice.setAttribute('aria-pressed',String(name===cloud.name));
      choice.onclick=()=>{
        if(learnerForm.querySelector('.primary').disabled)return;
        learnerForm.elements.name.value=name;
        learnerForm.requestSubmit();
      };
      learnerList.append(choice);
    }
    listCursor=next;
    learnerMore.hidden=!next;
    if(!append && !names.length)learnerListStatus.textContent='还没有云端学习记录。';
  }catch{
    if(request===listRequest)learnerListStatus.textContent='暂时无法读取名单，可直接输入名字。';
  }finally{
    if(request===listRequest)learnerListStatus.classList.remove('sk-inline');
  }
}
learnerMore.onclick=()=>void loadLearnerNames(true);
async function askName(next=null){
  if(cloud.pending){
    await cloud.flush();
    if(cloud.pending){alert('当前进度尚未保存，请先处理页面顶部的保存提示。');return;}
  }
  afterSelect=next;
  learnerForm.elements.name.value=cloud.name||rememberedName;
  document.querySelector('#learner-error').textContent='';
  dialog.showModal();
  void loadLearnerNames();
}
nameButton.onclick=()=>askName();
document.querySelector('#learner-close').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
function activate(name,data){
  state=data.state;activeCard=null;reviewRound=null;reviewPrompt=null;selectedDay=null;
  cloud.use(name,data.revision);nameButton.textContent=name+' · 切换';
  rememberedName=name;
  try{localStorage.setItem(learnerKey,name);}catch{}
  normalizeFavoriteGroups();
  normalizeFavoriteRound();
}
// 内置词库来源：核心词汇（toeic600）与核心词组（phrases）；这两类卡片不入收藏分组
const BUILTIN_SRCS=new Set(['toeic600','phrases']);
// 旧数据没有分组：收藏词统一归入「默认分组」
function normalizeFavoriteGroups(){
  let changed=false;
  if(!Array.isArray(state.wordGroups)||!state.wordGroups.length){state.wordGroups=[{id:DEFAULT_GROUP,name:'默认分组'}];changed=true;}
  const ids=new Set(state.wordGroups.map(g=>g.id));
  for(const c of state.vocabulary||[]){
    if(c.kind==='word'&&!BUILTIN_SRCS.has(c.src)&&!ids.has(c.group)){c.group=DEFAULT_GROUP;changed=true;}
  }
  if(changed)save();
}
// 收藏分组=整组学习：旧轮次若只含部分词，补齐到该分组当前全部词；已答完的轮次直接结束
function normalizeFavoriteRound(){
  const round=state.wordReview;
  if(!round)return;
  const fav=favoriteGroupOfRound(round);
  if(!fav)return;
  let changed=false;
  const name=favGroups().find(g=>g.id===fav)?.name||'默认分组';
  if(round.fav!==fav){round.fav=fav;changed=true;}
  if(round.group!==name){round.group=name;changed=true;}
  if(!round.queue.some(item=>item.correct===undefined)){delete state.wordReview;save();return;}
  if(round.scope==='due'){if(changed)save();return;}
  const ids=new Set(round.queue.map(item=>item.id));
  const missing=cards().filter(c=>c.kind==='word'&&!BUILTIN_SRCS.has(c.src)&&(c.group||DEFAULT_GROUP)===fav&&!ids.has(c.id));
  if(missing.length){round.queue.push(...missing.map(c=>({id:c.id})));changed=true;}
  if(changed)save();
}
learnerForm.onsubmit=async event=>{
  event.preventDefault();
  const name=learnerForm.elements.name.value.normalize('NFKC').trim();
  if(!name || name.length>48)return;
  const submit=learnerForm.querySelector('.primary');if(submit.disabled)return;
  submit.disabled=true;
  learnerForm.setAttribute('aria-busy','true');
  learnerForm.elements.name.readOnly=true;
  document.querySelector('#learner-error').textContent='';
  try{
    const data=await cloud.open(name);
    if(!dialog.open)return;
    if(cloud.pending)throw Error('旧档案尚未保存，请稍后再切换。');
    // Offer to import legacy progress into an empty cloud profile.
    let imported=false;
    if(!data.revision){
      let old;
      try{old=JSON.parse(localStorage.getItem('folio.progress.v1'));}catch{}
      if(old?.latest && await askConfirm('发现旧版本机记录。将它导入“'+name+'”的空白云端档案？','导入')){
        data.state=old;imported=true;
      }
    }
    activate(name,data);dialog.close();
    if(imported)save();
    const next=afterSelect;afterSelect=null;
    if(next && (!state.session || page==='vocab'))next();else navigate('home');
  }catch{document.querySelector('#learner-error').textContent='未能打开云端档案，请重试。';}
  finally{submit.disabled=false;learnerForm.removeAttribute('aria-busy');learnerForm.elements.name.readOnly=false;}
};
syncButton.onclick=async()=>{
  if(!cloud.conflict){await cloud.flush();return;}
  if(!await askConfirm('放弃本页未保存的更改，读取最新云端进度？','读取云端'))return;
  syncButton.disabled=true;
  syncButton.classList.add('busy-button');
  try{const data=await cloud.open(cloud.name);activate(cloud.name,data);navigate('home');}
  catch{setStatus('读取失败，请重试。','retry');}
  finally{syncButton.disabled=false;syncButton.classList.remove('busy-button');}
};
const filtered = () => all.filter(q => (!part || q.p === part) && (!set || q.set === set));
const wrong = () => all.filter(q => state.latest[q.id] === false);
const papers = Object.entries(bank.sets).filter(([id]) => {
  const rows = all.filter(q => q.set === id);
  return rows.length === 200 && rows.every((q,i) => q.n === i+1 && (i<100 ? q.p<=4 : q.p>=5));
});
let paper = papers[0][0], scope = 'full';
const paperPool = () => all.filter(q => q.set===paper && (scope==='full' || (scope==='listening' ? q.p<=4 : scope==='reading' ? q.p>=5 : q.p===Number(scope))));
let selectedDay = null;
let renderedDay;
function activityTitle(entry) {
  const title=bank.sets[byId.get(entry.first)?.set] || '练习';
  if(entry.mode==='retry')return '错题复习';
  const mode={full:'整卷模考',reading:'阅读模考',listening:'听力模考',practice:'补充练习',daily:'今日练习'}[entry.mode] || ('Part '+entry.mode+' 模考');
  return escape(title)+' · '+escape(mode);
}
function journalCard() {
  const today=new Date();
  renderedDay=dayKey(today);
  const days=Array.from({length:7},(_,i)=>relativeDay(today,i-6));
  const date=days.find(d=>dayKey(d)===selectedDay) || today;
  const isToday=dayKey(date)===renderedDay;
  const stats=dayStats(state.journal,date);
  const {week,streak}=weekStats(state.journal,today);
  const clock=ms=>new Date(ms).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
  const daysHtml=days.map(d=>{
    const key=dayKey(d), active=dayStats(state.journal,d).count>0;
    const label=key===renderedDay?'今天':d.toLocaleDateString('zh-CN',{weekday:'short'});
    return `<button data-action="day:${key}" aria-pressed="${key===dayKey(date)}" aria-label="${key}，${active?'已打卡':'未打卡'}"><small>${label}</small><b class="${active?'lit':''}">${d.getDate()}</b></button>`;
  }).join('');
  const rows=stats.entries.flatMap(entry=>{
    const items=[];
    if(entry.ids.length)items.push({at:entry.at,text:`已答 ${Number(entry.ids.length)} 题${entry.corrected?.length?' · 重新答对 '+Number(entry.corrected.length)+' 题':''}${entry.part?' · 最近作答 Part '+escape(entry.part):''}`});
    if(entry.result)items.push({at:entry.result.at,text:`已完成 · 答对 ${Number(entry.result.score)} / ${Number(entry.result.total)} 题`});
    return items.map(item=>({...item,title:activityTitle(entry)}));
  }).sort((a,b)=>b.at-a.at);
  return `<section class="panel journal"><div class="heading"><h2>${isToday?'今日学习':date.toLocaleDateString('zh-CN',{month:'long',day:'numeric'})+'的学习'}</h2><div>${stats.count?'<strong class="stamp">✓ 已打卡</strong>':''}${isToday?button('开始练习','daily','primary'):''}</div></div>
    <p>${stats.count?`已答 <b>${stats.count}</b> 题${rows.length?` · <span class="muted">最近：${rows[0].title}</span>`:''}`:isToday?'最多 10 题，先复习该复习的错题，再练新题。':'当天没有作答记录。'}</p>
    <div class="week-strip" aria-label="最近七天">${daysHtml}</div><p class="week-stats"><b>本周已学 ${week} 天</b>　<span class="muted">连续 ${streak} 天</span></p>
    ${rows.length?`<details ${isToday?'':'open'} class="journal-log"><summary><span>学习记录</span></summary>${rows.map(r=>`<div class="journal-entry"><time>${clock(r.at)}</time><div><b>${r.title}</b><br>${r.text}</div></div>`).join('')}</details>`:''}</section>`;
}
function home() {
  const latest = state.records || {};
  const next = papers.find(([id])=>!latest[id]) || papers[0];
  const active = state.session;
  const title = active ? bank.sets[byId.get(active.ids[0]).set] : next[1];
  const list = papers.map(([id,name]) => {
    const rows = all.filter(q=>q.set===id);
    const answered = rows.filter(q=>Object.hasOwn(state.latest,q.id)).length;
    const correct = rows.filter(q=>state.latest[q.id]===true).length;
    const meta = latest[id] ? '最近成绩 '+Number(latest[id].score)+'/200' : '200 题 · 120 分钟';
    const bar = answered ? `<i class="group-progress" role="progressbar" aria-label="已答 ${answered} / 200 · 答对 ${correct}" aria-valuenow="${answered}" aria-valuemin="0" aria-valuemax="200" title="已答 ${answered} / 200 · 答对 ${correct}"><b class="w${Math.min(10,Math.round(answered/200*10))}"></b></i>` : '';
    const stat = answered ? `<span class="answered">已答 ${answered}/200 · 答对 ${correct}</span>` : '';
    return `<button class="set" data-action="paper:${id}"><span class="set-label"><span class="set-name"><b>${escape(name)}</b>${stat}</span>${bar}</span><span>${meta}　→</span></button>`;
  }).join('');
  return `<section class="hero"><div class="art" aria-hidden="true"></div><div class="eyebrow">${active?'进行中':'模拟考试'}</div><h1>${escape(title)}</h1><p>${active ? '第 '+(Number(active.i)+1)+' / '+active.ids.length+' 题' : '完整模考 · 听力 45 分钟，阅读 75 分钟'}</p>${active?button('继续作答　→','resume','primary'):button('选择考试范围　→','paper:'+next[0],'primary')}</section>${journalCard()}<section class="panel"><div class="heading"><h2>选择模拟试卷</h2><small>${papers.length} 份完整试卷</small></div>${list}</section>`;
}
function segments(label,group,items,current) {
  return `<fieldset class="segments ${group}"><legend>${label}</legend><div>${items.map(([value,text])=>
    `<label><input type="radio" name="${group}" value="${value}" ${value===current?'checked':''}><span>${group==='section-part'?`<small>Part ${value}</small><b>${escape(names[Number(value)])}</b>`:escape(text)}</span></label>`
  ).join('')}</div></fieldset>`;
}
function briefing() {
  const section=['full','listening','reading'].includes(scope)?scope:'part';
  const pool=paperPool();
  const seconds=pool.reduce((sum,q)=>sum+(q.p<=4?27:45),0);
  const duration=[Math.floor(seconds/60)+' 分钟',seconds%60?(seconds%60)+' 秒':''].filter(Boolean).join(' ');
  const modes=[['full','整卷'],['listening','听力'],['reading','阅读'],['part','单项']];
  const parts=names.slice(1).map((n,i)=>[String(i+1),'Part '+(i+1)+' · '+n]);
  return `<section class="setup">${button('← 选卷','home','back-link')}<h1>${escape(bank.sets[paper])}</h1>
    ${segments('考试范围','scope',modes,section)}
    ${section==='part'?segments('选择题型','section-part',parts,scope):''}
    <div class="exam-total"><b>${pool.length} 题</b><span>${duration}</span></div>
    ${scope==='full'?'<dl class="exam-order"><div><dt>听力</dt><dd>100 题 · 45 分钟</dd></div><div><dt>阅读</dt><dd>100 题 · 75 分钟</dd></div></dl>':''}
    <div class="setup-foot"><p class="muted">${scope==='full'?'听力交卷后锁定。':''}离开后继续计时。</p>${button('开始考试','begin','primary')}</div></section>`;
}
function library() {
  const available=[...new Set(all.filter(q=>q.set===set).map(q=>q.p))].sort();
  const choices=[['0','全套'],...available.map(p=>[String(p),names[p]||('Part '+p)])];
  const list=(() => {
    const cats=[['专项练习',id=>id==='go-0'||/^go-(?:1[1-9]|2[0-5])$/.test(id)||id.startsWith('p')],
      ['迷你试卷',id=>id.startsWith('day')]];
    let out='';
    for(const [label,match] of cats){
      const rows=Object.entries(bank.sets).filter(([id])=>match(id));
      if(rows.length)out+=`<h3>${label}</h3>`+rows.map(([id,name])=>
        `<button data-action="choose-set:${escape(id)}" aria-pressed="${id===set}">${escape(name)}${id===set?' ✓':''}</button>`).join('');
    }
    return out;
  })();
  return `<section class="setup"><h2>补充练习</h2><button class="set-picker" data-action="pick-set" aria-haspopup="dialog"><small>套题</small><b>${escape(bank.sets[set])}</b><span aria-hidden="true">⌄</span></button>
    <dialog id="set-dialog" aria-labelledby="set-title"><div class="heading"><h2 id="set-title">选择套题</h2><button type="button" class="dialog-x" data-action="close-set" aria-label="关闭">×</button></div><div class="set-list">${list}</div></dialog>
    ${segments('题型','library-part',choices,String(part))}
    ${button('开始练习 · '+filtered().length+' 题','practice','primary')}</section>`;
}
async function start(pool,exam=false, mode=null) {
  if (!pool.length) return;
  if(state.session && !await askConfirm('开始新练习将取代尚未完成的进度。')) return;
  const origin=page, learner=cloud.name;
  const version=++renderVersion;
  app.setAttribute('aria-busy','true');
  app.innerHTML='<section class="question" aria-hidden="true"><i class="sk sk-heading"></i><i class="sk sk-row"></i><i class="sk sk-row"></i></section>';
  try{await loadSet(pool[0].set);}
  catch{
    if(version!==renderVersion)return;
    app.setAttribute('aria-busy','false');
    app.innerHTML='<section class="panel" role="alert"><p>试卷加载失败。</p><button class="primary">重试</button></section>';
    app.querySelector('button').onclick=()=>start(pool,exam,mode);
    return;
  }
  if(version!==renderVersion || page!==origin || learner!==cloud.name)return;
  const seconds=pool.reduce((n,q)=>n+(q.p<=4?27:45),0);
  state.session={ids:pool.map(q=>q.id),i:0,answers:{},exam,mode,phase:mode==='full'?'listening':null,end:exam?Date.now()+(mode==='full'?2700:seconds)*1000:0};
  save(); navigate('session');
}
function enterReading(startTime) {
  const s=state.session;
  s.i=100;
  s.phase='reading';
  s.end=startTime+75*60*1000;
  save();
  navigate('session');
}
const mediaFrame=(type,content)=>`<div class="media-frame media-${type}" data-loading aria-busy="true">${content}<button class="media-retry" type="button" hidden>重新加载${type==='photo'?'图片':'音频'}</button></div>`;
const images=files=>files.map(f=>mediaFrame('photo',`<img src="data/images/${encodeURIComponent(f)}" alt="本题参考图片" loading="lazy">`)).join('');
const audioPlayer=file=>mediaFrame('sound',`<audio controls preload="metadata" src="data/audio/${encodeURIComponent(file)}"></audio>`);
function mediaState(event){
  const media=event.target;
  const frame=media.parentElement;
  if(!frame?.classList.contains('media-frame'))return;
  const loading=['waiting','loadstart'].includes(event.type);
  frame.toggleAttribute('data-loading',loading);
  frame.setAttribute('aria-busy',String(loading));
  frame.querySelector('.media-retry').hidden=event.type!=='error';
}
for(const event of ['load','error','loadstart','waiting','loadedmetadata','canplay','playing']){
  app.addEventListener(event,mediaState,true);
}
app.addEventListener('click',event=>{
  const retry=event.target.closest('.media-retry');if(!retry)return;
  const frame=retry.parentElement, media=frame.firstElementChild;
  retry.hidden=true;frame.setAttribute('data-loading','');frame.setAttribute('aria-busy','true');
  if(media.tagName==='AUDIO')media.load();else media.src=media.src;
});

function sessionView() {
  const s=state.session, q=byId.get(s.ids[s.i]), choice=s.answers[q.id];
  const reveal=!!choice&&!s.exam;
  const [passage,figures]=bank.groups[q.g]||['',[]];
  const text=`<div class="english">${escape(passage)}</div>`;
  const material=q.p<=4?(reveal&&passage?`<details><summary>听力原文</summary>${text}</details>`:''):passage?text:'';
  const options=Object.entries(q.opts).map(([k,v])=>{
    const cls=reveal&&k===q.a?'correct':choice===k?(reveal?'incorrect':'chosen'):'';
    return `<button class="option ${cls}" aria-pressed="${choice===k}" data-action="answer:${escape(k)}" ${reveal?'disabled':''}><b>${escape(k)}</b> ${q.p<=2&&!reveal?'':escape(v)}</button>`;
  }).join('');
  return `<div class="heading"><div><div class="eyebrow">${escape(bank.sets[q.set])}　/　PART ${q.p}</div><h2>${names[q.p]}</h2></div><div>${Number(s.i)+1} / ${s.ids.length}　<strong id="clock"></strong></div></div>${material||figures.length?`<article id="passage" class="material"><button class="mobile-jump" data-jump="question">跳到题目 ↓</button>${material}${images(figures)}</article>`:''}<section id="question" class="question">${material||figures.length?'<button class="mobile-jump" data-jump="passage">返回材料 ↑</button>':''}<small>原题 ${q.n}</small>${q.audio?audioPlayer(q.audio):''}${images(q.imgs)}${q.stem && (q.p>2||reveal)?`<p class="english">${escape(q.stem)}</p>`:''}${q.p<=2&&!reveal?`<div class="letter-options">${options}</div>`:options}${reveal?`<p class="feedback"><b>${q.a===choice?'答对了':'正确答案 '+escape(q.a)}</b><br>${q.exp?fmtExp(q.exp):'<span class="muted">本题暂无解析。</span>'}</p>`:''}${vocabTools(q,reveal)}<div class="actions exam-actions">${s.i>(s.phase==='reading'?100:0)?button('上一题','prev'):''}${choice||s.exam?button(s.i+1===s.ids.length?'完成并交卷':s.phase==='listening'&&s.i===99?'提交听力，进入阅读':'下一题　→','next','primary'):''}${button('保存并退出','home')}</div></section>`;
}
const cards = () => state.vocabulary || [];
const wrongWords = () => cards().filter(c=>c.kind==='word' && (c.wrong || (!Object.hasOwn(c,'wrong') && c.misses>0)));
const roundUnit = round => {
  if(round?.wordWrong)return '词';
  if(round?.wrong)return '题';
  const srcs=new Set((round?.queue||[]).map(item=>cards().find(c=>c.id===item.id)?.src));
  return srcs.size===1&&srcs.has('phrases')?'词组':'词';
};
const groupSummary = (title,meta,progress) => `<span class="group-label"><span>${escape(title)} · ${meta}</span>${progress}<i class="group-divider"></i></span>`;

// 内置词库目录：核心词汇 + 核心词组；同一套主题分组模板与整组学习轮次
const CATALOGS={
  core:{src:'toeic600',file:'data/toeic600.json',label:'核心词汇',unit:'词',data:null},
  phrases:{src:'phrases',file:'data/phrases.json',label:'核心词组',unit:'词组',data:null},
};
let vocabTab='core';
const loadCatalog=async key=>{
  const cat=CATALOGS[key];
  if(cat.data)return;
  try{cat.data=await (await fetch(cat.file,{signal:AbortSignal.timeout(20000)})).json();}
  catch{cat.data={topics:[],words:[]};}
};
const catalogBySrc=src=>Object.values(CATALOGS).find(c=>c.src===src);
const builtinWords=()=>Object.values(CATALOGS).flatMap(c=>c.data?.words||[]);
const topicOfTerm=()=>{const m=new Map();for(const w of builtinWords())m.set(normalizeTerm(w.term),w.topic);return m;};
const toeic600Loaded=()=>Object.values(CATALOGS).every(c=>c.data);
const sourceTitle = q => escape(bank.sets[q.set])+' · Part '+q.p+' · 第 '+q.n+' 题';
const cardName = c => c.kind==='question' ? sourceTitle(byId.get(c.source)) : escape(c.term);
let reviewRound=null, reviewPrompt=null;
let activeCard=null, editing=null, wordSource=null, selectedTerm='';
document.addEventListener('pointerdown',event=>{
  if(event.target.closest('button')?.dataset.action?.startsWith('word:')){
    selectedTerm=window.getSelection()?.toString().trim().slice(0,180) || '';
  }
});
const wordDialog=document.querySelector('#word-dialog');
const form=document.querySelector('#word-form');
function addStudyWord(entry,source,context='',group=DEFAULT_GROUP){
  if(cards().some(c=>c.kind==='word' && normalizeTerm(c.term)===normalizeTerm(entry.term)))return false;
  (state.vocabulary ||= []).push({id:newId(),kind:'word',term:entry.term,meaning:entry.meaning,
    context,source,group,due:Date.now(),level:0,misses:0});
  return true;
}
function vocabTools(q,showSuggestions){
  const suggestions=showSuggestions?(q.vocab||[]):[];
  return `<div class="vocab-tools">${button('＋ 记词','word:'+q.id)}</div>${suggestions.length?`<details class="vocab-row"><summary>本题词汇 · ${suggestions.length}</summary>${suggestions.map((entry,index)=>
    `<div class="term-suggestion"><div><b>${escape(entry.term)}</b><br>${escape(entry.meaning)}</div>${button('＋ 收藏','study-word:'+q.id+':'+index)}</div>`).join('')}</details>`:''}`;
}

let wordTargetGroup=null;
function openWord(source,card,group){
  editing=card?.id;
  wordSource=source || null;
  wordTargetGroup=group||null;
  form.reset();
  form.elements.term.value=card?.term || (source?selectedTerm:'') || '';
  form.elements.meaning.value=card?.meaning || '';
  const groupName=wordTargetGroup?favGroups().find(g=>g.id===wordTargetGroup)?.name:'';
  document.querySelector('#word-title').textContent=card?'编辑词条':groupName?`添加词条到「${groupName}」`:'添加词条';
  document.querySelector('#word-error').textContent='';
  selectedTerm='';
  wordDialog.showModal();
  form.elements.term.focus();
}
document.querySelector('#cancel-word').onclick=()=>wordDialog.close();
form.onsubmit=e=>{
  e.preventDefault();
  const term=form.elements.term.value.trim(), meaning=form.elements.meaning.value.trim();
  const error=document.querySelector('#word-error');
  if(!term || !meaning){error.textContent='请填写词条和释义。';return;}
  if(cards().some(c=>c.kind==='word' && c.id!==editing && normalizeTerm(c.term)===normalizeTerm(term))){
    error.textContent='这个词条已在词汇本中。';return;
  }
  const existing=cards().find(c=>c.id===editing);
  if(existing)Object.assign(existing,{term,meaning});
  else (state.vocabulary ||= []).push({id:newId(),kind:'word',term,meaning,source:wordSource,group:wordTargetGroup||DEFAULT_GROUP,due:Date.now(),level:0,misses:0});
  wordTargetGroup=null;
  save();wordDialog.close();
  if(page==='vocab')render();
};
function dueLabel(time){
  if(time<=Date.now())return '待复习';
  return new Date(time).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})+' 复习';
}
function hasUnfinishedRound(){
  const r=state.wordReview||state.questionRound;
  return !!r&&r.queue.some(item=>item.correct===undefined);
}
function favoriteGroupOfRound(round){
  if(!round)return '';
  if(round.fav&&favGroups().some(g=>g.id===round.fav))return round.fav;
  const queueCards=(round.queue||[]).map(item=>cards().find(c=>c.id===item.id)).filter(Boolean);
  if(!queueCards.length||queueCards.some(c=>BUILTIN_SRCS.has(c.src)))return '';
  const ids=new Set(queueCards.map(c=>c.group||DEFAULT_GROUP));
  return ids.size===1?[...ids][0]:'';
}
function roundGroupName(round){
  if(!round)return '';
  if(round.wrong)return round.group||'';
  const fav=favoriteGroupOfRound(round);
  if(fav)return favGroups().find(g=>g.id===fav)?.name||'默认分组';
  if(round.group&&round.group!=='我的收藏')return round.group;
  const topicMap=topicOfTerm();
  const queueCards=(round.queue||[]).map(item=>cards().find(c=>c.id===item.id)).filter(Boolean);
  const counts=new Map();
  for(const c of queueCards){
    const topic=c.topic||(BUILTIN_SRCS.has(c.src)?topicMap.get(normalizeTerm(c.term)):null);
    if(topic)counts.set(topic,(counts.get(topic)||0)+1);
  }
  const best=[...counts].sort((a,b)=>b[1]-a[1])[0];
  const builtin=queueCards.filter(c=>BUILTIN_SRCS.has(c.src)).length;
  return best&&builtin===queueCards.length&&best[1]>=queueCards.length/2?best[0]:'我的收藏';
}
function vocabulary(){
  normalizeFavoriteGroups();
  if(state.wordReview&&!state.wordReview.group&&toeic600Loaded())state.wordReview.group=roundGroupName(state.wordReview);
  normalizeFavoriteRound();
  const wordCards=cards().filter(c=>c.kind==='word');
  const builtinCards=wordCards.filter(c=>BUILTIN_SRCS.has(c.src));
  const userCards=wordCards.filter(c=>!BUILTIN_SRCS.has(c.src));
  const cat=CATALOGS[vocabTab]||CATALOGS.core;
  const catalog=cat.data||{topics:[],words:[]};
  const inReview=new Map(builtinCards.map(c=>[c.src+'|'+normalizeTerm(c.term),c]));
  const candidate=state.wordReview;
  const round=candidate&&candidate.queue.some(item=>item.correct===undefined)?candidate:null;
  const roundFav=favoriteGroupOfRound(round);
  const roundGroup=roundGroupName(round);

  const roundStats=r=>{
    const main=r.queue.filter(item=>!item.retry);
    const answered=main.filter(item=>item.correct!==undefined).length;
    return {main,answered,retryPending:r.queue.filter(item=>item.retry&&item.correct===undefined).length,
      mainUnanswered:main.length-answered};
  };

  // 统一学习面板：大数字 + 进度说明 + 操作区
  const studyPanel=(count,label,info,inner)=>
    `<section class="panel"><b class="metric">${count}</b> ${label}<p class="muted">${info}</p><div>${inner}</div></section>`;

  // 分组 = 学习单元；主题分组与收藏分组共用同一模板
  const groupView=(title,unit,{total,learned,open=false,current=false,groupId,studyAction})=>{
    const unlearned=total-learned;
    const isCurrent=current&&!!round;
    const stats=isCurrent?roundStats(round):null;
    const addBtn=groupId?button('＋ 添加词汇','fav-add:'+groupId):'';
    const withAdd=part=>groupId?`<div class="row-actions">${part}${addBtn}</div>`:part;
    const inner=isCurrent?reviewProgress(round)+button('继续本轮','review','primary')
      :total===0?withAdd('<p class="muted">这个分组还没有词条。</p>')
      :unlearned>0?withAdd(button('学习本组',studyAction,'primary'))
      :withAdd(button('再学一遍',studyAction,'primary'));
    const retryOnly=isCurrent&&!stats.mainUnanswered;
    const count=isCurrent?(retryOnly?stats.retryPending:stats.mainUnanswered):unlearned>0?unlearned:total;
    const label=isCurrent?(retryOnly?`${unit}待重练`:`${unit}待学`):unlearned>0?`${unit}待学`:`${unit}已学`;
    const info=isCurrent?`学习中 · 全组 ${total} ${unit}`:`本组 · 已学 ${learned} / ${total} ${unit}`;
    const progress=total?`<i class="group-progress" role="progressbar" aria-label="已学 ${learned} / ${total} ${unit}" aria-valuenow="${learned}" aria-valuemin="0" aria-valuemax="${total}" title="已学 ${learned} / ${total} ${unit}"><b class="w${Math.min(10,Math.round(learned/total*10))}"></b></i>`:'';
    return `<details class="vocab-topic"${open?' open':''}><summary>${groupSummary(title,`${total} ${unit}`,progress)}</summary>${studyPanel(count,label,info,inner)}</details>`;
  };

  // 学过 = 在学习轮次里答过（答对或答错都算）；内置主题查词条对应卡片，收藏分组直接看卡片
  const studiedBuiltin=word=>{
    const c=inReview.get(cat.src+'|'+normalizeTerm(word.term));
    return !!c&&(c.level>0||c.misses>0);
  };
  const studiedCard=c=>c.level>0||c.misses>0;
  const topicGroups=catalog.topics.map(t=>{
    const words=catalog.words.filter(w=>w.topic===t.title);
    return groupView(t.title,cat.unit,{total:words.length,learned:words.filter(studiedBuiltin).length,
      current:!roundFav&&roundGroup===t.title,
      studyAction:'builtin-study:'+encodeURIComponent(cat.src+':'+t.title)});
  }).join('');

  const mineGroups=favGroups().map(g=>{
    const groupCards=userCards.filter(c=>(c.group||DEFAULT_GROUP)===g.id);
    return groupView(g.name,'词',{total:groupCards.length,learned:groupCards.filter(studiedCard).length,
      open:g.id===DEFAULT_GROUP,current:roundFav===g.id,groupId:g.id,
      studyAction:'fav-study:'+g.id});
  }).join('');

  const mine=`<div class="vocab-tools">${button('＋ 新建分组','group-new')}</div>${mineGroups}`;

  const vocabSkeleton=()=>`<div class="vocab-skeleton" aria-hidden="true"><i class="sk sk-line"></i><i class="sk sk-row"></i><i class="sk sk-row"></i><i class="sk sk-row"></i><i class="sk sk-row"></i><i class="sk sk-row"></i></div>`;

  const stats=round?roundStats(round):null;
  const retryOnly=!!stats&&!stats.mainUnanswered;
  // 顶部面板与当前页签同口径
  const scopeWords=vocabTab==='mine'?userCards:catalog.words;
  const scopeName=vocabTab==='mine'?'我的收藏':cat.label;
  const scopeUnit=vocabTab==='mine'?'词':cat.unit;
  const scopeLearned=vocabTab==='mine'?userCards.filter(studiedCard).length:scopeWords.filter(studiedBuiltin).length;
  const scopeTotal=scopeWords.length;
  const scopeUnlearned=scopeTotal-scopeLearned;
  const topCount=round?(retryOnly?stats.retryPending:stats.mainUnanswered)
    :scopeUnlearned>0?scopeUnlearned:scopeTotal-scopeUnlearned;
  const topLabel=round?(retryOnly?`${roundUnit(round)}待重练`:`${roundUnit(round)}待学`)
    :scopeUnlearned>0?`${scopeUnit}待学`:`${scopeUnit}已学`;
  const topInfo=round?`学习中：${escape(roundGroup)}`
    :vocabTab==='mine'?`我的收藏 · 共 ${userCards.length} 词`
    :`${cat.label} · 已学 ${scopeLearned} / ${scopeTotal} ${scopeUnit}`;
  const top=studyPanel(topCount,topLabel,topInfo,
    round?reviewProgress(round)+button('继续本轮','review','primary')
         :'');

  const tabBtn=key=>{const c=CATALOGS[key];const n=c.data?c.data.words.length:null;
    return button(n==null?c.label:`${c.label} · ${n}`,'vocab-tab:'+key,'vocab-tab'+(vocabTab===key?' active':''));};

  return `<section class="setup">${top}
    <div class="vocab-card">
      <div class="vocab-tabs">${tabBtn('core')}${tabBtn('phrases')}${button(`我的收藏 · ${userCards.length}`,'vocab-tab:mine','vocab-tab'+(vocabTab==='mine'?' active':''))}</div>
      ${vocabTab==='mine'?mine:(catalog.words.length?topicGroups:vocabSkeleton())}
    </div></section>`;
}
function wordPrompt(card){
  if(reviewPrompt?.id===card.id)return reviewPrompt;
  const q=byId.get(card.source);
  const passage=bank.groups[q?.g]?.[0];
  const context=sentenceWithTerm(card.term,card.context,q?.stem,passage);
  const options=card.level>0 && context?[]:meaningOptions(card,cards().filter(c=>c.kind==='word'));
  return reviewPrompt={id:card.id,context,options};
}
function gradeWord(value,selected=false){
  if(page!=='review' || currentReviewItem()?.correct!==undefined)return;
  const card=cards().find(c=>c.id===activeCard);
  if(card?.kind!=='word')return;
  const prompt=wordPrompt(card);
  const correct=value!==null && (selected
    ? prompt.options[value]===card.meaning
    : normalizeTerm(value)===normalizeTerm(card.term));
  gradeReviewCard(card,correct);
}
function currentReviewItem(){
  return reviewRound?.queue[reviewRound.index];
}
function gradeReviewCard(card,correct){
  const item=currentReviewItem();
  if(!item || item.correct!==undefined)return;
  item.correct=correct;
  if(!item.retry){
    schedule(card,correct);
    if(card.kind==='word')card.wrong=!correct;
    if(!correct && card.kind==='word')reviewRound.queue.splice(reviewRound.index+3,0,{id:card.id,retry:true});
    if(card.kind==='question' && reviewRound.wrong && correct)state.latest[card.source]=true;
  }
  save();
  render();
  app.querySelector('[data-action=review-next]')?.focus();
}
function reviewProgress(round,showGroup=false){
  const group=showGroup?roundGroupName(round):'';
  const unit=roundUnit(round);
  const main=round.queue.filter(item=>!item.retry);
  const completed=main.filter(item=>item.correct!==undefined).length;
  const retryPending=round.queue.filter(item=>item.retry&&item.correct===undefined).length;
  return `<div class="review-progress">
    ${group?`<div class="review-group">学习中：${escape(group)}</div>`:''}
    <div class="review-progress-label"><b>本轮进度</b><span>首轮已答 ${completed} / ${main.length} ${unit}${retryPending?` · 待重练 ${retryPending} ${unit}`:''}</span></div>
    <div class="review-steps" aria-hidden="true">${main.map(item=>`<i class="${item.correct===undefined?'':item.correct?'passed':'missed'}"></i>`).join('')}</div>
  </div>`;
}
app.addEventListener('submit',event=>{
  if(event.target.id!=='word-review-answer')return;
  event.preventDefault();
  gradeWord(event.target.elements.answer.value);
});
function reviewView(){
  if(!reviewRound){
    if(state.wordReview)reviewRound=state.wordReview;
    else if(state.questionRound)reviewRound=state.questionRound;
  }
  const active=currentReviewItem();
  if(active&&!activeCard)activeCard=active.id;
  const card=cards().find(c=>c.id===activeCard);
  if(!card){
    const main=reviewRound.queue.filter(item=>!item.retry);
    const retries=reviewRound.queue.filter(item=>item.retry && item.correct);
    return `<section class="setup"><h2>本轮学习完成</h2>${reviewProgress(reviewRound,true)}<p>首次答对 ${main.filter(item=>item.correct).length} / ${main.length} ${roundUnit(reviewRound)}${retries.length?' · 重练答对 '+retries.length+' '+roundUnit(reviewRound):''}</p>${button(reviewRound.wrong?'返回错题本':'返回词汇本',reviewRound.wrong?'wrong':'vocab','primary')}</section>`;
  }
  const item=currentReviewItem();
  const q=byId.get(card.source);
  let front,back;
  if(card.kind==='question'){
    const [text,figures]=bank.groups[q.g]||['',[]];
    front=`<small>${sourceTitle(q)}</small>${images(figures)}${images(q.imgs)}${q.audio?audioPlayer(q.audio):''}
    ${q.p>=5&&text?`<p class="english">${escape(text)}</p>`:''}${q.p>2?`<p class="english">${escape(q.stem)}</p>`:''}
    ${Object.entries(q.opts).map(([key,text])=>button(q.p<=2?key:key+'　'+text,'recall:'+key,'option')).join('')}`;
    back=`<b>${item.correct?'答对了':'答错了'} · 正确答案 ${escape(q.a)}</b><p>${escape(q.opts[q.a])}</p>${q.exp?fmtExp(q.exp):'<p class="muted">本题暂无解析。</p>'}`;
  }else{
    const {context,options}=wordPrompt(card);
    front=options.length
      ? `<p class="muted">选择词义</p><h2 class="english">${escape(card.term)}</h2>${options.map((option,i)=>button(option,'word-answer:'+i,'option')).join('')}`
      : `<p class="muted">${context?'原句填空':'根据释义写出英文'}</p>${context?`<p class="english">${escape(context.blank)}</p>`:''}<p>${escape(card.meaning)}</p><form id="word-review-answer"><input name="answer" aria-label="英文答案" required autocomplete="off" autocapitalize="none" spellcheck="false"><button class="primary">提交答案</button></form>`;
    front+=button('不会','word-skip');
    back=`<p class="review-verdict" role="status">${item.correct?'答对了':'正确答案'}</p><h2 class="english">${escape(card.term)}</h2><p>${escape(card.meaning)}</p>${context?`<p class="muted">${escape(context.original)}</p>`:''}${q?`<small>${sourceTitle(q)}</small>`:''}`;
  }
  const done=item.correct!==undefined;
  return `<section class="setup">${button(reviewRound.wrong?'← 错题本':'← 词汇本',reviewRound.wrong?'wrong':'vocab','back-link')}
    ${reviewProgress(reviewRound,true)}
    ${item.retry?'<p class="muted">重练错词</p>':''}
    <article class="panel review-card">${done?back:front}
    ${done?button(reviewRound.index+1===reviewRound.queue.length?'完成本轮':'下一张','review-next','primary review-next'):''}</article></section>`;
}
async function startReview(){
  const learner=cloud.name;
  if(page!=='vocab' || cloud.name!==learner)return;
  reviewRound=state.wordReview;
  if(reviewRound&&!reviewRound.group)reviewRound.group=roundGroupName(reviewRound);
  if(!reviewRound){
    reviewRound={queue:dueCards(cards().filter(c=>c.kind==='word')).slice(0,5).map(c=>({id:c.id})),index:0};
    reviewRound.group='我的收藏';
    if(reviewRound.queue.length){state.wordReview=reviewRound;save();}
  }
  nextCard();
}
function nextCard(){
  while(currentReviewItem() && !cards().some(c=>c.id===currentReviewItem().id)){
    reviewRound.queue.splice(reviewRound.index,1);
  }
  activeCard=currentReviewItem()?.id;
  reviewPrompt=null;
  if(!activeCard){
    if(reviewRound?.wrong){delete state.questionRound;}
    else if(state.wordReview){delete state.wordReview;}
    save();
  }
  navigate('review');
}
function repeatMiss(id){
  const card=cards().find(c=>c.kind==='question' && c.source===id);
  if(card)schedule(card,false);
}
function finish(date=new Date()) {
  const s=state.session;
  if(!s)return;
  for(const id of s.ids) state.latest[id]=byId.get(id).a===s.answers[id];
  if(s.exam)for(const id of Object.keys(s.answers)){
    recordQuestionReview(state,id,state.latest[id]);
    if(!state.latest[id])repeatMiss(id);
  }
  recordFinish(state,s.ids.filter(id=>state.latest[id]).length,date);
  state.last={ids:s.ids,answers:s.answers,mode:s.mode,exam:s.exam};
  if(s.mode==='full'){
    state.records ||= {};
    state.records[byId.get(s.ids[0]).set]={score:s.ids.filter(id=>state.latest[id]).length};
  }
  state.session=null; save(); navigate('result');
}
function result() {
  const {ids,answers}=state.last;
  const misses=ids.map(id=>byId.get(id)).filter(q=>answers[q.id]!==q.a);
  return `<h2>${state.last.exam ? escape(bank.sets[byId.get(ids[0]).set])+' · 模考成绩' : '本次练习结果'}</h2>${state.last.mode==='full'?['听力','阅读'].map((label,i)=>label+' '+ids.slice(i*100,i*100+100).filter(id=>answers[id]===byId.get(id).a).length+' / 100').join('　'):''}<div class="metric">${ids.length-misses.length} / ${ids.length}</div>${button('返回首页','home','primary')}<h3>错题回顾 · ${misses.length}</h3>${misses.map(q=>`<details><summary>Part ${q.p} · ${escape(bank.sets[q.set])} · 第 ${q.n} 题</summary><p>${escape(q.stem)}</p><p>你的答案 ${escape(answers[q.id]||'未作答')}　正解 ${escape(q.a)} · ${escape(q.opts[q.a])}</p>${q.exp?fmtExp(q.exp):'<p class="muted">本题暂无解析。</p>'}${vocabTools(q,true)}</details>`).join('')}`;
}
let wrongLimit=20;
function wrongView(){
  const questions=wrong().map(q=>byId.get(q.id));
  const words=wrongWords();
  const list=[...questions,...words];
  const round=state.questionRound&&state.questionRound.queue.some(item=>item.correct===undefined)?state.questionRound:null;
  const bySource=new Map();
  for(const q of questions){
    if(!bySource.has(q.set))bySource.set(q.set,[]);
    bySource.get(q.set).push(q);
  }
  const studyPanel=(count,label,info,inner)=>
    `<section class="panel"><b class="metric">${count}</b> ${label}<p class="muted">${info}</p><div>${inner}</div></section>`;
  const progressBar=(cleared,total,name)=>total?`<i class="group-progress" role="progressbar" aria-label="${escape(name)} · 已清 ${cleared} / ${total}" aria-valuenow="${cleared}" aria-valuemin="0" aria-valuemax="${total}" title="已清 ${cleared} / ${total}"><b class="w${Math.min(10,Math.round(cleared/total*10))}"></b></i>`:'';
  let clearedTotal=0;
  const questionGroups=[...bySource.entries()].map(([setId,qs])=>{
    const name=bank.sets[setId];
    const cleared=all.filter(q=>q.set===setId && state.latest[q.id]===true && state.questionReview?.[q.id]?.misses>0).length;
    clearedTotal+=cleared;
    const isCurrent=!!round&&round.group===name;
    const inner=isCurrent
      ?reviewProgress(round)+button('继续本轮','review','primary')
      :button('学习本组','wrong-study:'+setId,'primary');
    const count=isCurrent?round.queue.filter(item=>item.correct===undefined).length:qs.length;
    const label=isCurrent?`${roundUnit(round)}待学`:'题待学';
    const info=isCurrent?`学习中 · 全组 ${qs.length} 题`:`错题 · 共 ${qs.length} 题`;
    const rows=qs.map(q=>`<details class="vocab-row"><summary>${sourceTitle(q)}</summary><p>${escape(q.stem)}</p><p>正确答案 ${escape(q.a)} · ${escape(q.opts[q.a])}</p>${vocabTools(q,true)}</details>`).join('');
    return `<details class="vocab-topic"${isCurrent?' open':''}><summary>${groupSummary(name,`${qs.length} 题`,progressBar(cleared,cleared+qs.length,name))}</summary>${studyPanel(count,label,info,inner)}${rows}</details>`;
  }).join('');
  const clearedWords=cards().filter(c=>c.kind==='word' && c.wrong===false && c.misses>0).length;
  const wordGroup=words.length?(()=>{
    const name='错词';
    clearedTotal+=clearedWords;
    const isCurrent=!!round&&round.group===name;
    const inner=isCurrent
      ?reviewProgress(round)+button('继续本轮','review','primary')
      :button('学习本组','wrong-word-study','primary');
    const count=isCurrent?round.queue.filter(item=>item.correct===undefined).length:words.length;
    const label=isCurrent?`${roundUnit(round)}待学`:'词待学';
    const info=isCurrent?`学习中 · 全组 ${words.length} 词`:`错词 · 共 ${words.length} 词`;
    const rows=words.map(c=>`<details class="vocab-row"><summary>${cardName(c)}</summary><p>${escape(c.meaning)}</p>${c.context?`<p class="muted">${escape(c.context)}</p>`:''}</details>`).join('');
    return `<details class="vocab-topic"${isCurrent?' open':''}><summary>${groupSummary(name,`${words.length} 词`,progressBar(clearedWords,clearedWords+words.length,name))}</summary>${studyPanel(count,label,info,inner)}${rows}</details>`;
  })():'';
  const top=round
    ?studyPanel(round.queue.filter(item=>item.correct===undefined).length,`${roundUnit(round)}待学`,
      `学习中：${escape(round.group)}`,reviewProgress(round)+button('继续本轮','review','primary'))
    :studyPanel(list.length,'项待学',`错题本 · 已清 ${clearedTotal} / ${clearedTotal+list.length}`,'');
  return `<section class="setup">${top}
    <div class="vocab-card">${questionGroups+wordGroup||'<p class="muted">错题本现在是空的。</p>'}</div></section>`;
}
function tick(){
  const s=state.session;
  if(!s?.exam)return;
  const t=Math.ceil((s.end-Date.now())/1000);
  if(t<=0){
    if(s.phase==='listening' && Date.now()<s.end+75*60*1000)enterReading(s.end);
    else finish(new Date(s.end+(s.phase==='listening'?75*60*1000:0)));
    return;
  }
  const clock=document.querySelector('#clock');
  if(clock)clock.textContent=Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
}
let renderVersion=0;
function detailsForPage(){
  if(page==='session')return [state.session?.ids[state.session.i]];
  if(page==='review'){
    const card=cards().find(c=>c.id===activeCard);
    return card?.kind==='question' || (card?.level>0 && !sentenceWithTerm(card.term,card.context))?[card.source]:[];
  }
  if(page==='wrong')return [...wrong().map(q=>q.id),...wrongWords().map(c=>c.source).filter(Boolean)];
  if(page==='result')return state.last.ids;
  return [];
}
function render(playNext=false){
  const version=++renderVersion;
  app.dataset.page=page;
  clearInterval(timer);
  document.querySelectorAll('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav===page));
  const missing=[...new Set(detailsForPage().map(id=>byId.get(id)?.set).filter(set=>set&&!loadedSets.has(set)))];
  if(missing.length){
    app.setAttribute('aria-busy','true');
    app.innerHTML='<section class="question" aria-hidden="true"><i class="sk sk-heading"></i><i class="sk sk-row"></i><i class="sk sk-row"></i></section>';
    Promise.all(missing.map(loadSet)).then(()=>{
      if(version===renderVersion)render(playNext);
    }).catch(()=>{
      if(version!==renderVersion)return;
      app.setAttribute('aria-busy','false');
      app.innerHTML='<section class="panel" role="alert"><p>题目加载失败。</p><button class="primary">重试</button></section>';
      app.querySelector('button').onclick=render;
    });
    return;
  }
  app.setAttribute('aria-busy','false');
  if(page==='vocab'){
    if(!toeic600Loaded()){const v=renderVersion;Promise.all([loadCatalog('core'),loadCatalog('phrases')]).then(()=>{if(v===renderVersion&&page==='vocab')render();});}
    app.innerHTML=vocabulary();
  }
  if(page==='review')app.innerHTML=reviewView();
  if(page==='brief')app.innerHTML=briefing();
  if(page==='home')app.innerHTML=home();
  if(page==='bank')app.innerHTML=library();
  if(page==='wrong')app.innerHTML=wrongView();
  if(page==='result')app.innerHTML=result();
  if(page==='session'){
    const previous=app.querySelector('audio');
    const wasPlaying=previous && !previous.paused && !previous.ended;
    const position=previous?.currentTime || 0;
    app.innerHTML=sessionView();
    const player=app.querySelector('audio');
    if(player){
      const shared=previous?.src===player.src;
      if(shared && position)player.currentTime=position;
      if((playNext && !shared) || (shared && wasPlaying)){
        player.play().catch(()=>{}); // Native controls remain available if playback is blocked.
      }
    }
  }
  if(state.session?.exam){timer=setInterval(tick,500);tick();}
}
function navigate(to,playNext=false){selectedDay=null;page=to;syncHash();render(playNext);window.scrollTo(0,0);}
function syncHash(){
  const target=page==='brief'?`#/brief/${encodeURIComponent(paper)}/${scope}`:`#/${page}`;
  if(location.hash!==target){suppressRoute=true;location.hash=target;}
}
let suppressRoute=false;
function applyRoute(){
  const [name,arg1,arg2]=location.hash.replace(/^#\/?/,'').split('/').map(s=>decodeURIComponent(s));
  const known=['home','bank','wrong','vocab','brief','session','result','review'];
  let to=known.includes(name)?name:'home';
  if(to==='brief'&&papers.some(([id])=>id===arg1)){paper=arg1;if(arg2)scope=arg2;}
  if(to==='session'&&!state.session)to='home';
  if(to==='result'&&!state.last)to='home';
  if(to==='review'&&!state.wordReview&&!state.questionRound)to='home';
  navigate(to);
}
window.addEventListener('hashchange',()=>{if(suppressRoute)suppressRoute=false;else applyRoute();});
document.addEventListener('change',e=>{
  const {name,value}=e.target;
  if(name==='scope')scope=value==='part'?'1':value;
  else if(name==='section-part')scope=value;
  else if(name==='library-part')part=Number(value);
  else return;
  render();
  document.querySelector(`input[name="${name}"]:checked`)?.focus({preventScroll:true});
});
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.jump){
    document.getElementById(b.dataset.jump)?.scrollIntoView({block:'start'});
    return;
  }
  if(!b.dataset.action && !b.dataset.nav)return;
  const [action,value,index]=(b.dataset.action||b.dataset.nav||'').split(':');
  if(!cloud.name && ['begin','practice','retry','word','review','daily'].includes(action)){
    void askName(()=>b.click());return;
  }
  const s=state.session;
  if(s?.exam && s.end<=Date.now()){tick();return;}
  switch(action){
    case 'edit':{const c=cards().find(c=>c.id===value);openWord(c.source,c);break;}
    case 'remove':if(await askConfirm('从词汇本中移除这张卡片？','移除')){state.vocabulary=cards().filter(c=>c.id!==value);save();render();}break;
    case 'daily':{
      const ordered=[...all.filter(q=>q.set!=='go-0'),...all.filter(q=>q.set==='go-0')];
      const round=dailyQuestions(ordered,state);
      if(round.length)start(round,false,'daily');
      else alert('今天没有该复习的错题或未做的新题。');
      break;
    }

    case 'vocab-tab':vocabTab=value;render();break;
    case 'toeic-review':{
      if(hasUnfinishedRound()&&!await askConfirm('当前分组还没学完，开始新的分组会放弃当前进度。','开始新分组'))break;
      const group=decodeURIComponent(value);
      const terms=new Set(builtinWords().filter(x=>x.topic===group).map(x=>normalizeTerm(x.term)));
      const queue=dueCards(cards().filter(c=>c.kind==='word'&&BUILTIN_SRCS.has(c.src)&&terms.has(normalizeTerm(c.term))))
        .sort((a,b)=>a.due-b.due).map(c=>({id:c.id}));
      if(!queue.length){render();break;}
      delete state.questionRound;
      reviewRound={queue,index:0,group};
      state.wordReview=reviewRound;
      save();
      nextCard();
      break;
    }
    case 'fav-study':
    case 'fav-review':{
      if(hasUnfinishedRound()&&!await askConfirm('当前分组还没学完，开始新的分组会放弃当前进度。','开始新分组'))break;
      const group=favGroups().find(g=>g.id===value);
      if(!group)break;
      const pool=cards().filter(c=>c.kind==='word'&&!BUILTIN_SRCS.has(c.src)&&(c.group||DEFAULT_GROUP)===group.id);
      const scope=action==='fav-study'?'all':'due';
      const queue=(scope==='all'?pool:dueCards(pool))
        .sort((a,b)=>a.due-b.due).map(c=>({id:c.id}));
      if(!queue.length)break;
      group.at=Date.now();
      reviewRound={queue,index:0,group:group.name,fav:group.id,scope};
      state.wordReview=reviewRound;
      save();
      nextCard();
      break;
    }
    case 'fav-add':openWord(null,null,value);break;
    case 'word':{
      const groups=favGroups();
      const gid=groups.length>1?await openGroupDialog('choose'):groups[0].id;
      if(!gid)break;
      openWord(value,null,gid);
      break;
    }
    case 'group-new':{
      const id=await openGroupDialog('create');
      if(id)render();
      break;
    }
    case 'builtin-study':{
      if(hasUnfinishedRound()&&!await askConfirm('当前分组还没学完，开始新的分组会放弃当前进度。','开始新分组'))break;
      const [src,topic]=decodeURIComponent(value).split(':');
      const cat=catalogBySrc(src);
      const words=(cat?.data?.words||[]).filter(x=>x.topic===topic);
      for(const w of words){
        if(!cards().some(c=>BUILTIN_SRCS.has(c.src)&&normalizeTerm(c.term)===normalizeTerm(w.term))){
          (state.vocabulary||=[]).push({id:newId(),kind:'word',src,term:w.term,meaning:w.zh||'',
            context:w.ex||'',due:Date.now(),level:0,misses:0});
        }
      }
      save();
      const ids=cards().filter(c=>c.src===src&&words.some(w=>normalizeTerm(w.term)===normalizeTerm(c.term))).map(c=>c.id);
      delete state.questionRound;
      reviewRound={queue:ids.map(id=>({id})),index:0,group:topic};
      state.wordReview=reviewRound;
      save();
      nextCard();
      break;
    }
    case 'study-word':{
      if(b.disabled)break;
      const q=byId.get(value);
      const entry=q?.vocab?.[Number(index)];
      if(!entry)break;
      const groups=favGroups();
      const gid=groups.length>1?await openGroupDialog('choose'):groups[0].id;
      if(!gid)break;
      if(addStudyWord(entry,q.id,q.stem,gid))save();
      b.textContent='已收藏';b.disabled=true;break;
    }
    case 'review':{
      if(!reviewRound&&state.questionRound){reviewRound=state.questionRound;nextCard();break;}
      void startReview();break;
    }
    case 'review-next':reviewRound.index++;nextCard();if(state.wordReview||state.questionRound)save();break;
    case 'word-answer':gradeWord(Number(value),true);break;
    case 'word-skip':gradeWord(null);break;
    case 'recall':{
      const c=cards().find(c=>c.id===activeCard);
      gradeReviewCard(c,byId.get(c.source).a===value);break;
    }
    case 'vocab':case 'home':case 'wrong':case 'bank':setNav(false);navigate(action);break;
    case 'day':selectedDay=value;render();document.querySelector('[data-action="day:'+value+'"]')?.focus({preventScroll:true});break;
    case 'pick-set':document.querySelector('#set-dialog').showModal();break;
    case 'close-set':document.querySelector('#set-dialog').close();break;
    case 'choose-set':set=value;part=0;render();document.querySelector('.set-picker').focus();break;
    case 'result':navigate('result');break;
    case 'paper':paper=value;scope='full';navigate('brief');break;
    case 'begin':start(paperPool(),true,scope);break;
    case 'resume':navigate('session');break;
    case 'wrong-study':{
      if(hasUnfinishedRound()&&!await askConfirm('当前分组还没学完，开始新的分组会放弃当前进度。','开始新分组'))break;
      const setId=value;
      const ids=wrong().filter(q=>q.set===setId).map(q=>q.id);
      if(!ids.length)break;
      const roundCards=ids.map(id=>{
        let c=cards().find(c=>c.kind==='question'&&c.source===id);
        if(!c){c={id:newId(),kind:'question',source:id,due:Date.now(),level:0,misses:0};(state.vocabulary||=[]).push(c);}
        return c;
      });
      delete state.wordReview;
      reviewRound={queue:roundCards.map(c=>({id:c.id})),index:0,group:bank.sets[setId],wrong:true};
      state.questionRound={queue:reviewRound.queue,index:0,group:reviewRound.group,wrong:true};
      save();
      nextCard();
      break;
    }
    case 'wrong-word-study':{
      if(hasUnfinishedRound()&&!await askConfirm('当前分组还没学完，开始新的分组会放弃当前进度。','开始新分组'))break;
      const pool=wrongWords();
      if(!pool.length)break;
      delete state.wordReview;
      reviewRound={queue:pool.map(c=>({id:c.id})),index:0,group:'错词',wrong:true,wordWrong:true};
      state.questionRound={queue:reviewRound.queue,index:0,group:reviewRound.group,wrong:true,wordWrong:true};
      save();
      nextCard();
      break;
    }
    case 'practice':start(filtered());break;
    case 'answer':{
      const id=s.ids[s.i];s.answers[id]=value;
      recordAnswer(state,byId.get(id),value);
      if(!s.exam){
        state.latest[id]=byId.get(id).a===value;
        recordQuestionReview(state,id,state.latest[id]);
        if(!state.latest[id])repeatMiss(id);
      }
      save();
      if(s.exam){
        for(const option of document.querySelectorAll('.option')){
          const selected=option.dataset.action==='answer:'+value;
          option.classList.toggle('chosen',selected);
          option.setAttribute('aria-pressed',String(selected));
        }
      } else render();
      break;
    }
    case 'prev':s.i--;save();navigate('session');break;
    case 'next':
      if(s.phase==='listening' && s.i===99){
        if(await askConfirm('提交听力答案并开始阅读计时？','提交听力'))enterReading(Date.now());
      }else if(s.i+1===s.ids.length){
        if(!s.exam || await askConfirm('确定交卷？未作答的题目将计为错题。','交卷'))finish();
      }
      else{s.i++;save();navigate('session',true);}
      break;
  }
});
if(rememberedName){
  try{
    activate(rememberedName,await cloud.open(rememberedName));
  }catch{
    setStatus('暂时无法读取云端档案，点「选择学习者」可重试。','retry');
  }
}
app.removeAttribute('aria-label');
app.setAttribute('aria-busy','false');
document.querySelector('header nav').inert=false;
document.querySelector('#learner-name').disabled=false;
applyRoute();

function refreshDay(){
  if(page==='vocab' && !wordDialog.open && document.querySelector('.vocab-row[open]')===null)render();
  if(page==='home' && renderedDay!==dayKey(new Date())){
    selectedDay=null;
    render();
  }
}
document.addEventListener('visibilitychange',refreshDay);
setInterval(refreshDay,30000);

// Poll the deploy version so long-lived tabs learn about new releases.
let currentVersion='';
const updateNotice=document.createElement('div');
updateNotice.id='update-notice';
updateNotice.hidden=true;
updateNotice.setAttribute('role','status');
updateNotice.innerHTML='<span>有新版本可用</span>';
const reloadButton=document.createElement('button');
reloadButton.textContent='刷新更新';
reloadButton.onclick=()=>location.reload();
updateNotice.append(reloadButton);
document.body.append(updateNotice);
async function checkVersion(){
  try{
    const r=await fetch('version.txt',{cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(!r.ok)return;
    const v=(await r.text()).trim();
    if(!v)return;
    if(!currentVersion){currentVersion=v;return;}
    if(v!==currentVersion && !state.session?.exam)updateNotice.hidden=false;
  }catch{}
}
checkVersion();
setInterval(checkVersion,240000);
