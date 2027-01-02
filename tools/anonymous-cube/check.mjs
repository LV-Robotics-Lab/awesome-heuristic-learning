import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {afterTurn} from '../../docs/lab/anonymous-cube/scene.js';
import {boot,commit} from '../../docs/lab/anonymous-cube/engine.js';
import {loadPyodide} from '../../docs/lab/pybot/python/pyodide.mjs';
const reference=JSON.parse(await readFile(process.argv[2]));
const path=fileURLToPath(new URL('../../docs/lab/pybot/python/',import.meta.url));
const py=await loadPyodide({indexURL:path});
const program=await boot(py,async url=>Uint8Array.from(await readFile(url)).buffer);
const cases=[];
for(const row of reference){
  const {wiring,sha256}=row;
  program.start(wiring);
  let prior,digest=createHash('sha256'),n=0,probes=0,turns=0;
  while(true){
    const event=program.step();
    n++;
    assert(n<1000);
    const {state,lights,chosen,motion,pos}=event;
    if(pos===63)digest.update(state+lights);
    if(motion){
      assert.equal(afterTurn(prior,motion),state);
      digest.update(chosen+':'+motion+':'+state+lights);
      assert(event.calls.some(c=>c.path.endsWith('Device.press › Device.read')));
      if(pos===14)probes++;else turns++;
    }
    prior=state;
    if(event.last){
      assert.equal(lights,event.goal);
      assert.equal(event.entries,238);
      assert(event.calls.some(c=>c.path.endsWith('Device.truth')));
      assert.equal(row.probes,probes);
      assert.equal(row.turns,turns);
      assert.equal(digest.digest('hex'),sha256);
      cases.push({wiring,probes,turns,events:n,sha256,solved:true,mappings:648});
      console.error(wiring,n,probes,turns);
      break;
    }
  }
}
console.log(JSON.stringify({commit,pyodide:py.version,matched:cases.length,cases},null,2));
