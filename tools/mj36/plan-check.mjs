// Verify all Gym transitions from a genuinely closed loop. The tab receives
// the chosen seeds only. Reference outcomes and scores stay in this process.
import {readFileSync,existsSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const {chromium}=createRequire(import.meta.url)('playwright');
const args=process.argv.slice(2);
const base=args.find(s=>s.startsWith('http'))||'http://127.0.0.1:4198/';
const get=key=>args.includes(key)?args[args.indexOf(key)+1]:args.find(s=>s.startsWith(key+'='))?.slice(key.length+1);
const folder=get('--trace'),limit=Number(get('--limit')||1000);
const seeds=(get('--seeds')||'100,101,102,103,104').split(',').map(Number);
const ledgerURL=new URL('staged.json',import.meta.url);
const ledger=existsSync(ledgerURL)?JSON.parse(readFileSync(ledgerURL)):null;
const read=file=>{
  const b=readFileSync(file);
  return new Float64Array(b.buffer,b.byteOffset,b.length/8);
};
assert(limit>=1&&limit<=1000&&seeds.every(x=>Number.isInteger(x)&&x>=100&&x<=104));
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true});
try{
  const errors=[],episodes=[];
  console.log('Chromium',browser.version());
  const page=await browser.newPage({reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('lab/envpool/cheetah.json',base).href,{waitUntil:'domcontentloaded'});
  const scalar=args.includes('--scalar');
  const info=await page.evaluate(async scalar=>{
    const [{engine,planningWorld},{tree}]=await Promise.all([
      import('../vendor/mj36/index.js?v=tree'),import('./tree.js?v=tree')
    ]);
    const inputs=async name=>(await fetch('./'+name+'.json')).json();
    const [d,rollout,initial,random]=await Promise.all([
      engine('cheetah'),planningWorld(undefined,!scalar),inputs('cheetah'),inputs('planner')]);
    let search;
    const sim=tree(d,initial,random,rollout,x=>{search=x});
    window.roll=(reset,seed,n,plans,proposals)=>{
      if(reset)sim.reset(seed);
      const array=new Float64Array(n*(24+(plans?1509:0)+(proposals?3062:0)));
      let offset=0;
      function append(a){array.set(a,offset);offset+=a.length}
      for(let i=0;i<n;i++){
        const it=sim.tick();
        for(let line=0;line<10;line++)if(it.next().value.line!==line)throw Error('trace order');
        const end=it.next(),{reward,over}=sim.metrics();
        if(!end.done||end.value!==over)throw Error('transition');
        append([...d.ctrl,reward,...d.qpos.slice(1),...d.qvel]);
        if(plans){append(search.root);append(search.values)}
        if(proposals){for(const u of search.choices)append(u);append(search.top)}
      }
      if(offset!==array.length)throw Error('wrong trace length');
      const bytes=new Uint8Array(array.buffer);
      let str='';
      for(let i=0;i<bytes.length;i+=16384)str+=String.fromCharCode(...bytes.subarray(i,i+16384));
      return {result:btoa(str),...sim.metrics()};
    };
    return rollout.probe?'fused':'scalar';
  },scalar);
  console.log('Rollout solver',info);
  const save=args.includes('--write');
  if(save)assert(ledger&&folder&&limit===1000&&seeds.join()==='100,101,102,103,104');
  for(const seed of seeds){
    const start=Date.now();
    const actual=createHash('sha256');
    const expected=ledger?.find(r=>r.seed===seed);
    const steps=folder&&read(join(folder,'steps-'+seed+'.bin'));
    const scores=folder&&read(join(folder,'scores-'+seed+'.bin'));
    const path=folder&&join(folder,'proposals-'+seed+'.bin');
    const proposals=path&&existsSync(path)?read(path):null;
    if(steps)assert(steps.length>=24*limit&&scores.length>=1509*limit);
    if(save)assert(proposals);
    if(proposals)assert(proposals.length>=3062*limit);
    assert(steps||expected);
    let candidateMax=0,proposalDeltas=0,rankReorders=0,indexDeltas=0;
    let final,rootMax=0,leafMax=0,rootDeltas=0,leafDeltas=0,winnerDeltas=0;
    let firstOffset=null;
    const scoresHash=createHash('sha256'),inputsHash=createHash('sha256');
    const hash=a=>createHash('sha256').update(a).digest('hex');
    for(let row=0;row<limit;row+=20){
      const count=Math.min(20,limit-row);
      final=await page.evaluate(p=>window.roll(...p),[row===0,seed,count,!!folder,!!proposals]);
      const raw=Buffer.from(final.result,'base64');
      const data=new Float64Array(raw.buffer,raw.byteOffset,raw.length/8);
      const stride=proposals?4595:folder?1533:24;
      assert.equal(data.length,count*stride);
      for(let i=0;i<count;i++){
        const t=row+i;
        actual.update(raw.subarray(8*i*stride,8*(i*stride+24)));
        if(!folder)continue;
        for(let j=0;j<24;j++)assert.equal(data[i*stride+j],steps[24*t+j],[seed,t,j].join(' / '));
        const offset=i*stride+24;
        const end=offset+1509;
        scoresHash.update(raw.subarray(8*offset,8*end));
        if(proposals){
          const ref=t*3062;
          inputsHash.update(raw.subarray(8*end,8*(end+3062)));
          for(let j=0;j<509*6;j++){
            const err=Math.abs(data[end+j]-proposals[ref+j]);
            candidateMax=Math.max(candidateMax,err);
            if(err!==0)proposalDeltas++;
          }
          // Require the exact order of all eight indices, including ties.
          let mismatches=0;
          for(let j=3054;j<3062;j++){
            const idx=data[end+j];
            assert(Number.isInteger(idx)&&idx>=0&&idx<509);
            if(idx!==proposals[ref+j])mismatches++;
          }
          if(mismatches)rankReorders++;
          indexDeltas+=mismatches;
        }
        // Preserve the original order of all 8 groups of 125 continuations.
        let best=509,refBest=509;
        for(let j=0;j<1509;j++){
          const found=data[offset+j],ref=scores[t*1509+j];
          const delta=Math.abs(found-ref);
          if(!Number.isFinite(delta))throw Error('non-finite MPC value');
          if(delta>0&&!firstOffset)firstOffset={step:t,slot:j,found,ref};
          if(j<509){
            if(delta>0)rootDeltas++;
            rootMax=Math.max(rootMax,delta);
          }else{
            if(delta>0)leafDeltas++;
            leafMax=Math.max(leafMax,delta);
            if(found>data[offset+best])best=j;
            if(ref>scores[t*1509+refBest])refBest=j;
          }
        }
        if(best!==refBest)winnerDeltas++;
      }
      if((row+count)%100===0)console.log('step',seed,row+count,Date.now()-start);
    }
    assert.equal(final.moves,limit);
    if(folder){
      assert.equal(winnerDeltas,0,'selected candidate differs');
      assert(rootMax<=1e-12 && leafMax<=1e-12,'candidate score deviation');
    }
    if(proposals){
      assert.equal(proposalDeltas,0,'first action proposals differ');
      assert.equal(indexDeltas,0,'top eight differ in order or membership');
    }
    const sha256=actual.digest('hex');
    if(limit===1000&&expected){
      assert.equal(final.score,expected.score);
      assert.equal(sha256,expected.sha256);
    }
    const summary={seed,steps:limit,score:final.score,sha256};
    if(folder)Object.assign(summary,{
      rootMax,leafMax,rootDeltas,leafDeltas,winnerDeltas,firstOffset,
      scoresSHA256:scoresHash.digest('hex'),nativeScoresSHA256:hash(scores.subarray(0,limit*1509))});
    if(proposals)Object.assign(summary,{candidateMax,proposalDeltas,rankReorders,indexDeltas,
      proposalsSHA256:inputsHash.digest('hex'),nativeProposalsSHA256:hash(proposals.subarray(0,limit*3062))});
    console.log(JSON.stringify(summary));
    episodes.push(summary);
  }
  assert.deepEqual(errors,[]);
  if(save){
    const result={chrome:browser.version(),solver:info,episodes};
    writeFileSync(new URL('plan-verification.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
  }
} finally {await browser.close()}
