// Offline sensor check at native development poses. A live trial never reads these files.
import init from '../../docs/lab/vendor/mj42/init.js';
import {sensor} from '../../docs/lab/hl3550/sensor.js';
import {readFileSync as read, readdirSync as files,writeFileSync as write} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
const assets=p=>gunzipSync(read(new URL('../../docs/lab/'+p,import.meta.url)));
const mj=await init({wasmBinary:assets('vendor/mj42/mujoco.bin')});
const cam=await sensor(assets('hl3550/sensor.bin'));
for(let task=0;task<5;task++){
  const dir=join(process.argv[2],String(task));
  const m=mj.MjModel.from_xml_string(read(join(dir,'scene.xml'),'utf8'));
  try{
    if(!task&&process.env.VERBOSE)
      console.error(m.ngeom,m.light_cutoff,m.light_exponent,m.light_attenuation,m.light_dir,m.cam_fovy,m.mat_texrepeat);
    cam.bind(m);
    for(const f of files(dir).filter(name=>name.endsWith('.json'))){
      const pose=JSON.parse(read(join(dir,f)));
      write(join(dir,f.replace('.json','.wasm')),cam.render(pose));
    }
  }finally{m.delete()}
}
