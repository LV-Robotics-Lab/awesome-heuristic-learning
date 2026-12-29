import assert from 'node:assert/strict';
import {identify, predict, rhs, rk4, fitCosine} from '../../docs/lab/equations/fit.js';

const reference = [
  [0, -10, 10, 0, 0, 0, 0, 0, 0, 0],
  [0, 28, -1, 0, 0, 0, -1, 0, 0, 0],
  [0, 0, 0, -8/3, 0, 1, 0, 0, 0, 0]
];
const W = identify();
assert.equal(W.flat().filter(Boolean).length, 7);
const errors = W.flat().map((v,i) => Math.abs(v - reference.flat()[i]));
assert.ok(Math.max(...errors) < .008);
let x = [8,7,15], y = [...x];
for (let i=0;i<7500;i++) {
  x = rk4(state => predict(W,state),x);
  y = rk4(rhs,y);
  assert.ok([...x,...y].every(Number.isFinite));
}
console.log('SINDy, 7 terms, maximum coefficient error', Math.max(...errors));
const [a,b,c] = fitCosine();
for (const diff of [a-1,b-2.5382,c+.5]) assert.ok(Math.abs(diff)<1e-12);
let sum=0;
for (let i=0;i<=400;i++) {
  const t=(i-200)*Math.PI/80, v=.15*t;
  sum+=(a*v*v + b*Math.cos(t) + c - (v*v+2.5382*Math.cos(t)-.5))**2;
}
assert.ok(Math.sqrt(sum/401)<1e-12);
console.log('PySR tutorial, refit RMSE on 401 points',Math.sqrt(sum/401));
