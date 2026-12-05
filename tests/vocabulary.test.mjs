import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTerm,schedule,dueCards} from '../site/vocabulary.js';

test('review intervals grow with recall and reset after a miss',()=>{
  const card={level:0,misses:0,due:0};
  const day=86400000;
  schedule(card,true,0);assert.equal(card.due,day);
  schedule(card,true,day);assert.equal(card.due,4*day);
  schedule(card,false,4*day);assert.equal(card.due,4*day+600000);
  assert.equal(card.level,0);
  assert.deepEqual(dueCards([card],card.due-1),[]);
  const other={level:0,misses:0,due:0};
  assert.deepEqual(dueCards([other,card],card.due),[card,other]);
  assert.equal(normalizeTerm('  Follow   UP '),'follow up');
});
