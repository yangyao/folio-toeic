import test from 'node:test';
import assert from 'node:assert/strict';
import {dayStats,weekStats,recordAnswer,recordFinish} from '../site/journal.js';

test('answers are distinct per local date across sessions, scores belong to submission day', () => {
  const state={session:{ids:['q1','q2'],mode:'full'}};
  const before=new Date(2026,11,6,23,59), after=new Date(2026,11,7,0,1);
  const question={id:'q1',p:5,a:'A'};
  assert.equal(dayStats(state.journal,before).count,0);
  recordAnswer(state,question,'B',before);
  recordAnswer(state,question,'A',before);
  recordAnswer(state,{...question,id:'q2'},'A',after);
  assert.equal(dayStats(state.journal,after).entries[0].result,undefined);
  recordFinish(state,2,after);
  state.session={ids:['q1'],mode:'retry'};
  recordAnswer(state,question,'A',after);
  assert.deepEqual(weekStats(state.journal,after),{week:1,streak:2});
  const restored=JSON.parse(JSON.stringify(state));
  assert.equal(dayStats(restored.journal,before).count,1);
  assert.equal(dayStats(restored.journal,before).entries[0].result,undefined);
  assert.equal(dayStats(restored.journal,after).entries[0].result.score,2);
  assert.deepEqual(dayStats(restored.journal,after).entries[1].corrected,['q1']);
  state.session={ids:['q2']};
  recordAnswer(state,{...question,id:'q2'},'B',after);
  assert.equal(dayStats(state.journal,after).count,2);
});
test('empty hand-in appears in history without earning a check-in',()=>{
  const state={session:{ids:['q1'],mode:'full'}};
  const today=new Date();
  recordFinish(state,0,today);
  assert.equal(dayStats(state.journal,today).count,0);
  assert.equal(dayStats(state.journal,today).entries.length,1);
});
