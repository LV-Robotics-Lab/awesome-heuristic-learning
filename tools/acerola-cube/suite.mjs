// One simulation at a time. Keep this process live to reuse the compiled scene.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createInterface} from 'node:readline';
import {create} from '../../docs/lab/acerola-cube/world.js';
const read=path=>readFileSync(new URL('../../docs/lab/acerola-cube/'+path,import.meta.url));
const pars=JSON.parse(read('model.json')),inputs=JSON.parse(read('inputs.json'));
const env=await create(pars,gunzipSync(read('../vendor/mj41/mujoco.bin')),gunzipSync(read('hands.bin')));
console.log(JSON.stringify({node:process.version,v8:process.versions.v8}));
for await(const msg of createInterface({input:process.stdin})){
  const [seed,mode]=JSON.parse(msg);
  let last;
  for(const entry of env.run(inputs[seed],mode))last=entry;
  const {pose,result}=last.frame;
  if(!last.last||!result||!Number.isFinite(result.error))throw Error('Unscored run');
  console.log(JSON.stringify({seed,steps:last.cycle,seconds:pose.time,ok:result.ok,fell:result.fell,worst_layer:result.error}));
}
