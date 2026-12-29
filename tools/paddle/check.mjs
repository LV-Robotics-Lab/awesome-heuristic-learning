import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {create,trace} from '../../docs/lab/paddle/policy.js';
const obs=JSON.parse(readFileSync(new URL('../../docs/lab/paddle/observations.json',import.meta.url)));
const total={breakout:0,pong:0};
for(const {game,frames=obs.frames,expected} of JSON.parse(readFileSync(0,'utf-8'))){
  const state=create(game);
  assert.equal(frames.length,expected.length);
  for(const [t,f] of frames.entries()){
    for(const line of trace(state,f,t,obs.walls[f[4]]))assert(line.line>=0&&line.line<8);
    const actual=[state.command,state.dial,state.target,state.sprite,state.contact];
    for(const [j,v] of expected[t].entries()){
      const y=actual[j];
      assert(v===y||(typeof v==='number'&&typeof y==='number'&&Math.abs(v-y)<1e-8),game+' frame '+t+' field '+j+' got '+y+' expected '+v);
    }
    total[game]++;
  }
}
console.log('Commands, dial, target, sprite and contact matched on',total);
