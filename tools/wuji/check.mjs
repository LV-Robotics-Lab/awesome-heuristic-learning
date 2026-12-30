// Node 22.12+ or later. Exercise the actual browser adapter and generator.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {Runner} from '../../docs/lab/runner.js';
import {load} from '../../docs/lab/wuji/index.js';
import info from '../../docs/lab/wuji/model.js';

const refs=JSON.parse(await readFile(new URL('native.json',import.meta.url),'utf8'));
const root=new URL('../../docs/lab/',import.meta.url),realFetch=globalThis.fetch;
globalThis.fetch=async url=>{
  assert.ok(['wuji/','vendor/mj315/'].some(s=>url.href.startsWith(root.href+s)));
  return new Response(await readFile(url));
};
const accelerated=!process.argv.includes('--scalar');
const selected=process.argv.find(x=>x.startsWith('--name='))?.slice(7);
let samples=0,count=0;
const digest=()=>createHash('sha256');
for(const [name,size] of Object.entries({lite:171,paced:218,clock:144,pinky:208})){
  if(selected&&name!==selected)continue;
  const task=await load({options:{wuji:name,accelerate:accelerated}});
  const {model,data}=task,runner=new Runner(task);
  const rows=refs.filter(x=>x.name===name);
  const balls=task.dt===.002;
  try{
    if(!accelerated)assert.equal(task.mj.accelerated,false);
    assert.equal(task.seeds.length,balls?641:513);
    assert.equal(task.guide.notes.length,task.lines.length);
    assert.equal(task.raw,info.sources[name].raw);
    assert.equal(Buffer.byteLength(task.raw),size);
    for(const row of rows){
      const {seed,steps}=row;
      runner.reset(seed);
      assert.equal(data.time,0);
      const controls=digest(),states=digest(),contacts=digest();
      let measured=0,reads=0;
      const contact=new Float64Array(2);
      while(!runner.done){
        const prior=data.time;
        runner.step();
        if(data.time!==prior){
          measured++;
          controls.update(data.ctrl);
          states.update(data.qpos);states.update(data.qvel);
          const {mask,depth}=task.lastContact();
          contact[0]=mask;contact[1]=depth;contacts.update(contact);
          const op=runner.ops.at(-1);
          assert.equal(op.owner,'tick › advance');
          assert.equal(op.calls[0].path,'tick › advance › mj_step');
          assert.ok(op.calls.some(c=>c.path==='tick › advance › contacts'));
        }else if(name==='pinky'&&runner.event.line===1&&!runner.done){
          const q=task.detail().reading;
          reads++;
          assert.equal(q.reads,reads);
          const calls=runner.ops.at(-1).calls;
          assert.equal(calls[0].path,'tick › p › Pinky.__getitem__');
          assert.equal(calls[1].path,'tick › p › Pinky.__getitem__ › sample');
          if(reads===1&&seed===5927607605915811){
            assert.equal(q.tick,355);assert.equal(q.delay,2);
            assert.equal(q.mcp,.256);assert.equal(q.dip,-.38);assert.equal(q.jump,true);
          }
        }
      }
      assert.equal(measured,steps);
      assert.equal(reads,row.result.reads??0);
      assert.equal(controls.digest('hex'),row.controls,name+' controls '+seed);
      assert.equal(states.digest('hex'),row.states,name+' states '+seed);
      assert.equal(contacts.digest('hex'),row.contacts,name+' contacts '+seed);
      const {result}=task.detail();
      for(const [key,v] of Object.entries(row.result)){
        const got=result[key],message=name+' '+seed+' '+key+' '+got+' vs '+v;
        if(typeof v==='number')assert.ok(Math.abs(got-v)<=1e-10,message);
        else assert.equal(got,v,message);
      }
      samples+=measured;count++;
      console.log(name,seed,measured,result.turns??result.net_turns,result.passed??(name==='paced'?result.strict:result.success));
    }
    runner.reset();
    assert.equal(data.time,0);assert.equal(task.detail().result,null);
    assert.equal(task.detail().reading,null);assert.equal(task.detail().early,0);
    assert.throws(()=>runner.reset(-1),/Unknown Wuji/);
  }finally{model.delete()}
}
globalThis.fetch=realFetch;
assert.ok(count>0);
console.log('Verified',samples,'steps in',count,'runs');
