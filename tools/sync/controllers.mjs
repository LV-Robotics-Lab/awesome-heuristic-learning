// Run from a checkout with Node 22+. BASELINE optionally points to an
// earlier docs/lab directory for a step-by-step trajectory comparison.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {Runner} from '../../docs/lab/runner.js';
import {engine} from '../../docs/lab/vendor/mj311/index.js';
import {hashes} from '../../docs/lab/vendor/mj311/build.js';
import {instantiate} from '../../docs/lab/vendor/mj36/index.js';
import {models} from '../../docs/lab/envpool/models.js';
import {nativeFMA} from '../../docs/lab/vendor/fma.js';

const root=new URL('../../docs/lab/',import.meta.url);
const base=process.env.BASELINE?pathToFileURL(resolve(process.env.BASELINE)+'/'):root;
const read=file=>readFileSync(new URL(file,root));
const raw=(file,hash)=>{
  const b=gunzipSync(read(file+'.bin'));
  if(hash)assert.equal(createHash('sha256').update(b).digest('hex'),hash);
  return b;
};
const json=file=>JSON.parse(read(file+'.json'));
const lib=name=>new WebAssembly.Module(raw('vendor/mj311/'+name,hashes[name]));
const core=lib('engine'),math=lib(nativeFMA()?'fused':'scalar');
const refs=['simulation','variants','cheetah','tree'];
const load=path=>Promise.all(refs.map(name=>import(new URL('envpool/'+name+'.js',path))));
const [controllers,reference]=await Promise.all([load(root),load(base)]);
const active=process.argv.slice(2);
const logs=op=>op.calls?.flatMap(c=>Array(c.n).fill(c.path.split(' › ').at(-1)))??[];
const repeat=(name,n)=>Array(n).fill(name);

function setup([sim,variants,cheetah,tree],key,oracle){
  if(models[key]){
    const m=engine(core,math,raw('envpool/'+key,models[key].model));
    const env=sim.configs[key]?sim.physics(m,key):variants.create(key,m);
    if(oracle){
      for(const k of ['mj_step','mj_rnePostConstraint']){
        const orig=m[k];
        m[k]=(...a)=>{oracle.push('mj.'+k);return orig(...a)};
      }
    }
    return env;
  }
  const world=name=>instantiate(raw('vendor/mj36/'+name),raw('vendor/mj36/cheetah'));
  const d=world('engine'),starts=json('envpool/cheetah');
  if(oracle)for(const k of ['step','post']){
    const orig=d[k],prefix=key==='staged'?'d.':'data.';
    d[k]=(...a)=>{oracle.push(prefix+k);return orig(...a)};
  }
  if(key==='staged')return tree.tree(d,starts,json('envpool/planner'),world(nativeFMA()?'fused':'plan'));
  return cheetah.race(d,starts,key==='cpg');
}

