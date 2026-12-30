// The browser computes each action from the traced program. Node compares the
// resulting states with a separate Python run. No CSV is sent to the browser.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL('lab/flow/',process.argv[2]||'http://127.0.0.1:4214/');
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined});
try{
  const page=await browser.newPage();
  console.log('Chromium',browser.version());
  await page.goto(new URL('style.css',base).href);
  for(const name of ['sloshing','vortex']){
    const ref=(await readFile(new URL('./'+name+'.csv',import.meta.url),'utf8'))
      .trimEnd().split('\n').slice(1).map(line=>line.split(','));
    const tank=name==='sloshing';
    const actual=await page.evaluate(async name=>{
      const {Experiment,readRelease}=await import('./dynamics.js');
      const slosh=name==='sloshing',states={paper:[],off:[]};
      const initial=slosh?await readRelease():undefined;
      const run=new Experiment(name,initial);
      const add=async(key,e,action)=>{
        if(slosh){
          const pair=new Float64Array([...e.h,...e.q]);
          const digest=await crypto.subtle.digest('SHA-256',pair.buffer);
          const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
          states[key].push([key,e.count,...action,e.u,Math.max(...e.h.slice(1,-1)),e.reward,e.score,
            e.limit?'limit':e.done?'horizon':'ok',hash]);
        }else states[key].push([key,e.count,...action,...e.x,e.y,e.reward,e.score]);
      };

      for(let safety=0;!run.done&&safety<10000;safety++){
        run.line();
        if(run.event.line!==run.stepLine)continue;
        if(slosh){
          await add('paper',run.paper,[run.values[4].value,run.values[5].value]);
          await add('off',run.other,[0,0]);
        }else{
          await add('paper',run.paper,run.values[5].value);
          await add('off',run.other,[-1,0]);
        }
      }
      if(!run.done)throw Error('Missing terminal event');
      if(slosh){
        // The on-screen comparison ends at the first stop. Independently
        // run the no-action baseline for the full horizon.
        const full=new Experiment(name,initial).other;
        const b=Array.from({length:100},(_,i)=>Math.sin(Math.PI*(i/99)));
        const n=Math.hypot(...b);
        const short=states.off;
        let prev=0;
        states.off=[];
        for(let i=0;i<200;i++){
          const p=full.observe().reduce((s,z,j)=>s+z*b[j]/n,0);
          const d=i?p-prev:0;
          prev=p;
          full.step(0);
          if(i===run.other.count-1&&full.score!==run.other.score)throw Error('Baseline mismatch');
          await add('off',full,[p,d]);
          if(i<short.length&&states.off[i].at(-1)!==short[i].at(-1))throw Error('Baseline fields changed');
        }
      }
      const final=JSON.stringify(run.snapshot());
      for(const mode of ['clock','batch']){
        const check=new Experiment(name,initial);
        for(let j=0;j<1500&&!check.done;j++){
          if(mode==='clock')check.advance(81);
          else check.finishBatch();
        }
        if(JSON.stringify(check.snapshot())!==final)throw Error('Playback changed the result');
      }
      return [...states.paper,...states.off];
    },name);
    assert.equal(actual.length,tank?211:1600);
    assert.equal(ref.length,actual.length);
    const maxima=Array(actual[0].length).fill(0);
    for(const [i,row] of actual.entries()){
      assert.equal(row.length,ref[i].length);
      for(const [j,value] of row.entries()){
        const expected=ref[i][j];
        if(typeof value==='string'||j===1)assert.equal(String(value),expected,name+' row '+i+' column '+j);
        else{
          assert.ok(Number.isFinite(value));
          maxima[j]=Math.max(maxima[j],Math.abs(value-Number(expected)));
        }
      }
    }
    console.log(name,actual.length,'max absolute differences by column',maxima);
    assert.ok(Math.max(...maxima)<1e-10,name);
  }
}finally{
  await browser.close();
}
