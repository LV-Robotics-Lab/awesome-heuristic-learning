// Paired layouts in the original ARMS study. The observer can switch
// algorithms on the same camera input. No outcomes appear in this module.
import {original,verified} from '../upstream.js';

export const pin='0df5431e7e44b763e40d9a66d12c296a73e6da48';
const repo='ZhiyaoWen999/intact-zero-5kb';
export const project='https://github.com/'+repo+'/blob/'+pin+'/';
export const variants={
  fixed:{side:false,retract:false,bytes:4805,sha:'f68e70bdbe925ac910b553233395301624e74c19b220b12594c38dbad9a09ed5'},
  side:{side:true,retract:false,bytes:4821,sha:'bb0cfb3d31ff6b94fb4e255982d5f6ce4609bebfd765118124ef851ce2240795'},
  reset_only:{side:false,retract:true,bytes:4794,sha:'7cfcb4588f2d91f0968176697b2cc0bc767073738313cafe66811b14e8687779'},
  reset:{side:true,retract:true,bytes:4810,sha:'985bfd6522ffa971a2fdbc453455737feca7216cbcaa24cf643f0837dc4400f4'}
};
export function variantFor(side,retract){
  return side?(retract?'reset':'side'):(retract?'reset_only':'fixed');
}
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const orders=s=>s.length?[...s].flatMap(c=>orders(s.replace(c,'')).map(t=>c+t)):[''];
export const permutations=orders('EJPA');
export const blocks=Array.from({length:16},(_,i)=>String(i+1).padStart(2,'0'));
export const layouts=blocks.flatMap(n=>permutations.map(s=>n+'-'+s));
export const example='01-PAJE';

function get(path,digest,signal){
  return original({repo,sha:pin,path,file:'intact-'+path.split('/').at(-1),digest,signal,timeout:30000});
}

export async function program(key,signal){
  if(!Object.hasOwn(variants,key))throw Error('Unknown arm assignment');
  const config=variants[key];
  const file=key==='reset'?'policy_arms.py':'policy_spatial.py';
  const hash=key==='reset'?config.sha:variants.fixed.sha;
  const raw=await get(file,hash,signal);
  let bytes=new Uint8Array(raw),source=project+file;
  if(key==='side'||key==='reset_only'){
    // Apply just the edits in arm_variants.source. Bind the generated file
    // to the author's digest before letting the interpreter see it.
    let s=decode(raw);
    if(key==='side'){
      const index='   I=slice(0,7) if s<0 else slice(7,14)\n';
      s=s.replace('   s=-1 if j<2 else 1\n'+index,'')
         .replace('   def B(v,h,u,g):','   s=1 if not tr and x.real>0 else -1\n'+index+'   def B(v,h,u,g):');
    }else s=s.replace('go(B(y,.07,0,.012),25,6)','go(home,25,6)');
    bytes=new TextEncoder().encode(s);
    source=project+'arm_variants.py';
  }
  if(bytes.byteLength!==config.bytes)throw Error('Unexpected policy length');
  return {bytes:await verified(bytes,config.sha),source};
}

// Only read an entry from this one digest-checked archive. It holds the
// first camera exposure, not actions, landmarks or a simulation trajectory.
function frameIndex(buffer){
  const v=new DataView(buffer),names=new Map();
  let p=0;
  while(v.getUint32(p,true)===0x04034b50){
    const len=v.getUint16(p+26,true),n=v.getUint32(p+18,true);
    const file=decode(new Uint8Array(buffer,p+30,len));
    if(v.getUint16(p+6,true)!==0||v.getUint16(p+8,true)!==8||
       v.getUint32(p+22,true)!==230528||names.has(file))throw Error('Bad RGB directory');
    p+=30+len+v.getUint16(p+28,true);
    names.set(file,new Uint8Array(buffer,p,n));
    p+=n;
  }
  if(names.size!==704)throw Error('Missing RGB inputs');
  return names;
}

export async function holdout(signal){
  const base='results/arms/holdout/';
  const [records,zip]=await Promise.all([
    get(base+'poses.jsonl','7931253bf4a07c3518faccbde0966f8d5ea194afdb3c2399230973cadd4592dc',signal),
    get(base+'frames.zip','c48b80f9f4202af7c80bdb7dfab55a3b2b5f481595b314e5d3d704a4bd00b78f',signal)
  ]);
  const poses=new Map(),images=frameIndex(zip);
  for(const line of decode(records).trim().split('\n')){
    const row=JSON.parse(line);
    if(row.group!=='orders'||!row.label)continue;
    const key=blocks[row.block]+'-'+row.order;
    if(row.yaw_deg.some(x=>x!==0)||row.initial_contacts!==0||row.qpos.length!==44||
       !row.qpos.every(Number.isFinite)||!row.xy_mm.flat().every(Number.isFinite)||
       poses.has(key)||!images.has(row.label+'.npy'))throw Error('Invalid paired layout');
    poses.set(key,row);
  }
  if(poses.size!==384||layouts.some(s=>!poses.has(s)))throw Error('Missing paired starts');
  return async key=>{
    signal.throwIfAborted();
    const row=poses.get(key);
    if(!row)throw Error('Unknown letter layout');
    const bytes=images.get(row.label+'.npy');
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const npy=new Uint8Array(await new Response(stream).arrayBuffer());
    const image=npy.subarray(128);
    if(image.length!==230400||!decode(npy.subarray(10,128)).includes('(240, 320, 3)'))
      throw Error('Unexpected camera shape');
    await verified(image,row.rgb_sha);
    return {key,image,qpos:row.qpos,delta:row.xy_mm.map(xy=>xy.map(v=>v*.001)),label:row.label};
  };
}
