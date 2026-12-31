// Run from a checkout with a static server serving docs/ and Playwright installed.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import {spawnSync} from 'node:child_process';
import {assets,historyFiles,sha} from '../../docs/lab/nlp-rules/manifest.js';
const {chromium}=createRequire(import.meta.url)(process.env.PW||'playwright');
const root=process.env.SITE||'http://127.0.0.1:4306/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-gpu','--disable-background-networking','--disable-sync','--num-raster-threads=1','--renderer-process-limit=1','--disk-cache-size=1'
]});
const digest=s=>createHash('sha256').update(s).digest('hex');
const gate=payload=>{
  const proc=spawnSync(process.env.PYTHON||'python3',[fileURLToPath(new URL('./gate.py',import.meta.url))],{
    input:JSON.stringify(payload),encoding:'utf8'});
  assert.equal(proc.status,0,proc.stderr);
  return JSON.parse(proc.stdout);
};
try{
  const p=await browser.newPage({reducedMotion:'reduce'}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(root+'#nlp-rules',{waitUntil:'domcontentloaded'});
  const el=q=>p.locator(q);
  await p.waitForSelector('.nlp-rules[data-ready=true]');
  const data=await p.evaluate(async()=>{
    const m=await import('./lab/nlp-rules/engine.js');
    return m.sources(new AbortController().signal);
  });
  for(const [key,value] of Object.entries(data)){
    assert.equal(digest(value),assets[key]||historyFiles[key].digest);
  }
  const pairs=JSON.parse(data['bench/public.json']);
  const gateInput={pairs,gate:data['bench/gate.py']};
  const tests=gate(gateInput);
  const sentences=[...new Set([...pairs.flatMap(q=>q[1].map(row=>row[0])),...tests.flatMap(q=>q.slice(0,2))])];
  const inputs=sentences.concat(['123 bob?','!!!','I see. I think! Who?','How many people are in the queue?',
    '~','math x = sin()','🚲 right','My CPU is fast.','I ate 4 apples.','no '.repeat(37).trim()]);
  const builder=runInNewContext(data['src/engine.js']+'\ntranslator',Object.create(null),{timeout:3000});
  const versions={},trees={};
  const variants=['baseline','proposal','release'];
  for(const v of variants){
    const fn=builder(data['rules/words.txt'],data[v]||data['rules/grammar.txt']);
    const rows=inputs.map(s=>fn(s));
    versions[v]=Object.fromEntries(sentences.map((s,i)=>[s,[rows[i].text,rows[i].unknown]]));
    trees[v]=digest(JSON.stringify(rows));
  }
  const native=gate({...gateInput,versions});
  const observed=await p.evaluate(async({data,inputs,variants})=>{
    const {parser}=await import('./lab/nlp-rules/engine.js');
    const drive=parser(data),report=drive.check(),results={};
    for(const v of variants){
      const outputs=[];let events=0;
      for(const input of inputs){
        const seq=[...drive.run({input,version:v})];
        if(!seq.at(-1)?.last||seq.at(-1).pos!==164)throw Error('Incomplete trace');
        for(const e of seq.slice(0,-1)){
          if(e.output||e.last||!e.owner||!e.pos)throw Error('Invalid partial result');
          if(e.pos===83&&!/extend › put$/.test(e.owner))throw Error('Missing recursion path');
        }
        events+=seq.length;outputs.push(seq.at(-1).output);
      }
      const a=report.all[v];
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(outputs)));
      results[v]={digest:Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join(''),events,
        gate:{pairs:a.total,sentences:a.correct,probes:report.tests.length,
          protected:report.all.baseline.hold.filter(Boolean).length,lost:a.lost.length}};
    }
    return {results,tests:report.tests};
  },{data,inputs,variants});
  assert.deepEqual(observed.tests,tests);
  for(const [key,r] of Object.entries(observed.results)){
    assert.equal(r.digest,trees[key],key);
    assert.deepEqual(r.gate,native[key]);
  }
  // An actual worker session. Verify that stepping is suspended, and choosing
  // a visit in Calls rewinds both the code and diagram.
  const wait=q=>p.waitForSelector(q);
  await el('.step').click();await wait('.nlp-rules[data-cursor="0"]');
  await p.waitForTimeout(200);
  assert.equal(await el('.nlp-rules').getAttribute('data-cursor'),'0');
  assert.equal(await el('.nl-result output').textContent(),'—');
  await el('.rv-end').click();await wait('.nlp-rules[data-done=true]');
  assert.equal(await el('.nl-result output').textContent(),versions.release[pairs[10][1][0][0]][0]);
  assert.match(await el('.nl-caption').textContent(),/Order changed/);
  await el('.exec-button').click();
  await el('.exec-list li').nth(6).locator('button').click();
  assert.equal(await el('.nlp-rules').getAttribute('data-cursor'),'6');
  assert.equal(await el('.listing .on').getAttribute('data-pos'),'92');
  await el('[data-side="1"]').click();
  await el('.rv-end').click();await wait('.nlp-rules[data-done=true]');
  assert.equal(await el('.nl-result output').textContent(),versions.release[pairs[10][1][1][0]][0]);
  await el('.nl-tests').click();await wait('.nl-change');
  await el('.nl-change').last().locator('button').last().click();
  await el('.rv-end').click();await wait('.nlp-rules[data-done=true]');
  const s=await el('.nl-input').inputValue();
  assert.equal(await el('.nl-result output').textContent(),versions.proposal[s][0]);
  await el('.nl-input').fill('I ate 4 apples.');
  assert.equal(await el('.nl-result output').textContent(),'—');
  await el('.nl-translate').click();await el('.rv-end').click();await wait('.nlp-rules[data-done=true]');
  assert.equal(await el('.nl-result output').textContent(),builder(data['rules/words.txt'],data.proposal)('I ate 4 apples.').text);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({revision:sha,baseline:historyFiles.baseline.sha,proposal:historyFiles.proposal.sha,
    versions:variants.length,pairs:pairs.length,probes:tests.length,uniquePublicInputs:sentences.length,
    extraInputs:inputs.length-sentences.length,matchedTrees:inputs.length*variants.length,
    native:'Node '+process.versions.node,browser:'Chrome '+browser.version(),results:observed.results},null,2));
}finally{await browser.close()}
