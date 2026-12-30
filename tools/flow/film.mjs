// Compare the complete live trace against the native solver, including resets.
// The reference file is kept in Node and never read by the browser.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL('lab/flow/',process.argv[2]||'http://127.0.0.1:4214/');
const rows=(await readFile(new URL('./film.csv',import.meta.url),'utf8'))
  .trimEnd().split('\n').slice(1).map(r=>r.split(','));
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined});
try{
  const page=await browser.newPage();
  console.log('Chromium',browser.version());
  await page.goto(new URL('style.css',base).href);
  let index=0,maxReward=0,maxScore=0;
  for(let seed=0;seed<4;seed++){
    const output=await page.evaluate(async seed=>{
      const {Experiment,readRelease}=await import('./dynamics.js?v=jets');
      const initial=await readRelease('film');
      const modes={paper:[],off:[],instant:[]};
      const capture=async f=>{
        const a=new Float64Array(2200);
        a.set(f.h);a.set(f.q,1100);
        const sha=await crypto.subtle.digest('SHA-256',a);
        return [f.t,...f.u,f.reward,f.total,Array.from(new Uint8Array(sha),
          n=>n.toString(16).padStart(2,'0')).join('')];
      };
      for(const reference of ['off','instant']){
        const e=new Experiment('film',initial,seed,reference);
        let first;
        for(let j=0;j<=400;j++){
          if(j){
            do e.line();while(!e.done&&e.event.line!==e.stepLine);
            if(e.paper.t!==j||e.other.t!==j||e.done!==(j===400))throw Error('Timing at '+j);
            if(e.values[13].vector.some((x,k)=>x!==e.paper.u[k]))throw Error('Displayed command at '+j);
            const delay=e.values[10].vector;
            if(j<=12&&j>1&&delay.some((x,k)=>x!==first[k]))throw Error('Startup at '+j);
          }
          if(j===1)first=e.values[9].vector;
          const row=await capture(e.paper);
          if(reference==='off')modes.paper.push(row);
          else if(row.at(-1)!==modes.paper[j].at(-1))throw Error('Changing the reference altered the policy');
          modes[reference].push(await capture(e.other));
        }
        if(seed===0){
          const final=JSON.stringify(e.snapshot());
          for(const clock of [true,false]){
            const runner=new Experiment('film',initial,seed,reference);
            for(let i=0;i<2000&&!runner.done;i++){
              if(clock)runner.advance(47);
              else runner.finishBatch();
            }
            if(JSON.stringify(runner.snapshot())!==final)throw Error('Playback changed a field');
          }
        }
      }
      return modes;
    },seed);
    for(const [rule,frames] of Object.entries(output)){
      assert.equal(frames.length,401);
      for(const [t,frame] of frames.entries()){
        const expected=rows[index++];
        assert.deepEqual(expected.slice(0,3),[String(seed),rule,String(t)]);
        assert.equal(frame[0],t);
        assert.deepEqual(frame.slice(1,6),expected.slice(3,8).map(Number),'Commands at '+index);
        assert.equal(frame[8],expected[10],'Field at '+index);
        maxReward=Math.max(maxReward,Math.abs(frame[6]-Number(expected[8])));
        maxScore=Math.max(maxScore,Math.abs(frame[7]-Number(expected[9])));
      }
      console.log(seed,rule,frames.at(-1)[7]);
    }
  }
  assert.equal(index,4812);
  assert.equal(index,rows.length);
  console.log(index,'states match, max differences',maxReward,maxScore);
  assert.ok(Math.max(maxReward,maxScore)<1e-12);
}finally{await browser.close()}
