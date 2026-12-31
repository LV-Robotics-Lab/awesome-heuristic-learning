// Immutable inputs from the pinned Python setup. No trajectory or command files.
import manifest from './manifest.js';
import seeds from './seeds.js';
import {verified} from '../upstream.js';
const decode=bytes=>new TextDecoder().decode(bytes);
const cache=new Map();

export async function file(path,digest,signal,zipped=false){
  if(cache.has(digest))return cache.get(digest);
  const url=new URL(path+'?v='+digest.slice(0,12),import.meta.url);
  const r=await fetch(url,{signal});
  if(!r.ok)throw Error('PiPER '+path+' HTTP '+r.status);
  const buf=zipped?new Response(r.body.pipeThrough(new DecompressionStream('gzip'))):r;
  const bytes=await verified(new Uint8Array(await buf.arrayBuffer()),digest);
  signal?.throwIfAborted();
  cache.set(digest,bytes);
  return bytes;
}

export async function source(revision,signal){
  const program=manifest.programs[revision];
  const raw=decode(await file(revision+'.txt',program.digest,signal));
  return {raw,source:'https://github.com/copula-lab/intact-zero-hl/blob/'+manifest.commit+'/'+program.path};
}

export async function piper(signal){
  const bytes=await file('piper.bin',manifest.files.piper,signal);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

const tables=new Map();
async function template(task,signal){
  if(!tables.has(task)){
    const tpl=JSON.parse(decode(await file(task+'.bin',manifest.files[task],signal,true)));
    if(tpl.rows.length!==seeds[task].length)throw Error('Wrong PiPER seed pack');
    tables.set(task,tpl);
  }
  return tables.get(task);
}

export function defaults(task){
  // Development case 1 shows all three cube versions on the same +5 mm start.
  // Perturbation test 2 displaces the active letter during the first pickup.
  return seeds[task][task==='cube'?1000:task==='disturb'?1:0];
}
export function planShift(task,i){
  return i>=500&&(i<1000||task==='cube');
}
export function initial(task,seed,shifted,revision,offset){
  if(!Object.hasOwn(seeds,task))throw Error('Unknown PiPER task');
  const i=seeds[task].indexOf(seed);
  if(i<0)throw Error('Unknown PiPER seed');
  shifted=shifted??planShift(task,i);
  if(!Object.hasOwn(manifest.programs,revision)||task!=='cube'&&revision!=='center')throw Error('Unknown PiPER policy');
  if(offset&&(!Array.isArray(offset)||offset.length!==2||offset.some(x=>!Number.isFinite(x)||Math.abs(x)>10)))
    throw Error('Offset must be in the range ±10 mm');
  return {task,seed,i,shifted,revision,offset};
}

// Each slot selects one fresh letter arrangement and a scheduled push.
// We share the physical workcell and the controller with the regular trial.
const pairHash='35ee0fccc56635f131b5538cd9313fa587a4043e7d004861a3b151c9f7e4a908';
export function pairSeeds(force){
  if(force!==1&&force!==2)throw Error('Unknown push group');
  return Array.from({length:100},(_,i)=>force*10000+i);
}
async function pairScene({task,seed,force,flip,revision,offset,shifted},signal){
  const i=pairSeeds(force).indexOf(seed);
  if(task!=='disturb'||i<0||revision!=='center'||offset||shifted||typeof flip!=='boolean')
    throw Error('Invalid push trial');
  const spec=await template(task,signal);
  if(!tables.has('pairs'))
    tables.set('pairs',JSON.parse(decode(await file('paired.bin',pairHash,signal,true))));
  const [xyz,draws]=tables.get('pairs')[(force-1)*100+i];
  const kick=draws.slice();
  kick[4]*=force;
  kick[5]*=force*(flip?-1:1);
  const rows=[[xyz,xyz.map(()=>[0,0]),kick]];
  const scene=fromTemplate({...spec,rows},task,seed,0,revision,null,false);
  return {...scene,force,flip,split:'paired'};
}

export async function workcell(options,signal){
  if(options.force)return pairScene(options,signal);
  const {task='cube',revision='center',offset}=options;
  const seed=Number(options.seed??defaults(task));
  const {i,shifted}=initial(task,seed,options.shifted,revision,offset);
  const spec=await template(task,signal);
  return fromTemplate(spec,task,seed,i,revision,offset,shifted);
}

export function fromTemplate(spec,task,seed,i,revision,offset,shifted){
  const [poses,shifts,kick]=spec.rows[i];
  const goals=spec.goals.map(g=>g.slice());
  if(task==='pods'){
    const [x,y,yaw]=poses[1];
    goals[0]=[x,y,.035,yaw];
  }
  // Move only free items before XML compilation. The stand, cup, case, goals
  // and arm mounts keep the original positions. Manual offsets are unscored starts.
  const starts=poses.map(([x,y,yaw],j)=>{
    if(j>=goals.length)return [x,y,yaw];
    const [dx,dy]=offset||(shifted?shifts[j]:[0,0]);
    return [x+dx/1000,y+dy/1000,yaw];
  });
  const xml=spec.xml.replace(/@(\d+)([xya])/g,(_,k,axis)=>starts[k]['xya'.indexOf(axis)]);
  return {task,name:spec.task,seed,revision,shifted,xml,bases:spec.bases,goals,kick,starts,
    shifts:offset?shifts.map(()=>offset):shifted?shifts:shifts.map(()=>[0,0]),
    split:offset||shifted!==planShift(task,i)?'custom':i>=1000?(task==='cube'?'development':'historical'):
      shifted?'shifted':'standard'};
}
