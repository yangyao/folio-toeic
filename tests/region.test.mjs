import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';
import { readFileSync } from 'node:fs';
const {vars} = JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url)));
const env={...vars,ASSETS:{fetch:()=>new Response('main')}};
function route(country,path,mode){
  const request=new Request('https://toeic.phpman.top'+path,{headers:{'Sec-Fetch-Mode':mode}});
  request.cf={country};
  return worker.fetch(request,env);
}
test('CN navigation keeps the path and query on the configured mirror',async()=>{
  const response=await route('CN','/index.html?paper=01','navigate');
  assert.equal(response.status,302);
  assert.equal(response.headers.get('Location'),vars.CN_LEARNER_ORIGIN+'/index.html?paper=01');
});
test('other countries, in-page assets and progress API stay on the main origin',async()=>{
  assert.equal(await (await route('HK','/','navigate')).text(),'main');
  assert.equal(await (await route('CN','/cloud.js','cors')).text(),'main');
  assert.equal((await route('CN','/api/learner','navigate')).status,400);
});
