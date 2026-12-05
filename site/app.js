import {dayKey,relativeDay,recordAnswer,recordFinish,dayStats,weekStats} from './journal.js';
import {configureBackup} from './backup.js';
const app = document.querySelector('#app');
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button = (label, action, cls='') => `<button class="${cls}" data-action="${escape(action)}">${escape(label)}</button>`;
const names = ['','照片描述','应答问题','简短对话','简短独白','句子填空','短文填空','阅读理解'];
const key = 'folio.progress.v1';
let state = JSON.parse(localStorage.getItem(key) || '{"latest":{},"session":null}');
let page = 'home', part = 0, set = 'day1', timer;
let bank;
try {
  const response = await fetch('data/bank.json');
  if (!response.ok) throw Error(response.status);
  bank = await response.json();
} catch (error) {
  app.textContent = '无法载入题库，请确认本地服务已启动后重新整理。';
  throw error;
}
const all = bank.questions;
const byId = new Map(all.map(q => [q.id,q]));
const queueBackup = configureBackup(() => state, restored => {
  state=restored;
  localStorage.setItem(key,JSON.stringify(state));
  navigate('home');
});
const save = () => {
  localStorage.setItem(key, JSON.stringify(state));
  queueBackup();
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
  const mode={full:'整卷模考',reading:'阅读模考',listening:'听力模考',practice:'补充练习'}[entry.mode] || ('Part '+entry.mode+' 模考');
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
    if(entry.ids.length)items.push({at:entry.at,text:`已答 ${entry.ids.length} 题${entry.corrected?.length?' · 重新答对 '+entry.corrected.length+' 题':''}${entry.part?' · 最近作答 Part '+escape(entry.part):''}`});
    if(entry.result)items.push({at:entry.result.at,text:`已完成 · 答对 ${Number(entry.result.score)} / ${Number(entry.result.total)} 题`});
    return items.map(item=>({...item,title:activityTitle(entry)}));
  }).sort((a,b)=>b.at-a.at);
  return `<section class="panel journal"><div class="heading"><h2>${isToday?'今日学习':date.toLocaleDateString('zh-CN',{month:'long',day:'numeric'})+'的学习'}</h2>${stats.count?'<strong class="stamp">✓ 已打卡</strong>':''}</div>
    <p>${stats.count?'已答 <b>'+stats.count+'</b> 题':isToday?'答一道题，点亮今天的记录。':'当天没有作答记录。'}</p>
    ${rows.length?'<p class="muted">'+rows[0].title+' · '+rows[0].text+'</p>':''}
    <div class="week-strip" aria-label="最近七天">${daysHtml}</div><p><b>本周已学 ${week} 天</b>　<span class="muted">连续 ${streak} 天</span></p>
    ${rows.length?`<details ${isToday?'':'open'}><summary>查看学习明细</summary>${rows.map(r=>`<div class="journal-entry"><time>${clock(r.at)}</time><div><b>${r.title}</b><br>${r.text}</div></div>`).join('')}</details>`:''}</section>`;
}
function home() {
  const latest = state.records || {};
  const next = papers.find(([id])=>!latest[id]) || papers[0];
  const active = state.session;
  const title = active ? bank.sets[byId.get(active.ids[0]).set] : next[1];
  const list = papers.map(([id,name]) => `<button class="set" data-action="paper:${id}"><b>${escape(name)}</b><span>${latest[id] ? '最近成绩 '+latest[id].score+'/200' : '200 题 · 120 分钟'}　→</span></button>`).join('');
  return `<section class="hero"><div class="art" aria-hidden="true"></div><div class="eyebrow">TOEIC　/　MOCK EXAM</div><h1>${escape(title)}</h1><p>${active ? '进行中 · 第 '+(active.i+1)+' / '+active.ids.length+' 题' : '完整模考 · 听力 45 分钟，阅读 75 分钟'}</p>${active?button('继续作答　→','resume','primary'):button('进入考前说明　→','paper:'+next[0],'primary')}</section>${journalCard()}<div class="columns"><section><div class="heading"><h2>选择模拟试卷</h2><small>${papers.length} 份完整试卷</small></div>${list}</section><aside class="panel"><h2>我的模考</h2><div class="metric">${Object.keys(latest).length} / ${papers.length}</div><p>已完成的完整试卷</p>${state.last?button('最近一次作答结果','result'):''}<div class="row">待复习错题 <b>${wrong().length}</b></div>${button('打开错题本','wrong')}</aside></div>`;
}
function briefing() {
  const options=[['full','整卷 · 听力与阅读'],['listening','整份听力'],['reading','整份阅读'],...names.slice(1).map((n,i)=>[String(i+1),'Part '+(i+1)+' · '+n])];
  const pool=paperPool();
  const minutes=pool.reduce((sum,q)=>sum+(q.p<=4?27:45),0)/60;
  return `<div class="eyebrow">EXAM BRIEFING</div><h1>${escape(bank.sets[paper])}</h1><section class="panel"><h2>考前说明</h2><label>本卷考试范围　<select id="scope">${options.map(([v,n])=>`<option value="${v}" ${v===scope?'selected':''}>${n}</option>`).join('')}</select></label><h3>${pool.length} 题 · ${Math.round(minutes*10)/10} 分钟</h3><p>${scope==='full'?'先做听力 100 题，再做阅读 100 题。听力交卷或时间到后进入阅读，听力答案随即锁定。':'依本卷原题顺序作答。'}</p><p>离开考场后继续计时，交卷后显示成绩与解析。</p>${button('开始考试','begin','primary')} ${button('返回选卷','home')}</section>`;
}
function library() {
  const options=Object.entries(bank.sets).map(([id,n])=>`<option value="${id}" ${id===set?'selected':''}>${escape(n)}</option>`).join('');
  return `<h2>补充练习</h2><div class="actions"><label>套题 <select id="set">${options}</select></label><label>题型 <select id="part"><option value="0">全套</option>${names.slice(1).map((n,i)=>`<option value="${i+1}" ${part===i+1?'selected':''}>Part ${i+1} · ${n}</option>`).join('')}</select></label></div><p>${filtered().length} 题 · 逐题查看解析</p>${filtered().length?button('开始练习','practice','primary'):''}`;
}
function start(pool,exam=false, mode=null) {
  if (!pool.length) return;
  if(state.session && !confirm('开始新练习将取代尚未完成的进度。继续吗？')) return;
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
const images = files => files.map(f=>`<img src="data/images/${encodeURIComponent(f)}" alt="本题参考图片" loading="lazy">`).join('');
function sessionView() {
  const s=state.session, q=byId.get(s.ids[s.i]), choice=s.answers[q.id];
  const reveal=!!choice&&!s.exam;
  const [passage,figures]=bank.groups[q.g]||['',[]];
  const text=`<div class="english">${escape(passage)}</div>`;
  const material=q.p<=4?(reveal&&passage?`<details><summary>听力原文</summary>${text}</details>`:''):passage?text:'';
  const options=Object.entries(q.opts).map(([k,v])=>{
    const cls=reveal&&k===q.a?'correct':choice===k?(reveal?'incorrect':'chosen'):'';
    return `<button class="option ${cls}" aria-pressed="${choice===k}" data-action="answer:${escape(k)}" ${reveal?'disabled':''}><b>${escape(k)}</b> ${q.p<=2&&!reveal?'选项 '+escape(k):escape(v)}</button>`;
  }).join('');
  return `<div class="heading"><div><div class="eyebrow">${escape(bank.sets[q.set])}　/　PART ${q.p}</div><h2>${names[q.p]}</h2></div><div>${s.i+1} / ${s.ids.length}　<strong id="clock"></strong></div></div>${material||figures.length?`<article id="passage" class="material"><button class="mobile-jump" data-jump="question">跳到题目 ↓</button>${material}${images(figures)}</article>`:''}<section id="question" class="question">${material||figures.length?'<button class="mobile-jump" data-jump="passage">返回材料 ↑</button>':''}<small>原题 ${q.n}</small>${q.audio?`<p><audio controls src="data/audio/${encodeURIComponent(q.audio)}"></audio></p>`:''}${images(q.imgs)}<p class="english">${escape(q.p<=2&&!reveal?'聆听后选出最佳答案':q.stem||'选出最适合此题的答案。')}</p>${options}${reveal?`<p class="feedback"><b>${q.a===choice?'答对了':'正确答案 '+escape(q.a)}</b><br>${escape(q.exp)}</p>`:''}<div class="actions exam-actions">${s.i>(s.phase==='reading'?100:0)?button('上一题','prev'):''}${choice||s.exam?button(s.i+1===s.ids.length?'完成并交卷':s.phase==='listening'&&s.i===99?'提交听力，进入阅读':'下一题　→','next','primary'):''}${button('保存并退出','home')}</div></section>`;
}
function finish(date=new Date()) {
  const s=state.session;
  if(!s)return;
  for(const id of s.ids) state.latest[id]=byId.get(id).a===s.answers[id];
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
  return `<div class="eyebrow">SESSION REVIEW</div><h2>${state.last.exam ? escape(bank.sets[byId.get(ids[0]).set])+' · 模考成绩' : '本次练习结果'}</h2>${state.last.mode==='full'?['听力','阅读'].map((label,i)=>label+' '+ids.slice(i*100,i*100+100).filter(id=>answers[id]===byId.get(id).a).length+' / 100').join('　'):''}<div class="metric">${ids.length-misses.length} / ${ids.length}</div>${button('返回首页','home','primary')}<h3>错题回顾 · ${misses.length}</h3>${misses.map(q=>`<details><summary>Part ${q.p} · ${escape(bank.sets[q.set])} · 第 ${q.n} 题</summary><p>${escape(q.stem)}</p><p>你的答案 ${escape(answers[q.id]||'未作答')}　正解 ${escape(q.a)} · ${escape(q.opts[q.a])}</p>${escape(q.exp)}</details>`).join('')}`;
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
function render(){
  clearInterval(timer);
  document.querySelectorAll('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav===page));
  if(page==='brief')app.innerHTML=briefing();
  if(page==='home')app.innerHTML=home();
  if(page==='bank')app.innerHTML=library();
  if(page==='wrong')app.innerHTML=`<div class="eyebrow">REVIEW JOURNAL</div><h2>错题本</h2><div class="panel"><div class="metric">${wrong().length}</div><p>待复习题目 · 再次答对即可移出</p>${wrong().length?button('重练错题','retry','primary'):button('前往题库','bank')}</div>`;
  if(page==='result')app.innerHTML=result();
  if(page==='session')app.innerHTML=sessionView();
  if(state.session?.exam){timer=setInterval(tick,500);tick();}
}
function navigate(to){selectedDay=null;page=to;render();window.scrollTo(0,0);}
document.addEventListener('change',e=>{
  if(e.target.id==='scope'){scope=e.target.value;render();return;}
  if(e.target.id==='part')part=Number(e.target.value);
  if(e.target.id==='set')set=e.target.value;
  if(page==='bank')render();
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.jump){
    document.getElementById(b.dataset.jump)?.scrollIntoView({block:'start'});
    return;
  }
  const [action,value]=(b.dataset.action||b.dataset.nav||'').split(':');
  const s=state.session;
  if(s?.exam && s.end<=Date.now()){tick();return;}
  switch(action){
    case 'home':case 'wrong':case 'bank':navigate(action);break;
    case 'day':selectedDay=value;render();document.querySelector('[data-action="day:'+value+'"]')?.focus({preventScroll:true});break;
    case 'result':navigate('result');break;
    case 'paper':paper=value;scope='full';navigate('brief');break;
    case 'begin':start(paperPool(),true,scope);break;
    case 'resume':navigate('session');break;
    case 'retry':start(wrong(),false,'retry');break;
    case 'practice':start(filtered());break;
    case 'answer':{
      const id=s.ids[s.i];s.answers[id]=value;
      recordAnswer(state,byId.get(id),value);
      if(!s.exam)state.latest[id]=byId.get(id).a===value;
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
        if(confirm('提交听力答案并开始阅读计时？'))enterReading(Date.now());
      }else if(s.i+1===s.ids.length){
        if(!s.exam || confirm('确定交卷？未作答的题目将计为错题。'))finish();
      }
      else{s.i++;save();navigate('session');}
      break;
  }
});
render();

function refreshDay(){
  if(page==='home' && renderedDay!==dayKey(new Date())){
    selectedDay=null;
    render();
  }
}
document.addEventListener('visibilitychange',refreshDay);
setInterval(refreshDay,30000);
