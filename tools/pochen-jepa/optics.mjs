// Isolate rasterization differences. Native transforms and native image bytes
// enter only this diagnostic. The gallery never fetches these witness files.
import {launch,worker} from './browser.mjs';
import {slot} from '../../docs/lab/pochen-jepa/trials.js';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const [root,folder,destination]=process.argv.slice(2);
const base=new URL('lab/',root).href;

async function compare({base,task,keys}){
  const [{bench,program},{camera},{default:init},response]=await Promise.all([
    import(base+'pochen-jepa/environment.js'),import(base+'jepa2265/optics.js'),
    import(base+'vendor/mj42/init.js'),fetch(base+'vendor/mj42/mujoco.bin')]);
  const wasmBinary=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),code=await program(),work=await bench(mj,task,code);
  const {meta,visual,model}=work.sim;
  const arrays={geom_xpos:model.ngeom*3,geom_xmat:model.ngeom*9,cam_xpos:9,cam_xmat:27};
  const data={},eye=camera({meta,visual,data});
  try{
    for(const key of keys){
      const load=async name=>{
        const r=await fetch(base+'__optics/'+key+'/'+name);
        if(!r.ok)throw Error(name+' '+r.status);
        return r;
      };
      const {cameraRng}=work.setup(key);
      const frames=await (await load('cameras.json')).json();
      const bytes=new Uint8Array(await (await load('rgb.bin')).arrayBuffer());
      const views=new Float64Array(await (await load('views.bin')).arrayBuffer());
      let off=0;
      for(let i=0;i<frames.length;i++){
        const [step,id]=frames[i];
        for(const [name,n] of Object.entries(arrays)){
          data[name]=views.subarray(off,off+n);off+=n;
        }
        const image=cameraRng.noise(eye.fixed(id,cameraRng.lighting()));
        const native=bytes.subarray(230400*i,230400*(i+1));
        let sum=0,equal=0,gt8=0,gt55=0,max=0;
        for(let j=0;j<native.length;){
          let distance=0;
          for(let c=0;c<3;c++,j++){
            const d=Math.abs(native[j]-image[j]);
            distance+=d;
            max=Math.max(max,d);
            if(d===0)equal++;
            if(d>8)gt8++;
          }
          if(distance>55)gt55++;
          sum+=distance;
        }
        postMessage({case:key,camera:id,frame:i,step,mae:sum/230400,equal,gt8,gt55,max});
      }
      if(views.length!==off||bytes.length!==230400*frames.length)throw Error('Bad witness length');
    }
  }finally{eye.dispose();work.dispose()}
}
const {browser,page}=await launch(root),results=[];
try{
  const keys=readdirSync(folder).filter(key=>slot(key));
  assert(keys.length);
  // Only test inputs are provided through this temporary local route.
  // All runtime files are served by the actual preview server.
  await page.route(base+'__optics/**',async request=>{
    const [key,file]=request.request().url().slice((base+'__optics/').length).split('/');
    if(!keys.includes(key)||!['rgb.bin','views.bin','cameras.json'].includes(file))return request.abort();
    return request.fulfill({body:readFileSync(path.join(folder,key,file)),contentType:'application/octet-stream'});
  });
  await page.goto(base+'pochen-jepa/files.json');
  await page.exposeFunction('reportRow',r=>results.push(r));
  for(const task of new Set(keys.map(k=>slot(k).task))){
    await worker(page,compare,{base,task,keys:keys.filter(k=>slot(k).task===task)});
  }
  const total=results.length;
  assert(total>0);
  const rows=results.map(r=>({...r,mae:+r.mae.toFixed(6)}));
  writeFileSync(destination,JSON.stringify(rows,null,2)+'\n');
  console.log('frames',total);
  for(const id of [0,1,2]){
    const rows=results.filter(r=>r.camera===id),n=rows.length;
    const avg=k=>rows.reduce((a,b)=>a+b[k],0)/n;
    console.log(id,n,'MAE',avg('mae'),'equal',avg('equal')/230400,
      'channels >8',avg('gt8')/230400,'pixels with RGB L1 >55',avg('gt55')/76800);
  }
}finally{await browser.close()}
