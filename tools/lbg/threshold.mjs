// Compare every Gymnasium action from two motor settings and 77 clock variants.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {simulate} from '../../docs/lab/classic/dynamics.js';
import {digest} from '../../docs/lab/classic/threshold.js';
import {tick} from '../../docs/lab/classic/policy.js';
import {CallLog} from '../../docs/lab/calls.js';

const read=p=>readFileSync(new URL(p,import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(read('../../docs/lab/classic/threshold.py.txt')),digest);
const starts=JSON.parse(read('../../docs/lab/classic/acro-resets.json'));
const native=JSON.parse(read('threshold.json'));
const {summary,examples,seeds}=JSON.parse(read('rounded.json'));
const drifts=[];
for(const [key,tapes] of Object.entries(examples))for(const [i,t] of tapes.entries()){
  const ref=native.examples[key][i];
  if(ref.actions!==t.actions)drifts.push([key,t.seed,ref.steps,t.steps]);
  else assert.deepEqual(t,ref);
}
assert.deepEqual(drifts,[['1.1-52',1033,423,500]]);
console.log('Unmodified Gymnasium and portable rounding differ on',drifts);
assert.equal(starts.length,50);
assert.deepEqual(seeds,starts.map((_,i)=>1000+i));
const todo=new Set([1,1.1].flatMap(m=>[null,...Array.from({length:76},(_,i)=>i)].map(k=>m+'-'+k)));
let total=0,changes=0,trajectories=0;
for(const row of summary){
  assert.ok(todo.delete(row.motor+'-'+row.threshold));
  const tape=[];
  let sum=0,hits=0,flips=0;
  const subset=examples[row.motor+'-'+(row.threshold??'None')];
  for(const [i,s] of starts.entries()){
    const env=simulate('acro',s);
    env.strength=row.motor;
    env.threshold=row.threshold??Infinity;
    const start=tape.length,history=[];
    const log=i===0&&subset?new CallLog():null;
    while(!env.done){
      const it=tick(env,'treeyeert');
      const n=env.steps;
      if(log){
        const visits=[];
        let op;
        while(!(op=log.next(it)).done){
          const {line}=op.value;
          if(line>0&&line<6)assert.equal(log.owner,'tick › action');
          if(line===6){
            assert.equal(env.steps,n+1);
            const calls=log.calls.map(f=>f.path);
            assert.equal(calls.filter(x=>x.endsWith(' › derivative')).length,4);
            assert.ok(calls.includes('tick › env.step › acroStep'));
          }else assert.equal(env.steps,n);
          visits.push(line);
        }
        assert.deepEqual(visits,env.reversed?[0,1,2,3,4,5,6]:[0,1,2,3,5,6]);
      }else for(const op of it){}
      if(env.reversed)history.push(n);
      tape.push(env.action);
    }
    assert.equal(env.flips,history.length);
    if(subset){
      assert.deepEqual({seed:seeds[i],steps:env.steps,flips:history,score:env.score,terminal:+env.terminal,
        actions:Buffer.from(tape.slice(start)).toString('hex')},subset[i]);
    }
    sum+=env.score;hits+=Number(env.terminal);flips+=env.flips;
    trajectories++;
  }
  assert.deepEqual([sum,hits,flips,tape.length,tape.length/50,sha(Buffer.from(tape))],
    [row.reward,row.reached,row.changes,row.ticks,row.mean_steps,row.sha256],'motor '+row.motor+' gate '+row.threshold);
  total+=tape.length;changes+=flips;
}
assert.equal(todo.size,0);
console.log({trajectories,total,changes});
