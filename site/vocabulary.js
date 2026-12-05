const day = 86400000;
const intervals = [1, 3, 7, 14, 30, 60, 120];
export const normalizeTerm = text => text.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
export function schedule(card, correct, now = Date.now()) {
  if (!correct) {
    card.misses++;
    card.level = 0;
    card.due = now + 10 * 60000;
  } else {
    const days = intervals[card.level];
    card.due = now + days * day;
    card.level = Math.min(card.level + 1, intervals.length - 1);
  }
}
export function dueCards(cards, now = Date.now()) {
  return cards.filter(c => c.due <= now).sort((a,b) => b.misses-a.misses || a.due-b.due);
}

export function recordQuestionReview(state, id, correct, now = Date.now()) {
  const existing = state.questionReview?.[id];
  if (correct && !existing) return;
  const reviews = state.questionReview ||= {};
  const card = reviews[id] ||= {level:0,misses:0,due:now};
  schedule(card,correct,now);
}

export function dailyQuestions(questions, state, now = Date.now(), limit = 10) {
  const visited = state.latest;
  const reviews = state.questionReview || {};
  const due = questions.filter(q => reviews[q.id] ? reviews[q.id].due <= now : visited[q.id] === false);
  due.sort((a,b)=>(reviews[b.id]?.misses || 0)-(reviews[a.id]?.misses || 0) ||
    (reviews[a.id]?.due || 0)-(reviews[b.id]?.due || 0));
  const parts = new Set(due.slice(0,limit).map(q=>q.p));
  const fresh = questions.filter(q=>!Object.hasOwn(visited,q.id) && !reviews[q.id]);
  const preferred = fresh.filter(q=>parts.size ? parts.has(q.p) : q.p===5);
  const preferredIds = new Set(preferred.map(q=>q.id));
  return [...due,...preferred,...fresh.filter(q=>!preferredIds.has(q.id))].slice(0,limit);
}

export function sentenceWithTerm(term, ...sources) {
  const escaped = term.trim().split(/\s+/).map(word=>word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\s+');
  if (!escaped) return null;
  const pattern = new RegExp('(^|[^A-Za-z0-9])'+escaped+'(?![A-Za-z0-9])','gi');
  for (const source of sources) {
    for (const sentence of (source || '').split(/(?<=[.!?])\s+|\n+/)) {
      const original=sentence.trim();
      if(original.length>350 || /_{2,}|-{3,}/.test(original))continue;
      const blank=original.replace(pattern,'$1_____');
      if(blank!==original)return {original,blank};
    }
  }
  return null;
}

export function meaningOptions(card, entries, random=Math.random) {
  const answers = new Map();
  const correct=normalizeTerm(card.meaning);
  for(const entry of entries){
    const meaning=normalizeTerm(entry.meaning);
    if(meaning && meaning!==correct && normalizeTerm(entry.term)!==normalizeTerm(card.term) &&
       !meaning.includes(correct) && !correct.includes(meaning)){
      answers.set(meaning,entry.meaning);
    }
  }
  const shuffle=items=>{
    for(let i=items.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [items[i],items[j]]=[items[j],items[i]];
    }
    return items;
  };
  const distractors=shuffle([...answers.values()]).slice(0,3);
  return distractors.length>=2?shuffle([card.meaning,...distractors]):[];
}
