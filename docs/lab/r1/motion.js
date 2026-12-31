// Reference frames from simulation/motion.py. The NPZ is fetched unchanged
// from the authors. No commands, solved trajectories or videos are loaded.
import model from './model.js';

async function unpack(input,format){
  const s=new Blob([input]).stream().pipeThrough(new DecompressionStream(format));
  return new Response(s).arrayBuffer();
}

async function bytes(url){
  const r=await fetch(url,{signal:AbortSignal.timeout(20000),referrerPolicy:'no-referrer'});
  if(!r.ok)throw new Error('HTTP '+r.status+' · '+url);
  return r.arrayBuffer();
}

export async function localAsset(name){
  return unpack(await bytes(new URL(name,import.meta.url)),'gzip');
}

export function sourceURL(number){
  return 'https://raw.githubusercontent.com/JiahuiLei/Heuristic-Mimic/'+model.pin+
    '/simulation/motions/dance_'+number+'.npz';
}

export async function readMotion(number,given){
  if(!Object.hasOwn(model.clips,number))throw new Error('Unknown R1 motion');
  const upstream=sourceURL(number);
  // Both hosts serve the same pinned file. On a transport failure the
  // fallback still has to pass the same byte-for-byte integrity check.
  const data=given??await bytes(upstream).catch(()=>bytes(
    'https://cdn.jsdelivr.net/gh/JiahuiLei/Heuristic-Mimic@'+model.pin+'/simulation/motions/dance_'+number+'.npz'));
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
  if(Array.from(digest,v=>v.toString(16).padStart(2,'0')).join('')!==model.clips[number])
    throw new Error('R1 motion integrity check failed');
  const view=new DataView(data), arrays={}, string=new TextDecoder();
  const u16=k=>view.getUint16(k,true),u32=k=>view.getUint32(k,true);
  // NPZ files from this release have four entries, no archive comment.
  const end=data.byteLength-22;
  if(u32(end)!==0x06054b50||u16(end+10)!==4)throw new Error('Invalid motion archive');
  let c=u32(end+16);
  for(let i=0;i<4;i++){
    const l=u32(c+42),n=u16(c+28),key=string.decode(data.slice(c+46,c+46+n));
    if(u32(c)!==0x02014b50||u16(c+10)!==8||u32(l)!==0x04034b50)throw new Error('Invalid NPZ member');
    const start=l+30+u16(l+26)+u16(l+28);
    const raw=await unpack(data.slice(start,start+u32(c+20)),'deflate-raw');
    const offset=10+new DataView(raw).getUint16(8,true);
    if(!string.decode(raw.slice(10,offset)).includes("'<f8'"))throw new Error('Invalid motion precision');
    arrays[key.split('.')[0]]=new Float64Array(raw,offset);
    c+=46+n+u16(c+30)+u16(c+32);
  }
  return new Motion(arrays);
}

const clip=x=>Math.max(-1,Math.min(1,x));
function normalize(q){
  const len=Math.sqrt(q[0]**2+q[1]**2+q[2]**2+q[3]**2);
  return q.map(x=>x/len);
}

function slerp(a,b,u){
  const d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3], theta=Math.acos(clip(Math.abs(d)));
  const sin=Math.sin(theta),wa=sin<1e-6?1-u:Math.sin((1-u)*theta)/sin;
  const wb=(d<0?-1:1)*(sin<1e-6?u:Math.sin(u*theta)/sin);
  return normalize(a.map((x,j)=>wa*x+wb*b[j]));
}

export function upright([w,x,y,z]){
  const a=Math.atan2(2*(w*z+x*y),1-2*(y*y+z*z))/2;
  return [Math.cos(a),0,0,Math.sin(a)];
}

function blend(a,b,w){
  const q=slerp(a.slice(3,7),b.slice(3,7),w);
  return a.map((x,j)=>j>=3&&j<7?q[j-3]:x*(1-w)+b[j]*w);
}

class Motion{
  constructor({fps,root_pos,root_quat,joints}){
    this.fps=fps[0];
    const n=2*this.fps,rows=joints.length/24;
    if(this.fps!==30||root_pos.length!==3*rows||root_quat.length!==4*rows)throw new Error('Invalid dance frame size');
    const frames=Array.from({length:rows},(_,i)=>[
      ...root_pos.slice(3*i,3*i+3),...root_quat.slice(4*i,4*i+4),...joints.slice(24*i,24*i+24)]);
    const stand=[frames[0][0],frames[0][1],model.height,...upright(frames[0].slice(3,7)),...model.pose];
    this.frames=Array.from({length:n},(_,i)=>{
      const u=i/n;
      return blend(stand,frames[0],3*u**2-2*u**3);
    }).concat(frames);
    for(const frame of this.frames)frame.splice(3,4,...normalize(frame.slice(3,7)));
    this.duration=(this.frames.length-1)/this.fps;
    this.last=Math.ceil(this.duration*50-1e-9);
  }
  pose(t){
    const p=Math.min(this.duration,Math.max(0,t))*this.fps;
    const i=Math.min(Math.floor(p),this.frames.length-2);
    return blend(this.frames[i],this.frames[i+1],p-i);
  }
}
