// Exercise each control path at the actual Runner suspensions. Optionally
// compare to a separate earlier docs/lab directory via BASELINE.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Runner} from '../../docs/lab/runner.js';
import {nested} from '../../docs/lab/calls.js';
import {describe} from '../../docs/lab/classic/program.js';
import {boxProgram} from '../../docs/lab/classic/box/program.js';
import {trials} from '../../docs/lab/classic/box/parameters.js';

const root=new URL('../../docs/lab/',import.meta.url);
const base=process.env.BASELINE?pathToFileURL(resolve(process.env.BASELINE)+'/'):root;
const bytes=file=>readFileSync(new URL('classic/'+file,root));
const read=file=>JSON.parse(bytes(file));
const local=process.argv[2]||new URL('../media/sources/hl-acrobot_tree_policy.json.txt',root);
const pinned='https://raw.githubusercontent.com/Trinkle23897/learning-beyond-gradients/'+
  '7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/heuristic_learning/results/acrobot_tree_policy.json';
const raw=existsSync(local)||process.argv[2]?readFileSync(local):Buffer.from(await (await fetch(pinned)).arrayBuffer());
assert.equal(createHash('sha256').update(raw).digest('hex'),'cd1531533b1ab8ed0630e23f41e17caac74e28c25158fc90569d291ac9e713ac');
const tree=JSON.parse(raw);
const streams=read('box/seeds.json');
const load=dir=>Promise.all(['dynamics','policy','box/physics','box/policy'].map(x=>import(new URL('classic/'+x+'.js',dir))));
const [live,old]=await Promise.all([load(root),load(base)]);
const setup=async ([{simulate},{tick},{simulateBox,loadBox},{tickBox}],key,variant,i)=>{
  if(trials[key]){
    const kernel=await loadBox(bytes('box/world.wasm'));
    const env=simulateBox(kernel,key,streams[i]);
    return {env,cycle:()=>nested('tickBox',tickBox(env,variant)),...boxProgram(key,variant,x=>x)};
  }
  const env=simulate(key,read(key+'-resets.json')[i]);
  return {env,cycle:()=>tick(env,variant,tree),...describe(key,variant,x=>x)};
};
const counts=new Map();
const include=(op,suffix,n=1)=>assert.equal((op.calls||[]).filter(x=>x.path.endsWith(suffix)).reduce((s,x)=>s+x.n,0),n,suffix);
for(const key of ['mountain','cart','acro','walker','lunar']){
  const variants=trials[key]?Object.keys(trials[key]):['initial','improved',...(key==='acro'?['tree']:[])];
  for(const variant of variants){
    const ids=trials[key]?[0]:[0,1,2,3,4];
    const covered=new Set();
    let visits=0;
    for(const i of ids){
      const {env,cycle,lines}=await setup(live,key,variant,i);
      const direct=await setup(old,key,variant,i);
      const runner=new Runner({tick:cycle,lines,time:()=>env.steps,readout:()=>[]});
      while(!runner.done){
        const n=env.steps,ref=direct.cycle();
        const pose=env.pose?.slice();
        while(runner.next()){
          const original=ref.next(),op=runner.ops.at(-1);
          const moved=op.line===lines.length-1;
          assert.equal(op.line,original.value.line);
          assert.equal(env.steps,n+Number(moved));
          assert.equal(env.score,direct.env.score);
          assert.deepEqual(env.state,direct.env.state);
          assert.deepEqual(env.pose,direct.env.pose);
          assert.deepEqual(env.action,direct.env.action);
          assert.deepEqual(env.gait,direct.env.gait);
          assert.equal(runner.state().line,op.line);
          assert.equal(runner.sequence,n+1);
          covered.add(op.line);visits++;
          if(!moved){
            assert.deepEqual(pose,env.pose);
            include(op,'env.step',0);
            if(env.pending!=null)assert(Number.isInteger(env.pending));
            continue;
          }
          assert.equal(env.pending,null);
          include(op,'env.step');
          if(key==='lunar'){
            include(op,'lunarStep › impulse › rng.random',2);
            include(op,'lunarStep › impulse › kernel.thrust',Number(!!env.action));
            include(op,'lunarStep › kernel.advance');
          }else if(key==='walker'){
            include(op,'walkerStep › kernel.motor',4);
            include(op,'walkerStep › kernel.ray',10);
            include(op,'walkerStep › kernel.advance');
          }else if(key==='acro'){
            include(op,'acroStep › derivative');
            include(op,'acroStep › slope › derivative',3);
          }else include(op,'env.step › '+(key==='cart'?'cartStep':'carStep'));
        }
        const end=ref.next();
        assert(end.done);
        assert.equal(runner.done,end.value);
        assert.equal(runner.count,env.steps);
        assert.equal(runner.completed,true);
      }
      assert.equal(env.outcome,direct.env.outcome);
      env.kernel?.dispose();direct.env.kernel?.dispose();
    }
    counts.set(key+'/'+variant,{visits,lines:[...covered].sort((a,b)=>a-b)});
  }
}
console.log(Object.fromEntries(counts));
