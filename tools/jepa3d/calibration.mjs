// A same-pose sensor check. Only the offline test reads reference transforms.
import {readFileSync as read,writeFileSync as write,readdirSync as ls} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import init from '../../docs/lab/vendor/mj42/init.js';
import {sensor} from '../../docs/lab/jepa3d/sensor.js';
import {world} from '../../docs/lab/jepa3d/world.js';
const dir=process.argv[2],asset=f=>new URL('../../docs/lab/'+f,import.meta.url);
const mj=await init({wasmBinary:gunzipSync(read(asset('vendor/mj42/mujoco.bin')))});
const lens=await sensor(gunzipSync(read(asset('jepa3d/sensor.bin'))));
const files=Object.fromEntries([...'JEPA'].map(c=>['color_'+c+'.png',read(asset('jepa3d/color_'+c+'.png'))]));
const scene=world(mj,lens,files);
try{
  scene.reset(read(join(dir,'scene.xml'),'utf8'));
  for(const path of ls(dir).filter(s=>s.endsWith('.json'))){
    lens.render(JSON.parse(read(join(dir,path))));
    write(join(dir,path.slice(0,-5)+'.wasm'),lens.colors);
  }
}finally{scene.dispose()}
