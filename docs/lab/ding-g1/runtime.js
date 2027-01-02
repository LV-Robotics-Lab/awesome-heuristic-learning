import {runtime} from '../jepa2265/source.js';
import {world,file} from './world.js';
import {spec} from './assets.js';
import {verified} from '../upstream.js';

export async function init(){
  const paths=['bridge.py','observe.py','gravity.py','contract.py','sim_env.py','evaluator.py',spec.policy,spec.synthetic];
  const [py,w,...files]=await Promise.all([runtime(['numpy','scipy']),world(),...paths.map(file)]);
  const src={};
  py.FS.mkdir('/project');py.FS.mkdir('/project/benchmark');
  py.FS.writeFile('/project/benchmark/__init__.py','');
  for(const [j,name] of paths.entries()){
    const dir=['contract.py','sim_env.py','evaluator.py'].includes(name)?'benchmark/':'';
    py.FS.writeFile('/project/'+dir+name,files[j]);
    if(name.endsWith('.py'))src[name]=new TextDecoder().decode(files[j]);
  }
  Object.assign(globalThis,{dingModel:JSON.stringify(w.meta),dingReset:w.reset,dingExec:w.exec});
  py.runPython('import sys\nsys.path.insert(0,"/project")\n'+src['bridge.py']);
  py.runPython(src['observe.py']);
  const start=py.globals.get('start'),advance=py.globals.get('advance'),references=py.globals.get('references');
  const pathsById=[],routes=new Map();
  let ref,cycle,options,c2=false;
  function array(proxy){
    const buf=proxy.getBuffer('f64');
    try{return buf.data.slice()}finally{buf.release();proxy.destroy()}
  }
  async function setup({clip,caseId,bytes}){
    if(bytes){
      const data=await verified(bytes.buffer,spec.c2Hash);
      py.FS.writeFile('/project/'+spec.c2,new Uint8Array(data));c2=true;
    }
    if(clip==='c2'&&!c2)throw Error('C2 reference is missing');
    if(!['demo','c2'].includes(clip)||!['nominal','lat_10ms','mu_0.6',clip==='demo'?'imu_enc_noise':'push_and_noise'].includes(caseId))throw Error('Unknown trial');
    pathsById.length=0;routes.clear();cycle=0;
    const file=clip==='demo'?spec.synthetic:spec.c2;
    options=JSON.parse(start('/project/'+file,caseId));
    return options;
  }
  function next(count,cycles=0){
    const [rows,newPaths]=JSON.parse(advance(count,cycles));
    pathsById.push(...newPaths);
    return rows.map(([pos,owner,invoked,raw])=>{
      if(pos===2)cycle++;
      const e={pos,owner:pathsById[owner],cycle,rawData:raw,cycleEnd:pos===24||pos===1};
      if(invoked.length){
        const key=invoked.join('|');
        if(!routes.has(key))routes.set(key,invoked.map(([i,n])=>({path:pathsById[i],n})));
        e.calls=routes.get(key);
      }
      if(pos===1){
        ref=array(references());
        e.plan=options;e.yieldFrame=true;
      }
      if(pos===1||pos===21){
        const i=pos===1?0:1;
        const q=Float64Array.from(raw[i]);raw[i]=null;
        e.q=q;e.body=w.poses(q);
      }
      if(pos===1||pos===24){
        const frame=pos===1?0:raw[1];
        const q=ref.subarray(frame*36,frame*36+36);
        e.target=w.poses(q);e.targetJoint=q[7+options.watch];
        if(pos===24)e.last=!!(raw[5]||raw[8]);
      }
      if(pos===16)e.rawData=[Float64Array.from(raw[0])];
      return e;
    });
  }
  return {py,w,src,setup,next};
}
