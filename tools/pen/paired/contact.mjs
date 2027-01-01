// Compare every 5 ms sample on fresh wide-pen diagnostic runs.
// Chrome receives a release number only. All comparisons happen in Node.
// Only scalar distances, event times and hashes leave this process.
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {launch} from './serve.mjs';

const [source,...ids]=process.argv.slice(2);
if(!source)throw Error('node contact.mjs unitree [seed ...]');
const native=fileURLToPath(new URL('contact.py',import.meta.url));
const seeds=ids.length?ids.map(Number):[1845266,1845536];
const checked=new Set(seeds);
assert.equal(checked.size,seeds.length);
const runs=[];
function unpack(x){
  const raw=Buffer.from(x.path,'base64');
  assert.equal(raw.length,12001*7*8);
  delete x.path;
  x.poseSHA256=createHash('sha256').update(raw).digest('hex');
  return new Float64Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
}
function measure(x,a,y,b){
  assert.equal(x.commands,y.commands);
  const eyeDifference=Math.max(...x.eye.map((v,i)=>Math.abs(v-y.eye[i])));
  assert.ok(eyeDifference<1e-13);
  const before=Math.min(x.floor??12001,y.floor??12001);
  const mm=[.000001,.001,.1,1,10,50,100].map(v=>({mm:v,step:null}));
  let first=null,peak=0,index=0,center30sMm=null;
  const delta=j=>a[j]-b[j];
  for(let i=0;i<=12000;i++){
    const j=i*7;
    const dist=1000*Math.hypot(delta(j),delta(j+1),delta(j+2));
    if(i===6000)center30sMm=dist;
    if(i<before&&dist>peak){peak=dist;index=i}
    for(const p of mm)if(p.step===null&&dist>=p.mm)p.step=i;
    for(let k=0;k<7;k++){
      assert.ok(Number.isFinite(a[j+k])&&Number.isFinite(b[j+k]));
      if(first===null&&a[j+k]!==b[j+k])first=i;
    }
  }
  assert.ok(first===null||first>0);
  return {frames:12001,maxEyeDifference:eyeDifference,firstUnequalPenStep:first,center30sMm,
    beforeEitherFloor:{count:before,peakCenterMm:peak,step:index},centersFirstMeet:mm};
}
await launch(source,async(page,origin,chrome)=>{
  for(const seed of seeds){
    const host=JSON.parse(execFileSync(process.env.PYTHON||'python3.12',[native,source,String(seed)],
      {maxBuffer:1024*1024*2,encoding:'utf8'}));
    const ref=unpack(host),browser=[];
    for(const accelerate of [true,false]){
      let python;
      for(const grip of ['noesis-wide-base','noesis-wide']){
        await page.goto(origin+'/empty');
        const test=await page.evaluate(async({grip,seed,accelerate})=>{
          const [{load},{Runner}]=await Promise.all([import('./lab/pen/index.js'),import('./lab/runner.js')]);
          const task=await load({zh:false,signal:new AbortController().signal,options:{grip},accelerate});
          const runner=new Runner(task);
          runner.reset(seed);
          const {s}=task.audit(),buf=new Float64Array(12001*7);
          let cursor=0;
          const capture=()=>{buf.set(task.data.qpos.subarray(22,29),cursor*7);cursor++};
          capture();
          while(!runner.done){
            if(runner.next()&&s.key==='advance')capture();
          }
          if(cursor!==12001||task.mj.warning())throw Error('Trajectory length or solver error');
          const {score,eye}=task.audit(),raw=new Uint8Array(buf.buffer);
          let bytes='';
          for(let j=0;j<raw.length;j+=8192)bytes+=String.fromCharCode(...raw.subarray(j,j+8192));
          return {grip,accelerated:task.mj.accelerated,phase:s.phase,eye:[...eye],commands:s.digests.applied,
            floor:score.floor,turns:score.turns,passed:score.passed,path:btoa(bytes)};
        },{grip,seed,accelerate});
        const measured=unpack(test);
        assert.equal(test.commands,host.commands);
        if(!python)python=test;
        else{
          assert.deepEqual(test.eye,python.eye);
          for(const k of ['poseSHA256','floor','turns','passed'])assert.equal(test[k],python[k],k);
          browser.push({accelerated:test.accelerated,python,vm:test,vsCPU:measure(host,ref,test,measured)});
        }
      }
    }
    runs.push({seed,chrome,host,browser});
  }
});
console.log(JSON.stringify(runs,null,2));
