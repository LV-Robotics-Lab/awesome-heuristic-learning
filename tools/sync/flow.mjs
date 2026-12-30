// At every suspension compare the live trace, controller samples and integration
// counts with independent calls to the shipped solvers. The native checks live
// in tools/flow and also verify the field values against the released code.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Pair,Basin} from '../../docs/lab/flow/engine.js';
import {Experiment} from '../../docs/lab/flow/dynamics.js';
import {Tank,Cylinder} from '../../docs/lab/flow/models.js';
import {Film,Jets} from '../../docs/lab/flow/film.js';

const bytes=name=>readFileSync(new URL('../../docs/lab/flow/'+name,import.meta.url));
const array=file=>new Float64Array(Uint8Array.from(bytes(file)).buffer);
const solver=await WebAssembly.compile(bytes('mixing.wasm'));
const mix=new Pair(solver,3),refs=[4,3].map(k=>new Basin(solver,k));
function record(run){
  const {event,execution:p}=run.snapshot(),op=p.ops.at(-1);
  assert.equal(op.line,event.line);
  assert.equal(op.value,event);
  assert.equal(p.visited[event.line],run.t+1);
  const calls=op.calls||[];
  return name=>calls.filter(c=>c.path.endsWith(' › '+name)).reduce((n,c)=>n+c.n,0);
}
for(let n=0;n<8;){
  mix.next();
  const count=record(mix),{line,progress,value}=mix.event;
  assert.equal(count('basin.solve › this.env.run'),+(line===6));
  assert.equal(count('other.solve › this.env.run'),+(line===6));
  assert.equal(count('basin.env.reward'),+(progress===250));
  assert.equal(count('basin.score'),+(line===7));
  for(const [j,ref] of refs.entries()){
    if(line===5)ref.choose(n);
    if(line===6)ref.solve(10);
    if(line===7)ref.score();
    assert.equal(mix.both[j].total,ref.total);
    assert.equal(mix.both[j].action,ref.action);
    if(line===6)assert.deepEqual(mix.both[j].fields,ref.fields);
    if(progress===250&&!j)assert.equal(value,ref.env.reward());
  }
  if(line===7)n++;
}
console.log('Mixing',mix.updates,'integrations on each side');

for(const name of ['vortex','sloshing','film']){
  const film=name==='film',tank=name==='sloshing';
  const initial=film?array('film.bin'):tank?array('release.bin'):null;
  const run=new Experiment(name,initial,2,'instant'),ref=film?new Film(initial,2):tank?new Tank(initial):new Cylinder();
  const jets=film?new Jets():null;
  const divisions=film?10:tank?2:1,steps=tank||film?50:5;
  let old=ref.view(),partial=0,visits=0;
  while(!run.done&&visits<1000&&(tank||ref.count<16)){
    run.next();visits++;
    const count=record(run),{line,progress,value,vector}=run.event;
    const advancing=line===run.stepLine;
    const entering=advancing&&!partial;
    assert.equal(count('env.command'),+entering);
    assert.equal(count('env.finish'),+(advancing&&!progress));
    assert.equal(count(film?'env.substep':'env.integrate'),advancing?divisions:0);
    if(film){
      if(line===4)assert.equal(count('Jets.lines › Float64Array.from › mean'),5);
      if(line===9)assert.equal(count('Jets.lines › history.push'),1);
      if(line===13)assert.deepEqual(vector,jets.act(ref.observe()));
      if(entering)assert.equal(count('other.act › Jets.lines'),1);
    }
    if(entering){
      if(film)ref.command(jets.u);
      else if(tank)ref.command(run.values[8].value);
      else ref.command(...run.values[5].value);
    }
    if(advancing){
      for(let j=0;j<divisions;j++){
        if(film)ref.substep(partial);
        else ref.integrate(partial);
        partial++;
      }
      assert.equal(partial,progress||steps);
      if(!progress){
        ref.finish();partial=0;
        assert.equal(value,ref.reward);
      }
      old=ref.view();
    }
    assert.equal(run.updates,steps*ref.count+partial);
    assert.deepEqual(run.snapshot().fields[0],old);
  }
  assert.equal(ref.count,tank?11:16);
  assert.equal(run.done,tank);
  console.log(name,visits,'visits,',run.updates,'integrations');
}
