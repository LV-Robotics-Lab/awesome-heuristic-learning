import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {launch} from './serve.mjs';

const [policy,libero,directory,out]=process.argv.slice(2);
if(!directory)throw Error('Pass the temporary directory generated with samples.py');
const read=name=>readFileSync(resolve(directory,name));
const floats=b=>new Float64Array(new Uint8Array(b).buffer);
const hash=x=>createHash('sha256').update(x).digest('hex');
function metrics(a,b,pixels=false){
  assert.equal(a.length,b.length);
  let sum=0,squares=0,max=0,exact=0,peak=0;
  const hist=new Uint32Array(256);
  for(let i=0;i<a.length;i++){
    const d=Math.abs(a[i]-b[i]);
    if(!Number.isFinite(d))throw Error('Non-finite sample');
    sum+=d;squares+=d*d;
    if(d>max){max=d;peak=i}
    if(d===0)exact++;
    if(pixels)hist[d]++;
  }
  let p95=0,acc=0;
  if(pixels)for(;p95<255;p95++){acc+=hist[p95];if(acc>=.95*a.length)break}
  return {count:a.length,mae:sum/a.length,rmse:Math.sqrt(squares/a.length),max,peak,exact,
    ...(pixels?{p95,native:hash(a),chrome:hash(b)}:{})};
}

await launch(policy,libero,async(page,origin,chrome)=>{
  const reports={chrome,starts:[]};
  async function open(demo){
    await page.goto(origin+'/empty');
    return page.evaluate(async demo=>{
      const {receive}=await import('./lab/libero67/assets.js');
      const {init}=await import('./lab/libero67/engine.js');
      const signal=new AbortController().signal,loader=await receive(demo,signal);
      globalThis.driver=await init(signal,{data:loader.data,demo},({q,v,ctrl,warm})=>samples.push(...q,...v,...ctrl,...warm));
      return driver.info;
    },demo);
  }
  await open(true);
  const recording=await page.evaluate(()=>{
    const commands=[],phases=[];
    const run=driver.run({mode:'both',j:48});
    while(true){
      const e=run.next().value;
      if(e.kind==='cmdDemo'){
        phases.push(e.phase);
        if(e.move)commands.push(...e.move);
      }
      if(e.last)break;
    }
    run.return();
    return {commands,phases};
  });
  assert.deepEqual(recording.phases,JSON.parse(read('phases.txt')));
  const commands=read('commands.raw'),browser=new Float64Array(recording.commands);
  reports.recording={native:hash(commands),chrome:hash(browser),phases:recording.phases.length,
    values:metrics(floats(commands),browser)};
  console.log('Recorded observations',reports.recording);
  reports.driver=await open(false);
  for(let j=30;j<=49;j++){
    const x=await page.evaluate(j=>{
      globalThis.samples=[];
      const it=driver.run({mode:'both',j});
      while(true){
        const e=it.next().value;
        if(e.kind==='home'&&e.warm===10){
          it.return();
          const raw=b=>{
            let out='';
            for(let k=0;k<b.length;k+=16384)out+=String.fromCharCode(...b.subarray(k,k+16384));
            return btoa(out);
          };
          return {front:raw(e.rgb.front),wrist:raw(e.rgb.wrist),
             samples:raw(new Uint8Array(new Float64Array(samples).buffer)),pose:e.pose,time:e.sensor};
        }
      }
    },j);
    assert.ok(Math.abs(x.time-.498)<1e-10);
    const n=floats(read(j+'-steps.raw')),a=floats(Buffer.from(x.samples,'base64'));
    assert.equal(n.length,250*169);
    assert.equal(a.length,n.length);
    const numeric={};
    for(const [label,start,end] of [['qpos',0,58],['qvel',58,109],['ctrl',109,118],['warmStart',118,169]]){
      const select=values=>values.filter((_,i)=>i%169>=start&&i%169<end);
      numeric[label]=metrics(select(n),select(a));
    }
    const front=metrics(read(j+'-agentview.rgb'),Buffer.from(x.front,'base64'),true);
    const wrist=metrics(read(j+'-robot0_eye_in_hand.rgb'),Buffer.from(x.wrist,'base64'),true);
    const pose=metrics(floats(read(j+'-pose.raw')),x.pose);
    reports.starts.push({j,front,wrist,pose,exposure:x.time,numeric});
    console.log(j,front.mae,wrist.mae,numeric.qpos.max,numeric.ctrl.max);
  }
  writeFileSync(out||resolve(import.meta.dirname,'samples.json'),JSON.stringify(reports,null,2)+'\n');
});
