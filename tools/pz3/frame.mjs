// Compare independent native renders with the geometry-only RGB sensor.
import {gunzipSync} from 'node:zlib';
import {readFileSync as read,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import init from '../../docs/lab/vendor/mj42/init.js';
import {sensor} from '../../docs/lab/pz3/sensor.js';
import {fromTemplate} from '../../docs/lab/copula/starts.js';
import manifest from '../../docs/lab/pz3/manifest.js';

const [oracle,variant='6,14,2,10',sub=256]=process.argv.slice(2);
const path=name=>new URL('../../docs/lab/'+name,import.meta.url);
const mj=await init({wasmBinary:gunzipSync(read(path('vendor/mj42/mujoco.bin')))});
for(const task of ['jepa','marker','pods','cube']){
  const name=task+'-JEPA.bin',raw=gunzipSync(read(path('pz3/'+name)));
  if(createHash('sha256').update(raw).digest('hex')!==manifest.files[name])throw Error('Template digest');
  const spec=JSON.parse(raw.toString('utf-8'));
  for(const entry of readdirSync(oracle).sort()){
    if(!entry.startsWith(task+'-')||!entry.endsWith('.rgb'))continue;
    const seed=Number(entry.slice(task.length+1,-4));
    const [,i]=manifest.runs.find(([key])=>key==='aoi-'+task+'-'+seed+'-JEPA-'+(seed>=1100?'wide':'normal'));
    const scene=fromTemplate(spec,task,seed,i,'aoi',null,false);
    const m=mj.MjModel.from_xml_string(scene.xml),d=new mj.MjData(m);
    mj.mj_forward(m,d);
    const x=variant.split(',').map(Number);
    const rgb=sensor(m,x,[2,6,10,14],Number(sub))(d);
    const file=join(oracle,task+'-'+seed);
    const native=read(file+'.rgb');
    writeFileSync(file+'.web',rgb);
    let pixels=0,peak=0,abs=0;
    for(let p=0;p<rgb.length;p+=3){
      let error=0;
      for(let i=p;i<p+3;i++){const v=Math.abs(rgb[i]-native[i]);error=Math.max(error,v);abs+=v}
      if(error)pixels++;
      peak=Math.max(peak,error);
    }
    console.log(task,seed,pixels,abs,peak);
    d.delete();m.delete();
  }
}
