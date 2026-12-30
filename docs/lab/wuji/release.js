// Reset parameters and independent NumPy variates are the only per-seed input.
import {verified} from '../upstream.js';
import {payload} from '../vendor/mj315/payload.js';
import info from './model.js';

async function inflate(name,hash,signal) {
  const url=new URL(name+'.bin?v='+hash.slice(0,12),import.meta.url);
  const r=await fetch(url,{signal});
  if(!r.ok)throw Error('Wuji '+name+' HTTP '+r.status);
  const stream=r.body.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function scene(kind,signal){
  const [base,patch]=await Promise.all([
    payload(new URL('hand.bin',import.meta.url),info.balls,signal),
    kind==='dice'?inflate('die',info.dice.model,signal):null
  ]);
  if(!patch)return base;
  // Copy the 22 common meshes without changing a byte of either scene.
  const {size,model,copies}=info.dice;
  const dst=new Uint8Array(size);
  let pos=0,k=0;
  for(const [to,from,n] of copies){
    dst.set(patch.subarray(k,k+to-pos),pos);
    k+=to-pos;
    dst.set(base.subarray(from,from+n),to);
    pos=to+n;
  }
  if(patch.length-k!==size-pos)throw Error('Incomplete Wuji model');
  dst.set(patch.subarray(k),pos);
  return verified(dst,model);
}

export async function draws(kind,signal){
  const {digest,shape:[count,width]}=info.draws[kind];
  const bytes=await verified(await inflate(kind+'-draws',digest,signal),digest);
  if(bytes.length!==8*count*width)throw Error('Incomplete Wuji releases');
  const values=new Float64Array(bytes.buffer);
  const ids=new Map();
  for(let i=0;i<values.length;i+=width)ids.set(values[i],i);
  return {seeds:[...ids.keys()],at(seed){
    const i=ids.get(Number(seed));
    if(i===undefined)throw Error('Unknown Wuji '+kind+' seed '+seed);
    return values.subarray(i,i+width);
  }};
}

export function release(mj,api,kind,row){
  mj.mj_resetData();
  const q=mj.data.qpos;
  if(kind==='dice'){
    const [,dx,dy,dz,cos,sin]=row;
    q.set([-.1+dx*.003,dy*.003,.06+dz*.003,cos,0,0,sin],20);
    return;
  }
  const [,dx,dy,dz,spacing,sin,cos]=row;
  const [cx,cy,cz]=info.middle,[c,s]=info.tilt;
  const mx=cx+dx*.001,my=cy+dy*.001,z=cz+dz*.001;
  const vx=.0005*(-spacing*sin),vy=.0005*(spacing*cos);
  for(let i=0;i<2;i++){
    const x=i?mx-vx:mx+vx,y=i?my-vy:my+vy;
    q.set([c*x+s*z,y,-s*x+c*z],20+7*i);
  }
  mj.mj_forward();
  for(let i=0;i<api.ncon();i++){
    if(Math.max(api.contact_geom(i,0),api.contact_geom(i,1))>=mj.model.ngeom-2)throw Error('Initial ball overlap');
  }
}

// NumPy rounds ties to even after scaling. Only two joints and the last
// four 2 ms samples are retained. The policy cannot access ball positions.
function milliradians(x){
  const z=x*1000,n=Math.floor(z);
  return (z-n===.5?(n%2===0?n:n+1):Math.round(z))/1000;
}
export function encoder(row){
  const history=new Float64Array(8);
  let reads=0;
  return {
    save(t,q){const k=2*(t%4);history[k]=q[16];history[k+1]=q[19]},
    sample(t){
      const i=9+3*reads++,delay=row[i];
      if(!(delay>=1&&delay<=3&&t>=delay))throw Error('Invalid encoder read');
      const k=2*((t-delay)%4);
      const mcp=milliradians(history[k]+(row[7]+row[i+1]));
      const dip=milliradians(history[k+1]+(row[8]+row[i+2]));
      return {tick:t,delay,mcp,dip,reads};
    }
  };
}