for(const key of [...Object.keys(models),'gallop','cpg','staged']){
  if(active.length&&!active.includes(key))continue;
  const calls=[],env=setup(controllers,key,calls),direct=setup(reference,key);
  const final=env.config?({reach:14,double:7,pole:3,swim:7,stand:13,humanoid:13})[key]:9;
  const worldLine=env.config?final:8;
  const runner=new Runner({...env,lines:Array(final+1),readout:()=>[]});
  const seed=models[key]?60040000:100;
  const observed=new Set();
  let visits=0;
  runner.reset(seed);direct.reset(seed);
  for(let n=0;n<(key==='staged'?2:1000)&&!runner.done;n++){
    const old=env.data.time;
    const raw=direct.tick();
    let last;
    while(runner.next()){
      const e=raw.next();
      const op=runner.ops.at(-1),line=op.line,log=logs(op);
      assert.equal(e.done,false);
      assert.equal(e.value.line,line);
      assert.equal(runner.sequence,n+1);
      assert.equal(runner.event.line,line);
      assert.equal(runner.visited[line],n+1);
      assert.equal(runner.values[line],op.value);
      assert.deepEqual(env.data.ctrl,direct.data.ctrl);
      assert.deepEqual(env.data.qpos,direct.data.qpos);
      assert.deepEqual(env.data.qvel,direct.data.qvel);
      assert.equal(env.data.time,direct.data.time);
      assert.equal(env.data.time===old,line<worldLine,key+' world moved on L'+(line+1));
      assert.deepEqual(log.filter(x=>/^(mj\.|(?:data|d)\.(?:step|post)$)/.test(x)),calls.splice(0));
      if(line<worldLine&&key!=='staged')assert(op.owner.includes(' › ')||line===7);
      if(key==='double'){
        if(line===0)assert.deepEqual(log,['sin','sin','cos','cos']);
        if(line===1)assert.deepEqual(log,['atan2','atan2']);
      }
      if(key==='stand'){
        const write=n<15?1:n-15<=29.886?7:12;
        assert.equal(log.includes('d.ctrl.set'),line===write);
        if(line===5)assert.deepEqual(log,repeat('ramp',4));
        if(line===6)assert.equal(log.filter(k=>k==='set').length,14);
      }
      if(key==='walker'){
        if(line===1)assert.deepEqual(log,repeat('phase_sin',4));
        if(line===2)assert.deepEqual(log,[0,1].flatMap(()=>[...repeat('phase_cos',3),'phase_sin','sat']));
        if(line===3)assert.deepEqual(log,repeat('sat',2));
      }
      if(key==='trot'){
        if(line===6)assert.deepEqual(log,['clip']);
        if(line===7)assert.deepEqual(log,[...repeat('sat',8),...repeat('clip',4),'d.ctrl.set']);
      }
      if(key==='humanoid'&&line===9)assert.equal(log.filter(x=>x==='balance').length,3);
      if(key==='humanoid'&&line===13)assert(op.calls.some(x=>x.path==='tick › rewardHumanoid › center'));
      if(key==='pusher'&&line===8)assert(op.calls.some(x=>x.path==='tick › distance › points'));
      if(key==='cpg'&&line===1)assert.deepEqual(log,repeat('sin',10));
      if(key==='gallop'&&line===3)assert.equal(op.value,String(n%6));
      if(key==='staged'){
        if(line===3)assert(log.includes('simulateOne')&&!log.includes('bestEight'));
        if(line===4)assert.deepEqual(log,['bestEight']);
        if(line===5)assert.deepEqual(log,Array(8).fill(['baseline','proposals']).flat());
      }
      observed.add(line);last=line;visits++;
    }
    const completion=raw.next();
    assert(completion.done);
    assert.equal(last,final);
    assert.equal(!!completion.value,runner.done);
    assert.deepEqual(env.metrics(),direct.metrics());
    assert.equal(runner.state().trace.complete,true);
    assert(Math.abs(env.data.time-old-env.dt)<1e-10);
  }
  assert.equal(observed.size,final+1,key+' branch coverage');
  const moves=env.metrics().moves;
  if(key!=='staged')assert(runner.done);
  runner.reset(seed);
  assert.deepEqual(runner.state().trace.ops,[]);
  assert.equal(runner.state().line,-1);
  assert.equal(env.data.time,0);
  if(key==='double'||key==='pole'){
    runner.advance(.51,'trace');
    assert.equal(runner.ops.length,0);
    runner.advance(.02,'trace');
    assert.equal(runner.ops.length,1);
    env.kick();
    assert.equal(env.data.time,0);
    while(runner.next()){}
    const trace=logs(runner.ops.at(-1));
    assert(trace.indexOf('applyPush')>=0&&trace.indexOf('applyPush')<trace.indexOf('mj.mj_step'));
    assert(trace.indexOf('clearPush')>trace.lastIndexOf('mj.mj_step'));
    assert.equal(env.data.qfrc_applied[0],0);
    assert(env.metrics().perturbed);
  }
  console.log(key,moves,'cycles',visits,'visits');
}
