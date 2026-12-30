// First compare independent runs. Then isolate policy arithmetic by feeding
// both the same observations. Run from the repository root with Node 22+.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {load,keysToVW} from '../../docs/lab/g1walk/index.js';

const root=new URL('../../docs/lab/',import.meta.url);
const io=globalThis.fetch;
globalThis.fetch=async url=>{
  assert.ok(['g1walk/','vendor/mj315/'].some(k=>url.href.startsWith(root.href+k)));
  return new Response(await readFile(url));
};
let debug;
const args=process.argv.slice(2).filter(k=>!k.startsWith('--'));
const options={accelerate:!process.argv.includes('--scalar'),debug:xs=>{debug=xs}};
const task=await load({options,zh:false}).finally(()=>globalThis.fetch=io);
const {model,data}=task;
const ref=args.length?await readFile(args[0]):null;
const a=ref&&new Float64Array(ref.buffer,ref.byteOffset,ref.byteLength/8);
const group=['input','internal','time','ctrl','qpos','qvel'];
const counts=[2,19,1,29,36,35];
const n=counts.reduce((a,b)=>a+b);
const hash=createHash('sha256');
const errors=counts.map(()=>({steps:0,max:0}));
const once=()=>{
  const g=task.tick();let e,i=0;
  while(!(e=g.next()).done)assert.equal(e.value.line,i++);
  assert.equal(i,task.lines.length);
  return e.value;
};
if(a)assert.equal(a.length,n*19000);
assert.equal(task.raw.length,816);
let low=Infinity;
try{
  for(let i=0;i<19000;i++){
    const done=once();
    const row=new Float64Array([...debug,data.time,...data.ctrl,...data.qpos,...data.qvel]);
    low=Math.min(low,data.qpos[2]);
    hash.update(row.subarray(21));
    let offset=0;
    if(a)counts.forEach((width,j)=>{
      let max=0;
      for(let k=offset;k<offset+width;k++)max=Math.max(max,Math.abs(row[k]-a[n*i+k]));
      if(max!==0){
        const d=errors[j];d.max=Math.max(max,d.max);d.steps++;
        if(d.steps===1){
          const k=row.findIndex((v,index)=>index>=offset&&index<offset+width&&v!==a[n*i+index]);
          console.log('First difference',group[j],i+1,k-offset,row[k],a[i*n+k],max);
        }
      }
      offset+=width;
    });
    assert.equal(done,i===18999,'Unexpected stop at '+(i+1));
  }
  const hex=hash.digest('hex');
  console.log(task.mj.accelerated?'fused':'scalar',hex,low,Array.from(data.qpos.slice(0,3)));
  if(a)console.log(JSON.stringify(Object.fromEntries(group.map((key,i)=>[key,errors[i]]))));
  assert.equal(hex,'f65e5c21bfa648c683dee91f59dcfe15eee028e7bd1dd45a03d101003992b370');
  assert.ok(errors.every((e,i)=>e.max<=[0,4e-7,0,1.1e-7,2.8e-7,3.6e-6][i]));
  if(a){
    // Isolate policy arithmetic. The worker never receives the reference.
    task.reset();
    const step=task.mj.mj_step;
    let count=0,wrong=0,first=null,max=0;
    task.mj.mj_step=()=>{
      const k=count*n;
      data.time=a[k+21];
      data.qpos.set(a.subarray(k+51,k+87));
      data.qvel.set(a.subarray(k+87,k+122));
      count++;
    };
    for(let i=0;i<19000;i++){
      assert.equal(once(),i===18999);
      for(let j=0;j<29;j++){
        const want=a[i*n+22+j],got=data.ctrl[j];
        if(want!==got){
          first??={i,j,want,got};wrong++;max=Math.max(max,Math.abs(want-got));
        }
      }
    }
    task.mj.mj_step=step;
    console.log('Controller on native observations',551000-wrong,'of 551000 identical',first,max);
    assert.equal(wrong,0);
  }
  task.reset();
  assert.equal(data.time,0);
  task.drive(['UP']);
  for(let i=0;i<1400;i++)assert.equal(once(),false);
  assert.ok(data.qpos[0]>.2);
  assert.deepEqual(keysToVW(new Set(['LEFT']),1,0,0,0,0),[0,.76]);
  assert.deepEqual(keysToVW(new Set(['DOWN']),1,0,0,0,0),[-.38,0]);
  assert.deepEqual(keysToVW(new Set(['UP','SHIFT']),1,.55,.5,1,2),[1.28,0]);
}finally{model.delete()}
