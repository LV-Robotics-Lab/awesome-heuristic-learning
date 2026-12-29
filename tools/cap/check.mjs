import assert from 'node:assert/strict';
import {start,step,lines} from '../../docs/lab/cap/geometry.js';
const state=start();
const events=[...step(state)];
assert.equal(new Set(events.map(e=>e.line)).size,lines.length);
const [small,bisector]=state.original, [large,diameter]=state.paths;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-12);
assert.equal(small.length,7);
assert.deepEqual(bisector,[small[0],small[3]]);
for(let i=0;i<7;++i) {
  const x=Math.cos(i*Math.PI/3), y=Math.sin(i*Math.PI/3);
  near(small[i][0],.05*x); near(small[i][1],.05*y);
  near(large[10*i][0],.1*x-.05/7); near(large[10*i][1],.1*y);
}
near(state.offset,-.05/7);
near(diameter[0][0],.1); near(diameter.at(-1)[0],-.1);
for(const p of diameter)near(p[1],0);
console.log('Verified two polygons, two bisectors and the duplicate endpoint shift.');
