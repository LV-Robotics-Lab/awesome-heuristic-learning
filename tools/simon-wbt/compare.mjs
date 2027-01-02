import {start} from '../nero/chrome.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const root=new URL('lab/simon-wbt/',process.env.BASE||'http://127.0.0.1:4325/').href;
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const browser=await start(),native=read('native.json'),pushes=read('push.json');
try{
  const page=await browser.newPage();
  await page.goto(root+'pins.js');
  await page.evaluate(async root=>{window.core=await (await import(root+'core.js')).load()},root);
  const tests=[];
  for(const force of [0,80,-80,0]){
    const result=await page.evaluate(async force=>{
      function palm(arr,i){
        const [x,y,z,w,a,b,c]=arr.slice(7*i,7*i+7),s=.0415,h=i===23?.003:-.003;
        return [x+(1-2*b*b-2*c*c)*s+2*(a*b-w*c)*h,y+2*(a*b+w*c)*s+(1-2*a*a-2*c*c)*h,z+2*(a*c-w*b)*s+2*(b*c+w*a)*h];
      }
      function delta(left,right,i){
        const p=palm(left,i),q=palm(right,i);
        return Math.hypot(...p.map((x,k)=>x-q[k]));
      }
      const run=core.start(force),all=new Float64Array(500*29),counts={},totals=[0,0,0];
      let maxError=0,time,cm;
      for(let i=0;i<500;i++){
        const {snapshot,ctrl,calls,measure}=run.next();
        if(!ctrl.every(Number.isFinite)||measure[9]!==((i>=150&&i<155)?force:0))throw Error('cycle '+i);
        all.set(ctrl,29*i);
        for(const {parent,child,n} of calls){
          const key=parent+' > '+child;
          counts[key]=(counts[key]||0)+n;
        }
        const {left:a,right:b}=snapshot;
        const errors=[Math.hypot(a[7]-b[7],a[8]-b[8]),Math.abs(a[9]-b[9]),(delta(a,b,23)+delta(a,b,30))*.5];
        for(let j=0;j<3;j++){
          totals[j]+=errors[j];
          maxError=Math.max(maxError,Math.abs(errors[j]-snapshot.errors[j]),Math.abs(totals[j]/(i+1)-snapshot.average[j]));
        }
        time=snapshot.time;
        cm=Array.from(snapshot.average,x=>100*x);
      }
      const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',all.buffer)),x=>x.toString(16).padStart(2,'0')).join('');
      return {force,time,cm,counts,maxPoseErrorM:maxError,targetsSha256:sha256,first:[...all.slice(0,29)]};
    },force);
    const expected=force?pushes[force]:native.cm;
    result.nativeCm=expected;
    result.maxMeanDeltaCm=Math.max(...expected.map((v,i)=>Math.abs(result.cm[i]-v)));
    result.maxFirstDeltaRad=Math.max(...native.first.map((v,i)=>Math.abs(result.first[i]-v)));
    delete result.first;
    console.log(result);
    assert.ok(result.maxPoseErrorM<1e-6&&Math.abs(result.time-10)<1e-8);
    assert.ok(result.maxFirstDeltaRad<.001&&result.maxMeanDeltaCm<.1);
    assert.equal(result.counts['loop > mj_step'],2000);
    assert.equal(result.counts['loop > f'],500);
    assert.equal(result.counts['loop > run'],500);
    tests.push(result);
  }
  assert.deepEqual(tests.pop(),tests[0]);
  writeFileSync(new URL('checks.json',import.meta.url),JSON.stringify({source:native.source,mujoco:native.mujoco,repeat:true,tests},null,2)+'\n');
}finally{await browser.close()}
