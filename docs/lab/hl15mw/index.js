import {invoke} from '../calls.js';
import {settings} from './tasks.js';
import {notes} from './guide.js';
import {engine} from './model.js';
import {Sawyer} from './world.js';
import {python} from './actor.js';
import {Camera,rasterizer} from './sensor.js';
import {visual,poses} from './meshes.js';

export async function programs(signal){
  const [mj,init,raster]=await Promise.all([engine(signal),python(signal),rasterizer(signal)]);
  return {mj,init,raster};
}

const fmt=x=>Number(x).toFixed(3);
const xyz=a=>a?'['+a.map(fmt).join(', ')+']':'∅';
const elapsed=k=>k+' / 500';
const gap=g=>g?g.gap.toFixed(2)+' px':'∅';

export async function load({zh=false,options=settings(new URLSearchParams()),signal,modules}){
  const {task,seed,index,kind,lens='classic',stop='read'}=options;
  const pair=kind!=='quality';
  const t=(a,b)=>zh?b:a;
  const {mj,init,raster}=modules||await programs(signal);
  signal?.throwIfAborted();
  const world=new Sawyer(mj,task);
  world.reset(seed);
  const camera=new Camera(world,raster,lens);
  const {lines,guide,mark}=notes(options,t);
  const yes=t('Pass','达标'),no=t('Miss','未达标'),waiting='…';
  const token=ok=>ok?'✓':'×';
  const initial=()=>({stage:'idle',count:0,feedback:null,packet:null,photos:[],lastSent:0,reports:0,
    rated:0,openStreak:0,hitSteps:0,firstLoss:null,seen:null,before:null,end:null,delta:null,verdict:null});
  let s=initial();
  const actor=init(task,kind,i=>snapshot(i,'policy'));
  function snapshot(i,role){
    const rgb=invoke('camera('+i+')',()=>camera.capture(i));
    if(role==='policy')s.count++;
    else s.reports++;
    const frame={camera:i,k:world.k,role,rgb};
    s.photos.push(frame);
    return rgb;
  }
  function photo(phase){
    const rgb=snapshot(4,phase);
    return invoke('terminal_eval.visually',()=>actor.visual(rgb));
  }
  function observe(){
    const got=s.packet=actor.next();
    if(got.locate||got.cap||got.tip||got.stereo_goal)s.feedback={...s.feedback,...got};
    // Attach the returned estimate only after the generator has yielded.
    // This is inspector metadata, never passed to the Python camera.
    if(task==='Basketball'&&got.locate){
      const photo=s.photos.at(-1);
      if(photo?.role==='policy'&&photo.camera===0&&photo.k===world.k)photo.centre=got.locate[0];
    }
    return got;
  }
  function row(key,value,hold){
    s.stage=key;
    return mark(key,value,hold);
  }
  const describe=p=>{
    if(p.error)return p.error;
    const line=p.yield?p.yield[0]+':'+p.yield[1]+' · ':'';
    let info='';
    if(p.locate)info=xyz(p.locate[0])+' → '+xyz(p.locate[1])+' m · ';
    if(p.stereo_goal)info+='3D '+xyz(p.stereo_goal)+' · ';
    if(p.path)info+=t('plan ','规划 ')+p.path+' · ';
    if('cap' in p)info+='cap '+xyz(p.cap)+' · ';
    if('tip' in p)info+='tip '+xyz(p.tip)+' · ';
    return line+info+xyz(p.command);
  };
  function* tick(){
    const count=s.count;
    const p=invoke('next(actions)',observe);
    const read=s.count>count;
    const key='tip' in p?'tip':'cap' in p?'cap':p.path?'path':read?'image':'action';
    yield row(key,describe(p),read?.30:0);
    const a=p.command;
    if(pair&&world.lastAction?.[3]>0&&a[3]<0){
      s.before=invoke('before_release',()=>photo('before'));
      yield row('pre',gap(s.before),.24);
    }
    invoke('apply_action',()=>world.control(a));
    yield row('ctrl','mocap '+xyz(Array.from(world.data.mocap_pos))+' m · ctrl '+xyz(Array.from(world.data.ctrl)));
    invoke('step',()=>world.motion());
    yield row('physics',elapsed(world.k)+' · TCP '+xyz(world.tcp())+' m');
    const status=invoke('evaluate',()=>world.grade());
    s.rated=world.k;
    if(status.ok)s.hitSteps++;
    else if(world.first&&!s.firstLoss)s.firstLoss=world.k;
    s.openStreak=status.ok&&a[3]<0?s.openStreak+1:0;
    const condition='inserted' in status?t('tip ','杆尖插入 ')+token(status.inserted):
      'grasp' in status?t('grasp ','抓持 ')+token(status.grasp):
      'depth' in status?'Δz '+(1000*status.depth).toFixed(1)+' mm':'';
    yield row('success',token(status.ok)+' · '+status.check+' · '+(status.gap*1000).toFixed(1)+' mm'+(condition?' · '+condition:''),.0125);
    if(world.k<500)return false;
    if(pair){
      s.end=invoke('terminal_view',()=>photo('end'));
      s.delta=s.end&&s.before?s.end.gap-s.before.gap:null;
      yield row('after',gap(s.end)+' · Δ '+(s.delta==null?'∅':s.delta.toFixed(2)+' px'),.24);
    }
    s.verdict=invoke('summary',()=>({
      task,kind,index,seed,lens,any:world.first>0,first:world.first||null,last:status.ok,
      hits:s.hitSteps,reads:s.count,release:world.release,openFinal:s.openStreak>0,openStreak:s.openStreak,
      gapChange:s.delta,proxy:pair?s.openStreak>0&&s.delta!=null&&s.delta>=8:null,error:p.error
    }));
    yield row('end',t('Any ','曾达标 ')+token(s.verdict.any)+' · '+t('Final ','末步 ')+token(s.verdict.last));
    return true;
  }
  function readout(){
    return [
      [t('Actions','动作数'),elapsed(world.k)],
      [t('Any step','曾达标'),world.first?'✓ #'+world.first:s.rated===500?no:waiting],
      [t('Step 500','第 500 步'),s.rated===500?(world.status.ok?yes:no):waiting]
    ];
  }
  function detail(){
    const photos=s.photos.slice(s.lastSent);s.lastSent=s.photos.length;
    return {mw:{step:world.k,rated:s.rated,firstLoss:s.firstLoss,stage:s.stage,command:s.packet?.command,
      origin:s.packet?.yield,feedback:s.feedback,photos,reads:s.count,reports:s.reports,
      status:s.rated&&s.rated===world.k?world.status:null,first:world.first||null,
      last:s.rated===500?world.status.ok:null,release:world.release,hitSteps:s.hitSteps,
      before:s.before?.gap,end:s.end?.gap,delta:s.delta,openStreak:s.openStreak,
      result:s.verdict,error:s.packet?.error,pose:poses(world)}};
  }
  return {
    mj,model:world.model,data:world.data,camera:{task,zh},visual:visual(world,camera),
    lines,guide,tick,detail,readout,dt:.0125,paceByEvent:true,
    language:'Python',source:actor.source,raw:actor.raw,
    time(){return (world.k*.0125).toFixed(3)+' s'},
    result(){return s.verdict},
    // The worker resets and advances the same Runner. These stops do not
    // restore saved poses, commands or observations.
    checkpoint(){
      if(pair)return s.stage==='pre';
      if(stop==='hit')return s.stage==='success'&&world.status.ok;
      if(stop==='loss')return s.stage==='success'&&world.first>0&&!world.status.ok;
      return s.count>0;
    },
    reset(){world.reset(seed);s=initial();actor.reset()},
    dispose(){camera.close();world.close()},
    // Read-only test adapter outside the actor. No input is accepted.
    inspect(){return {world,packet:s.packet,frames:s.photos,stage:s.stage}}
  };
}
