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

test('daily practice fills with new questions and leaves future reviews alone', async ()=>{
  const {dailyQuestions,recordQuestionReview}=await import('../site/vocabulary.js');
  const state={latest:{wrong:false,future:false,done:true}};
  const questions=[
    {id:'new-reading',p:7},{id:'wrong',p:5},{id:'new-matching',p:5},
    {id:'future',p:5},{id:'done',p:5}
  ];
  recordQuestionReview(state,'future',false,1000);
  assert.deepEqual(dailyQuestions(questions,state,1000).map(q=>q.id),['wrong','new-matching','new-reading']);
  recordQuestionReview(state,'wrong',true,1000); // Legacy mistakes may be cleared on a correct answer.
  state.latest.wrong=true;
  assert.deepEqual(dailyQuestions(questions,state,601000,1).map(q=>q.id),['future']);
  recordQuestionReview(state,'future',true,601000);
  assert.ok(state.questionReview.future.due>601000);
});
