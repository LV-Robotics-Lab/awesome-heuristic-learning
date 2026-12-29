// node tools/go/check63.mjs /path/to/beating-neural-nets/go [--full]
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {openEngine,vertex,cap,pass} from '../../docs/lab/go63/engine.js';

const base=resolve(process.argv[2]);
const model=resolve(base,'6.3/selected/policy.bin');
const wasm=readFileSync(new URL('../../docs/lab/go63/player.wasm',import.meta.url));
const bytes=readFileSync(model);
await assert.rejects(openEngine(wasm,bytes.slice(0,-1)),/policy-hash/);
const engine=await openEngine(wasm,bytes);
assert.equal(engine.trees,49764);
assert.equal(engine.state().komi,7.5);
assert.equal(engine.state().legal.reduce((x,y)=>x+y),362);
for(const move of [-1,362,1.5])assert.throws(()=>engine.play(move),/invalid-vertex/);
engine.play(0);
assert.throws(()=>engine.play(0),/illegal/);
engine.reset([1,0,19]);
assert.equal(engine.state().board[0],0); // corner capture
assert.deepEqual(engine.state().captures,[1,0]);
assert.throws(()=>engine.play(0),/illegal/); // suicide
engine.reset([pass,pass]);
assert(engine.state().finished);
assert.throws(()=>engine.play(pass),/illegal/);
assert.equal(engine.state().area,0);

const lines=gunzipSync(readFileSync(resolve(base,'6.3/endpoint.csv.gz'))).toString().trim().split(/\r?\n/);
const rows=lines.slice(1).map(line=>{
  const [rival,seed,side,result,agreement,diff,peerDiff,trials,moves]=line.split(',');
  return {rival,seed:Number(seed),side,result,agreement,diff:Number(diff),peerDiff:Number(peerDiff),trials:Number(trials),moves:moves?moves.split(' ').map(Number):[]};
});
const wins={gnu:0,kata:0,pachi:0};
let replayed=0,plies=0;
for(const row of rows){
  if(!row.moves.length){assert.equal(row.agreement,'unfinished');continue}
  engine.reset(row.moves,row.seed);
  const s=engine.state();
  assert.equal(s.passes,2);
  assert.equal(s.area-s.komi,row.diff);
  const result=(Math.sign(row.diff)!==Math.sign(row.peerDiff))?'unresolved':
    ((row.side==='B')===(row.diff>0))?'win':'loss';
  assert.equal(row.result,result);
  if(result==='win')wins[row.rival]++;
  replayed++;plies+=s.ply;
}
assert.equal(replayed,1532);assert.equal(plies,546314);
assert.deepEqual(wins,{gnu:279,kata:64,pachi:384});
console.log('Record replay only:',replayed,'completed games,',plies,'plies. Wins',wins);

const full=process.argv.includes('--full');
let exact=0,total=0;
for(const row of rows.slice(0,full?2:4)){
  const input=[],predictions=[];
  engine.reset([],row.seed);
  const other=row.side==='B'?'W':'B';
  const n=full?row.moves.length:14;
  let matched=0,off=-1;
  for(let k=0;k<n;k++){
    const who=k%2?'W':'B',i=row.moves[k];
    if(who===other){
      input.push('play '+who+' '+vertex(i));
      engine.play(i);
      continue;
    }
    const r=engine.search();
    assert(r.fresh>=0&&r.fresh<=cap);
    assert.equal(Math.max(...r.counts),r.counts[r.choice]);
    assert(engine.state().legal[r.choice]);
    input.push('genmove '+who);
    predictions.push([k,vertex(r.choice),r.fresh]);
    if(r.choice!==i){off=k;break}
    engine.play(i);matched++;
  }
  input.push('stats','quit');
  const log=execFileSync(resolve(base,'6.3/selected/player'),['--policy',model,'--seed',String(row.seed),'--visits',String(cap)],
      {input:input.join('\n')+'\n',encoding:'utf-8'}).trim().split(/\r?\n\r?\n/);
  let same=0;
  for(const [k,p] of predictions){
    if(log[k]!=='= '+p)break;
    same++;
  }
  console.log(row.seed,row.side,'matched archived opening',matched,'first difference at ply',off<0?'none':off+1,
    'native agreement until divergence',same,'/',predictions.length);
  exact+=same;total+=predictions.length;
  assert.equal(off,-1);
  assert.equal(same,predictions.length);
  if(full)assert.equal(predictions.reduce((total,p)=>total+p[2],0),row.trials);
}
console.log('Native and browser decisions:',exact,'/',total);
