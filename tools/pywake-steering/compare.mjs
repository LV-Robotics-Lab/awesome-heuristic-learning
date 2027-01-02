// Use the same worker and every stop delivered by the demo.
import {start} from '../nero/chrome.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const root=(process.env.BASE||'http://127.0.0.1:4325/')+'lab/pywake-steering/';
const browser=await start();
try{
  const page=await browser.newPage();
  await page.goto(root+'worker.js');
  const numpy=await page.evaluate(async root=>{
    const w=new Worker(root+'worker.js',{type:'module'});
    window.ask=data=>new Promise((res,rej)=>{
      w.onmessage=({data})=>data.type==='error'?rej(Error(data.why)):res(data);
      w.onerror=e=>rej(Error(e.message));
      w.postMessage(data);
    });
    return (await ask({type:'boot'})).info.numpy;
  },root);
  const ids=process.argv.length>4?process.argv.slice(4):
    ['2','0','1','3','4','5','6','7','lillgrund','hornsrev1',...Array.from({length:192},(_,i)=>String(7000+i))];
  const results=[];
  console.log('WebAssembly NumPy',numpy);
  for(const seed of ids){
    const ref=JSON.parse(readFileSync(join(process.argv[2],seed+'.json')));
    const rows=await page.evaluate(async seed=>{
      const output=[];
      for(let t=0;t<36;t++){
        const {batch}=await ask({type:t?'next':'start',payload:{seed},count:1000});
        const get=b=>Object.assign({},...batch.filter(e=>e.baseline===b));
        const a=get(false),b=get(true);
        const chosen=batch.filter(e=>e.pos===111),farm=batch.filter(e=>e.pos===45);
        const vane=batch.find(e=>e.pos===56);
        if(!a.cycleEnd||a.cycle!==t+1||farm.length!==3*a.action.length+Number(t>0)||
           chosen.length!==3*a.action.length||!farm.every(e=>e.owner.endsWith(' › farm'))||
           !chosen.every(e=>e.owner.endsWith(' › plan')&&e.scores[e.index]===Math.max(...e.scores))||
           !batch.filter(e=>e.pos===442).every(e=>e.calls.some(c=>c.path.endsWith('farm_power › downwind'))))
          throw Error('Trace mismatch at '+t);
        const out=({action,heading,yaw,power,mw,wd,ws})=>({action,heading,yaw,power,mw,wd,ws});
        output.push({vane:vane.vane,events:batch.length,steer:out(a),v00:out(b),mwh:a.energy,base:a.reference});
        if(a.last)break;
      }
      return output;
    },seed);
    const diffs={};
    function diff(k,a,b){
      if(Array.isArray(a)){
        assert.equal(a.length,b.length);
        a.forEach((v,i)=>diff(k,v,b[i]));return;
      }
      assert(Number.isFinite(a)&&Number.isFinite(b));
      diffs[k]=Math.max(diffs[k]||0,Math.abs(a-b));
    }
    assert.equal(rows.length,ref.steps.length);
    rows.forEach(({steer,v00,vane},i)=>{
      for(const [state,source] of [[steer,ref.steps[i]],[v00,ref.greedy[i]]]){
        for(const k of ['mw','action','heading','yaw','power'])diff(k,state[k],source[k]);
      }
      for(const k of ['wd','ws'])diff(k,steer[k],ref.steps[i][k]);
      if(i)diff('vane',vane,ref.steps[i-1].vane);
    });
    diff('energy',rows.at(-1).mwh,ref.mwh);diff('energy',rows.at(-1).base,ref.baseline);
    const result={seed,n:ref.n,steps:rows.length,events:rows.reduce((s,r)=>s+r.events,0),
      mwh:rows.at(-1).mwh,vaneMwh:rows.at(-1).base,nativeMwh:ref.mwh,nativeVaneMwh:ref.baseline,diffs};
    results.push(result);
    console.log(seed,result.events,Math.max(...Object.values(diffs)));
    writeFileSync(process.argv[3],JSON.stringify({numpy,results},null,2)+'\n');
  }
}finally{await browser.close()}
