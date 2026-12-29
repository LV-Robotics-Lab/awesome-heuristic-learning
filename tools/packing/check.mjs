// Node 22+. Compare every bin choice against independent Python runs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {capacity, rules, seek, start, step, stream} from '../../docs/lab/packing/engine.js';

const reference = {
  funsearch: [204,'dca26f78c13ffd454dd85b7f9066820358e78978b15becf746c5931854c71d8d'],
  eoh: [217,'1d2991cc534b120cb4c9f2186b0c08a1d536254db43f52ecc68016b9177fc0a3'],
};
assert.equal(stream.length,500);
for (const [id,[bins,digest]] of Object.entries(reference)) {
  const s=start(id);
  const choices=[];
  for(let i=0;i<stream.length;i++){
    const events=[...step(s)];
    assert.deepEqual(events.map(x=>x.line),rules[id].lines.map((_,k)=>k));
    choices.push(s.selected);
    assert.equal(s.items[s.selected].at(-1),stream[i]);
    assert.ok(s.free[s.selected]>=0);
  }
  assert.equal(createHash('sha256').update(Buffer.from(choices)).digest('hex'),digest);
  assert.deepEqual(s,seek(id,500));
  assert.equal(s.bins,bins);
  assert.equal(s.total,29637);
  assert.equal(s.total,s.free.reduce((n,x)=>n+capacity-x,0));
  assert.deepEqual(step(s).next(),{done:true,value:true});
  console.log(id, s.count,'items,',bins,'bins,', (100*s.total/(s.bins*capacity)).toFixed(1)+'% fill');
}
