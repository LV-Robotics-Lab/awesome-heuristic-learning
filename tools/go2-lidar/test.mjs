import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {engine} from '../../docs/lab/go2-lidar/engine.js';
import {lines} from '../../docs/lab/go2-lidar/guide.js';
globalThis.fetch=async url=>new Response(await readFile(url));
const sim=await engine(),out=[];
for(let i=0;i<Number(process.argv[2]||220);i++){
  const c=sim.info.cases[i];
  sim.reset(i);
  let frame;
  for(let j=0;j<sim.total;j++){
    frame=sim.step(j%10===0||j===sim.total-1);
    if(!frame)continue;
    const p=frame.ops.map(op=>op.pos);
    assert(p.every(k=>lines[k]));
    assert.equal(p[0],76);
    assert.equal(p.at(-1),88);
    assert.equal(p.includes(78),j%50===0&&j*.002<c.blind);
    assert.equal(frame.rays,p.includes(78)?1713:0);
    if(p.includes(78)){
      assert.equal(frame.scan.tick,j);
      assert.equal(frame.scan.options.length,p.filter(k=>k===211).length);
    }
  }
  out.push([c.kind,c.seed,frame.result,frame.pass,frame.totalRays]);
  if(i%20===0)console.error(i,c.kind,c.seed,frame.pass,frame.result[0]);
}
console.log(JSON.stringify(out));
