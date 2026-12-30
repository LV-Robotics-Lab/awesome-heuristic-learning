// Run against the pinned original repository. No source generation or eval.
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {create,decode,game,revision} from '../../docs/lab/rps/core.js';

const root=resolve(process.argv[2]??'.');
const src=path=>read(resolve(root,path));
const data=path=>JSON.parse(src(path));
const local=path=>read(new URL('../../docs/lab/rps/'+path,import.meta.url));
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),revision);
assert.equal(sha(src('play/session.mjs')),'7e54e16632b4b7ba52e3b546e3d1cddbb6fc286b80b7d703d79b1ce7aa35da90');
const {newMatch}=await import(pathToFileURL(resolve(root,'play/session.mjs')));
const model=data('results/frozen.json').models.find(m=>m.id==='cycle');
assert.equal(sha(create.toString()),model.sha256);
assert.equal(model.bytes,19);
assert.equal(create.toString(),src('models/cycle.js').toString());
assert.equal(decode.toString(),src('labs/dollar/decoder.js').toString());
assert.equal(Buffer.byteLength(decode.toString()),34);
assert.deepEqual(local('rps.bin'),src('labs/dollar/rps.bin'));
assert.deepEqual(local('LICENSE'),src('LICENSE'));
const [byte]=local('rps.bin');
assert.equal(byte,0x24);
const en=s=>s;
const transitions=data('labs/states/transitions.json');
assert.equal(transitions.length,30);
for(const {p,last,a,next,forecast} of transitions){
  assert.equal(create(p??undefined)(a),forecast);
  assert.equal(decode(byte+64*last)(a),forecast);
  assert.equal(8/a|(p??undefined)/4,next);
}
const fixture=data('results/demo.json').cycle;
const demos={};
let rounds=0,seals=0,reviews=0;
const visits=new Set();
function play(pattern,length,first){
  const original=newMatch([{id:'cycle',create}],'cycle',first);
  const session=game(en,byte,()=>first/3);
  let s=session.state();
  assert.equal(s.readout.waiting,true);
  assert.deepEqual(s.readout.turn,{});
  assert.equal(s.trace.ops[0].value,'Round 1 locked');
  assert.equal(s.trace.ops[0].calls.at(-1).path,'tick › opening › random');
  assert.equal(session.step(),false);
  let expected;
  for(let i=0;i<length;i++){
    const move=+pattern[i%pattern.length];
    const prior=s.readout;
    assert.equal(session.submit(move),true);
    assert.equal(session.submit(0),false);
    s=session.state();
    assert.deepEqual(s.readout.turn,{human:move});
    assert.deepEqual(s.readout.score,prior.score);
    assert.equal(s.trace.seq,i+1);
    assert.equal(s.line,1);
    assert.equal(s.readout.review,null);
    expected=original.throwHand(move);
    const {human,other,called,result}=expected.hands.at(-1);
    const order=i?[2,3,4,5,6,7,8,9,i===29?11:10]:[2,3,9,10];
    for(const line of order){
      assert.equal(session.step(),true);
      s=session.state();
      assert.equal(s.line,line);
      const {turn,review,score,n}=s.readout;
      const op=s.trace.ops.at(-1);
      assert.deepEqual(turn,line<9?{human,other,called}:{human,other,called,result});
      assert.equal(n,line<9?i:i+1);
      assert.deepEqual(score,line<9?prior.score:expected.score);
      if(line>=4&&line<=8){
        assert.equal(op.owner,'tick › audit');
        assert.equal(review.lo!=null,line>=6);
        assert.equal(review.p!=null,line>=7);
        assert.equal(review.bits!=null,line>=8);
        if(line===8){
          const {a,before,p,bits,old,after}=review;
          assert.equal(bits,called);
          assert.equal(after,byte+64*a);
          const row={p:before??null,last:old>>6,a,next:p,forecast:bits};
          assert.ok(transitions.some(r=>JSON.stringify(r)===JSON.stringify(row)));
          visits.add(JSON.stringify(row));
          reviews++;
        }
      }
      if(line===10){
        assert.equal(op.value,'Round '+(i+2)+' locked');
        assert.deepEqual(op.calls.map(c=>c.path),['tick › seal','tick › seal › predict','tick › seal › counter']);
        seals++;
      }
    }
    assert.equal(s.trace.complete,true);
    assert.equal(s.done,expected.done);
    assert.equal(s.readout.waiting,!expected.done);
    assert.equal(s.readout.attempts,expected.attempts);
    assert.equal(s.readout.hits,expected.hits[0]);
    assert.equal(s.readout.hands.length,i+1);
    assert.equal(session.step(),false);
    rounds++;
  }
  if(length===30){
    assert.equal(session.submit(1),false);
    assert.equal(s.trace.ops.some(e=>e.line===10),false);
    demos[pattern]={hit:s.readout.hits,n:s.readout.attempts};
    assert.deepEqual(demos[pattern],fixture[pattern]);
  }
  session.reset();
  assert.deepEqual(session.state(),game(en,byte,()=>first/3).state());
}
for(let first=0;first<3;first++){
  for(const key of Object.keys(fixture))play(key,30,first);
  for(let i=0;i<243;i++)play(i.toString(3).padStart(5,'0'),5,first);
}
assert.equal(visits.size,30);
assert.equal(seals,rounds-18);
assert.equal(reviews,rounds-18-729);
assert.throws(()=>game(en,byte).submit(3),RangeError);
assert.throws(()=>game(en,0));
console.log(JSON.stringify({revision,cycle:model.sha256,decoder:sha(decode.toString()),packed:sha(local('rps.bin')),
  visits:visits.size,fullMatches:18,fiveRoundPrefixes:729,rounds,seals,reviews,demos},null,2));
