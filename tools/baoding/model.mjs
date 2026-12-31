import init from '../../docs/lab/vendor/mj42/init.js';
import {gunzipSync} from 'node:zlib';
import {readFileSync as read} from 'node:fs';
import {join} from 'node:path';
import {compile} from '../../docs/lab/baoding/physics.js';
import {spec} from '../../docs/lab/baoding/model.js';
import {verified} from '../../docs/lab/upstream.js';

export async function load(dir){
  const xml='scene/dex5s_baoding.xml',body=read(join(dir,xml));
  await verified(body,spec.source[xml]);
  const source=file=>gunzipSync(read(new URL('../../docs/lab/'+file,import.meta.url)));
  const mj=await init({wasmBinary:source('vendor/mj42/mujoco.bin'),print:console.error});
  const m=await compile(mj,body.toString(),source('baoding/hand.bin'));
  return {m,mj,d:new mj.MjData(m)};
}
