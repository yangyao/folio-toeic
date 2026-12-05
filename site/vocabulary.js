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
