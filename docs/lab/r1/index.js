import {prepare} from './engine.js';
import {localAsset} from './motion.js';
import {explain} from './program.js';
import spec from './model.js';
import published from './original.js';

const origin='https://github.com/JiahuiLei/Heuristic-Mimic/blob/'+spec.pin+'/';
const typed=Object.entries(published).map(([path,text])=>({name:path.split('/').pop(),text,href:origin+path}));
const degrees=180/Math.PI;

export async function load({zh,options={}}){
  const id=options.dance??54, t=(en,cn)=>zh?cn:en;
  const [world,mesh]=await Promise.all([prepare(id),localAsset('mesh.bin')]);
  const {mj,model,data,wasm,motion}=world,ghost=new mj.MjData(model);
  const q0=motion.pose(0),[w,x,y,z]=q0.slice(3,7);
  const yaw0=Math.atan2(2*(w*z+x*y),1-2*(y*y+z*z));
  let contacts=[],mean=0,time=-1;
  function renderExtras(render){
    if(time===world.elapsed)return;
    time=world.elapsed;
    // Use the same target as the score, sampled at the displayed instant.
    const q=motion.pose(time);
    ghost.qpos.set(q);
    mj.mj_kinematics(model,ghost);
    let error=0;
    for(let j=7;j<31;j++)error+=Math.abs(data.qpos[j]-q[j]);
    mean=degrees*error/24;
    contacts=[];
    const c=render.contact;
    for(let i=0;i<render.ncon;i++){
      const a=c.get(i),[g,h]=a.geom;
      if(a.dist>0||g!==0&&h!==0)continue;
      const foot=spec.feet.indexOf(g||h);
      if(foot>=0)contacts.push([a.pos[0],a.pos[1],foot<7?0:1]);
    }
  }
  function phase(){
    return world.reason==='end'?t('Finished','结束'):world.reason?world.reason:
      world.elapsed<2?t('Warm-up','准备'):world.elapsed<motion.duration?t('Dancing','跟踪'):t('Settling','收势');
  }
  function detail(){
    return {r1:{
      target:Float32Array.from(ghost.xpos),rot:Float32Array.from(ghost.xmat),
      phase:phase(),angle:mean,contacts,
      time:world.elapsed,reason:world.reason,samples:world.samples,mean:world.mean,
      applied:wasm.applied(),submitted:wasm.submitted(),peak:world.peak
    }};
  }
  function readout(){
    const error=world.samples?world.mean.toFixed(2)+'°':'—';
    return [[t('Mean error','平均误差'),error],[t('Plans used','已用规划'),String(wasm.applied())],
      [t('Peak torque','当前峰值'),world.peak.toFixed(1)+' N·m']];
  }
  function* controlPair(){
    // One display cycle spans one 250 Hz command and two 500 Hz integrations.
    // The second sensor sample does not trigger a second controller tick.
    if(yield* world.cycle())return true;
    return yield* world.cycle();
  }
  return {mj,model,data,dt:.004,paceByEvent:true,visual:{typed,mesh,yaw0,zh},raw:typed[0].text,
    language:'C++',source:typed[0].href,...explain(t),tick:controlPair,
    scorePose:()=>world.target,reset:()=>{time=-1;world.reset()},renderExtras,detail,readout,
    checkpoint:()=>world.elapsed>=3&&world.events.at(-1)?.[0]===16,
    time:()=>world.elapsed.toFixed(3)+' s',close:()=>{ghost.delete();world.close()}};
}
