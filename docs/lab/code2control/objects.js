// Simulation adaptation of tasks/bulb/task.py and tasks/cube/stickers.py
// from Code2Control by Ropeway. See LICENSE and THIRD_PARTY.md.
import {nativeFMA,world} from '../vendor/mj315/index.js?v=contacts';
import {hashes} from './build.js';
import {verified} from '../upstream.js';

export async function solver(signal,accelerate=true){
  const key=accelerate&&nativeFMA()?'fused':'scalar';
  const r=await fetch(new URL(key+'.bin?v='+hashes[key].slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('MuJoCo HTTP '+r.status);
  const bytes=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mod=await WebAssembly.compile(await verified(bytes,hashes[key]));
  const imports={};
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    const api=imports[module]??={};
    api[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unexpected MuJoCo import '+name)};
  }
  const e=new WebAssembly.Instance(mod,imports).exports;
  if(key==='fused'&&e.probe(1+2**-27,1-2**-27,-1)!==-(2**-54))return solver(signal,false);
  e._initialize();return e;
}

export function engine(e,bytes){
  const run=world(e,bytes);
  const field=(key,n,Kind=Float64Array)=>new Kind(e.memory.buffer,e[key](),n);
  Object.assign(run,{eq:field('eq_active',run.model.nq===31?2:0,Uint8Array),
    gravity:field('gravity',3),warm:field('qacc_warmstart',run.model.nv),
    force:field('qfrc_applied',run.model.nv)});
  return run;
}
export const OUT=-8*Math.PI;
export function release(run){
  const {qpos:x,qvel:v}=run.data;
  const angle=x[22];
  if(run.eq[1]&&angle<=OUT){
    run.eq[1]=0;
    x[22]=OUT-Math.PI;
    x[23]=x[22]*.0036/2/Math.PI;
    v[22]=v[23]=0;
  }
  return angle;
}
const H=Math.PI/2,FIT=Math.PI/180,NEAR=6*FIT,FAR=15*FIT;
function nearest(n){
  const a=Math.floor(n);
  return n-a===.5?a+(a&1):Math.round(n);
}
export function magnets(run){
  const angle=run.data.qpos[29];
  const e=angle-nearest(angle/H)*H;
  run.force[28]=-.35*e*Math.min(1,Math.max(0,(FAR-Math.abs(e))/(FAR-NEAR)));
}
export function cube(book,s){
  const {NAME,TURN,FRAME,QUAT}=book;
  // The Torch helper stores quaternion constants as float32 before .to(q.dtype).
  const rot=QUAT.map(a=>a.map(Math.fround));
  let stickers=Array.from(s),turns=0,flips=0;
  function after(run){
    const q=run.data.qpos,v=run.data.qvel,k=nearest(q[29]/H);
    const e=q[29]-k*H;
    if(Math.abs(e)>=FIT)return;
    if(k){
      stickers=TURN[(k%4+4)%4].map(i=>stickers[i]);
      turns+=Math.abs(k);
      q[29]=e;
    }
    if(Math.abs(v[28])>=.5)return;
    const w=q[25],x=q[26],y=q[27],z=q[28];
    const a=1-2*(x*x+y*y),b=2*(x*z-w*y),c=2*(y*z+w*x);
    if(a>.67)return;
    const up=[a,-a,b,-b,c,-c];
    const best=Math.max(...up),f=up.indexOf(best);
    if(f<=0||best<=.75)return;
    flips++;
    stickers=NAME[f].map(i=>stickers[i]);
    // Rename the top face without moving a point or injecting a new pose.
    const [W,X,Y,Z]=rot[f];
    q[25]=w*W-(x*X+y*Y+z*Z);
    q[26]=w*X+W*x+(y*Z-z*Y);
    q[27]=w*Y+W*y+(z*X-x*Z);
    q[28]=w*Z+W*z+(x*Y-y*X);
    q[29]=0;
    const R=FRAME[f];
    for(const u of [v,run.warm]){
      const A=u[25],B=u[26],C=u[27];
      for(let j=0;j<3;j++)u[j+25]=R[0][j]*A+R[1][j]*B+R[2][j]*C;
      u[28]=0;
    }
  }
  return {after,get stickers(){return stickers},report:()=>({s:stickers,turns,flips})};
}
