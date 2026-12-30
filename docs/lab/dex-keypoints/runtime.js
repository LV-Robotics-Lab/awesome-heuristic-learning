// Load only the pinned, locally served files. Prediction, input synthesis and
// error aggregation run inside the same Python interpreter as the control loop.
import {runtime} from '../jepa2265/source.js';
import {fixed,exact} from '../jepa2265/simulation.js';
import meta from './manifest.js';

export const repository='https://github.com/zirui/evocode/blob/'+meta.revision+'/dex5s/';
const text=(file,signal)=>fixed(new URL('./'+file+(file==='bridge.py'?'':'.txt')+'?v='+meta.files[file].slice(0,12),
  import.meta.url),meta.files[file],signal);

export async function skin(mj,m,signal){
  const r=await fetch(new URL('../pen/dex5s.bin',import.meta.url),{signal});
  if(!r.ok)throw Error('Dex5-S mesh HTTP '+r.status);
  const packed=await exact(r.body.pipeThrough(new DecompressionStream('gzip')),4793073,meta.model);
  const shapes=[],meshes={};
  // Mesh and body order differ between the original pen and hand.xml.
  // Read only link-local triangle data. Apply the live retargeting poses.
  for(const [body,pad,at,nv,idx,nf,p,R] of meta.links){
    const i=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY.value,body);
    if(i<1)throw Error('Missing Dex5-S link '+body);
    const v=new Float32Array(packed.slice(at,at+12*nv).buffer);
    const f=new Uint32Array(packed.slice(idx,idx+12*nf).buffer);
    for(let j=0;j<v.length;j+=3){
      const x=v[j],y=v[j+1],z=v[j+2];
      for(let k=0;k<3;k++)v[j+k]=p[k]+R[3*k]*x+R[3*k+1]*y+R[3*k+2]*z;
    }
    const mesh=shapes.length;
    meshes[mesh]={v,f};
    shapes.push({i,mesh,type:7,size:[],body:pad?body+'_rubber':body,color:pad?[.1,.1,.1]:[.75,.8,.85]});
  }
  if(shapes.length!==47||new Set(shapes.map(s=>s.i)).size!==23)throw Error('Incomplete Dex5-S geometry');
  return {shapes,meshes};
}

export async function prepare(mj,{candidate,split,gesture,subject},signal){
  const files=[candidate+'.py','lab.py','bridge.py','hand.xml','data.py'];
  const [py,raw,lab,bridge,xml,data]=await Promise.all([runtime(),...files.map(n=>text(n,signal))]);
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  const m=mj.MjModel.from_xml_string(xml),d=new mj.MjData(m);
  if(m.nq!==22||m.nbody!==24||m.nsite!==26||m.nu!==0)throw Error('Unexpected hand.xml');
  const api={
    limits:m.jnt_range.slice(),
    forward(...q){
      d.qpos.set(q);
      mj.mj_forward(m,d);
      return d.site_xpos.slice();
    }
  };
  for(const [file,code] of [['data.py',data],['lab.py',lab],['hand.xml',xml],[files[0],raw]])py.FS.writeFile('/'+file,code);
  py.runPython(bridge);
  const [setup,reset,send]=['configure','reset','resume'].map(k=>py.globals.get(k));
  const versions=setup(api,JSON.stringify([split,gesture,subject,'/'+files[0]]));
  const [python,numpy]=versions.toJs();
  versions.destroy();setup.destroy();
  return {m,d,python,numpy,raw,lab,reset,api,resume:()=>JSON.parse(send()),source:repository+files[0],
    destroy(){send.destroy();reset.destroy();d.delete();m.delete()}};
}
