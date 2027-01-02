import {verified,original} from '../../upstream.js';
import {runtime} from '../../jepa2265/source.js';
import {inputs} from './inputs.js';
import {repo,sha} from './config.js';

export async function asset(name,signal){
  const hash=inputs.hashes[name],response=await fetch(new URL('./'+name+'.bin?v='+hash.slice(0,12),import.meta.url),{signal});
  if(!response.ok)throw Error('Dex5s model HTTP '+response.status);
  const inflated=new Response(response.body.pipeThrough(new DecompressionStream('gzip')));
  return new Uint8Array(await verified(await inflated.arrayBuffer(),hash));
}

async function release(path,signal){
  const digest=inputs.hashes[path],file='pen-eason-'+path;
  try{return await original({repo,sha,path,file,digest,signal,timeout:4000})}
  catch{
    signal.throwIfAborted();
    const response=await fetch('https://api.github.com/repos/'+repo+'/contents/'+path+'?ref='+sha,
      {signal:AbortSignal.any([signal,AbortSignal.timeout(6000)]),credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error('Unable to read '+path+' at '+sha);
    const payload=await response.json();
    return verified(Uint8Array.from(atob(payload.content),c=>c.charCodeAt(0)).buffer,digest);
  }
}

// Only local code runs in Pyodide. The upstream Python is displayed as text.
export async function controller(signal,init=runtime){
  const [py,archive,files]=await Promise.all([init(),release('selected.npz',signal),
    Promise.all(['control.py','sim.py','verify.py'].map(path=>release(path,signal)
      .then(data=>'# '+path+'\n'+new TextDecoder().decode(data)).catch(()=>null)))]);
  signal.throwIfAborted();
  // The hash-pinned zip holds one uncompressed NumPy array of little-endian doubles.
  const read=()=>new Float64Array(archive.slice(183,183+67*8));
  const p=read();
  if(archive.byteLength!==792||p[0]!==27||!p.every(Number.isFinite))throw Error('Unexpected oscillator file');
  const coeff=Array.from(p);
  const raw=files[0]?files.filter(Boolean).join('\n')+'\n# selected.npz, p[0]\np = '+JSON.stringify(coeff):null;
  const [sin,cos]=JSON.parse(py.runPython(`import numpy as np, json
def seed_planner(seed):
    global rng
    rng=np.random.default_rng(seed)

def innovations():
    return json.dumps([[float(rng.choice([.04,.08,.14,.23])), rng.normal(size=66).tolist()]
                       for _ in range(16)])

phase=np.arange(27)*(2*np.pi/27)
json.dumps([np.sin(phase).tolist(),np.cos(phase).tolist()])`));
  const seed=py.globals.get('seed_planner'),draw=py.globals.get('innovations');
  const scale=[.55,.6,.68,.52,.5,...Array(3).fill([.6,.29,.6,.46]).flat(),.2,.62,.29,.6,.47];
  function pool(last){
    const candidates=[p,last];
    for(const [magnitude,noise] of JSON.parse(draw())){
      const c=p.slice();
      for(let i=0;i<66;i++)c[i+1]+=scale[i%22]*magnitude*noise[i];
      candidates.push(c);
    }
    return candidates;
  }
  return {p,read,raw,sin,cos,pool,seed,destroy(){seed.destroy();draw.destroy()}};
}

export function display(model,bytes){
  const scene={...model,geom_dataid:model.geom_dataid.slice(),mesh_vert:new Float32Array(bytes.buffer),
    mesh_face:new Uint32Array(bytes.buffer),nmesh:model.ngeom};
  for(const key of ['mesh_vertadr','mesh_vertnum','mesh_faceadr','mesh_facenum'])scene[key]=new Int32Array(model.ngeom);
  const a=scene.mesh_face;
  for(let i=0;i<a.length;){
    const geom=a[i++],nv=a[i++],nf=a[i++];
    scene.geom_dataid[geom]=geom;
    scene.mesh_vertadr[geom]=i/3;scene.mesh_vertnum[geom]=nv;i+=nv*3;
    scene.mesh_faceadr[geom]=i/3;scene.mesh_facenum[geom]=nf;i+=nf*3;
  }
  return scene;
}
