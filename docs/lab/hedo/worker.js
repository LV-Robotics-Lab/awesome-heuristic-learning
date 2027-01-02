import {file} from './source.js';
import {drape} from './contact.js';

let start,advance,sphere,queue=[];
async function boot(isSphere){
  sphere=isSphere;
  const request=async names=>Object.fromEntries(await Promise.all(names.map(file)));
  let files,mesh;
  if(sphere){
    files=await request(['index.html']);
    let solver=drape(files['index.html'].text);
    mesh=solver.mesh;
    start=()=>{
      const current=solver||drape(files['index.html'].text);
      solver=null;
      advance=current.advance;
    };
  }else{
    const url=path=>new URL(path,import.meta.url).href;
    const [py,sources,observer]=await Promise.all([
      import('../pybot/python/pyodide.mjs').then(({loadPyodide})=>loadPyodide({
        indexURL:url('../pybot/python/'),packageBaseUrl:url('../hlimage/wheels/'),stdout:()=>{},stderr:()=>{}
      })).then(async py=>{
        await py.loadPackage('numpy',{checkIntegrity:true,messageCallback:()=>{},errorCallback:m=>{throw Error(m)}});
        return py;
      }),
      request(['example.py','rule.py']),fetch(url('./observe.py')).then(r=>r.text())
    ]);
    files=sources;
    const Cloth=py.runPython(observer+'\nCloth');
    let solver;
    start=()=>{
      solver?.destroy();
      solver=Cloth(files['example.py'].text,files['rule.py'].text);
      advance=()=>{
        const events=solver.advance();
        try{return events.toJs({dict_converter:Object.fromEntries,create_pyproxies:false})}
        finally{events.destroy()}
      };
    };
  }
  postMessage({type:'ready',info:{files,mesh}});
}
self.onmessage=async({data:{seq,type,payload,count,untilCycle}})=>{
  try{
    if(type==='boot')return await boot(payload.sphere);
    if(type==='start'){queue=[];start()}
    if(type!=='start'&&type!=='next')return;
    if(!queue.length)queue=advance();
    const batch=queue.splice(0,untilCycle?queue.length:count);
    postMessage({type:'batch',seq,batch},batch.flatMap(e=>e.xyz?[e.xyz.buffer]:[]));
  }catch(e){postMessage({type:'error',seq,why:e.message||String(e)})}
};
