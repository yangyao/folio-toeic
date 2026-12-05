import {newId} from './id.js';
// Calendar days follow the device's local time, including daylight-saving changes.
export function dayKey(date) {
  const pad = n => String(n).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth()+1), pad(date.getDate())].join('-');
}
export function relativeDay(date, offset) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()+offset, 12);
}
function entryFor(state, date) {
  const session = state.session;
  session.journalId ||= newId();
  state.journal ||= {};
  const day = state.journal[dayKey(date)] ||= {};
  return day[session.journalId] ||= {at:date.getTime(), first:session.ids[0], mode:session.mode || 'practice', ids:[]};
}
export function recordAnswer(state, question, choice, date=new Date()) {
  const entry=entryFor(state,date);
  if(!entry.ids.includes(question.id)) entry.ids.push(question.id);
  entry.part=question.p;
  if(entry.mode==='retry' && choice===question.a){
    entry.corrected ||= [];
    if(!entry.corrected.includes(question.id)) entry.corrected.push(question.id);
  }
}
export function recordFinish(state, score, date=new Date()) {
  const entry=entryFor(state,date);
  entry.result={at:date.getTime(),score,total:state.session.ids.length};
}
export function dayStats(journal, date) {
  const entries=Object.values(journal?.[dayKey(date)] || {});
  return {entries,count:new Set(entries.flatMap(entry=>entry.ids)).size};
}
export function weekStats(journal,today) {
  const checked=offset=>dayStats(journal,relativeDay(today,offset)).count>0;
  const weekday=(today.getDay()+6)%7;
  let week=0;
  for(let i=-weekday;i<=0;i++) if(checked(i))week++;
  let streak=0;
  for(let i=checked(0)?0:-1;checked(i);i--)streak++;
  return {week,streak};
}
