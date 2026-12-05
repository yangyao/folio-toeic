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
