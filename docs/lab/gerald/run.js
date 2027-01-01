import {slot,isLook} from './trials.js?v=look1';
import {invoke} from '../calls.js';
import {open,Scene} from './start.js?v=look1';
import {camera} from '../jepa2265/optics.js?v=look1';
import {controller} from './source.js?v=look1';
// These are the first executable lines inside the four forks of each
// verified source. Only the CPython line stream can choose one of them.
const forks={adapt:[96,127,184,198],small:[52,75,91,103],robust:[87,117,174,188],masked:[88,118,175,189]};
const branches=['earbud','cube','markers','letters'];
const names=['head','wrist0','wrist1'];
export async function start(mj,options,signal,t){
  const inspect=options.revision==='adapt'||options.revision==='masked'&&isLook(slot(options.layout).plan);
  const {sim,code}=await open(mj,options,signal,controller(options.revision,signal,inspect));
  let branch=null;
  const scene=new Scene(sim,code),eye=camera(sim),d=sim.data;
  let frame,fresh,at,which,stage,visits,line;
  const gripLine=options.revision==='masked'?99:options.revision==='robust'?98:0;
  let grip,transmit,queuedMask,maskNumber,aFound;
  function reset(){
    scene.reset();branch=grip=transmit=null;
    queuedMask=[];maskNumber=0;aFound=false;
    frame=which=at=line=null;fresh=false;visits=[];stage='';
  }
  reset();
  function event(kind,value){
    stage=kind;
    return {kind,value};
  }
  function* tick(){
    if(scene.verdict)return true;
    visits=[];
    for(;;){
      const [kind,value,path,n]=invoke('policy.send',()=>code.resume());
      visits.push(...path);line=n;
      if(!branch&&path.length){
        const at=forks[options.revision].findIndex(l=>path.includes(l));
        if(at>=0)branch={name:branches[at],line:forks[options.revision][at]};
      }
      if(inspect&&path.includes(options.revision==='adapt'?47:39)){
        // Retrieved synchronously at PY_RETURN. This is the same send that
        // selected the branch or produced the next control (or exception).
        const report=code.takeMask();
        if(report){
          if(!frame||report.head!==(which==='head'))throw Error('RGB and mask mismatch');
          queuedMask.push({...report,number:++maskNumber,rgb:frame.slice(),at,which});
          if(report.target===3)aFound=true;
          const k=report.target;
          const data=k===null?'J E P A · '+report.counts.join(' / '):
            'JEPA'[k]+' · '+report.steps[k].join(' → ');
          const stop=report.fn==='ea'&&k!==null&&!report.counts[k];
          yield {...event('mask',report.fn+' L'+report.line+' · '+data+' px'),hold:stop ? .65 : .10};
        }
      }
      if(kind==='invalid'){
        scene.verdict={success:false,error:value,steps:scene.steps,frames:scene.frames.slice()};
        yield event('invalid',value+(line?' · L'+line:''));
        return true;
      }
      if(kind==='stop'){
        yield event('stop',scene.steps+' × 2 ms');
        const result=invoke('Scene.score',()=>scene.finish());
        yield event('score',result.success?'True':'False');
        return true;
      }
      if(options.task==='airpods_insertion'&&!grip&&gripLine&&path.includes(gripLine)&&kind==='action'){
        const observation=invoke('inspect_grasp',()=>code.wrist());
        if(observation){
          grip={...observation,line:gripLine,step:at};
          transmit={...grip,rgb:frame.slice()};
          yield event('grasp','L'+gripLine+' · '+grip.count+' px · ('+grip.aim.map(n=>n.toFixed(1)).join(', ')+') mm');
        }
      }
      if(kind==='request'){
        yield event('request','L'+n+' · '+names[value]);
        if(scene.samples.length>=100)break;
        const rgb=invoke('Scene.see',()=>{
          const light=invoke('light',()=>code.lighting());
          return invoke('render',()=>eye.fixed(value,light));
        });
        frame=invoke('noise',()=>code.expose(rgb));
        which=names[value];at=scene.steps;fresh=true;
        scene.frames[value]++;
        scene.samples.push([value,at]);
        yield event('see','#'+scene.samples.length+' · '+which+' · '+d.time.toFixed(3)+' s');
        continue;
      }
      yield event('action','L'+n+' · '+value[0].toFixed(3)+' · '+value[7].toFixed(3));
      if(scene.steps>=30000)break;
      invoke('ctrl.set',()=>d.ctrl.set(value));
      yield event('ctrl','L '+(d.ctrl[6]*1000).toFixed(1)+' · R '+(d.ctrl[13]*1000).toFixed(1)+' mm');
      if(scene.hand){
        const [name,x,y]=invoke('move_hand',()=>scene.carry());
        yield event('carry',name+' · '+x.toFixed(1)+', '+y.toFixed(1)+' mm');
      }
      invoke('mj_step',()=>scene.step());
      yield event('step',d.time.toFixed(3)+' s');
      if(scene.steps%10===0){
        invoke('observe',()=>scene.observe());
        const h=Object.values(scene.lift).map(z=>z.toFixed(1));
        yield event('sample',h.join(' · ')+' mm');
        if(sim.meta.shift&&scene.shifts.length<2&&!scene.hand){
          invoke('perturb',()=>scene.checkShift());
          yield event('shift',sim.meta.shift.block+' · '+scene.shifts.length+' / 2');
        }
      }
      return false;
    }
    scene.verdict={success:false,error:'timeout',steps:scene.steps,frames:scene.frames.slice()};
    yield event('timeout',t('Timeout','超时'));
    return true;
  }
  function detail(){
    const pixels=fresh?frame:null;fresh=false;
    const wrist=transmit;transmit=null;
    const masks=queuedMask;queuedMask=[];
    return {paired:{pixels,wrist,masks,look:sim.meta.look,at,which,stage,visits,line,branch,frames:scene.frames.slice(),steps:scene.steps,
      shifts:scene.shifts.length,pass:scene.verdict?.success??null,seed:sim.meta.seed}};
  }
  function readout(){
    const last=scene.verdict?.error?[t('Stopped','已停止'),scene.verdict.error]:scene.verdict?[t('Result','结果'),scene.verdict.success?t('Pass','通过'):t('Miss','未通过')]:
      [t('Images','图像'),scene.samples.length];
    const u=scene.metrics();
    if('shifts' in u)return [[t('Max gap','最大偏差'),u.mm.toFixed(2)+' mm'],
      sim.meta.shift?[t('Moves','扰动次数'),u.shifts+' / 2']:[t('Max angle','最大转角'),u.deg.toFixed(1)+'°'],last];
    if('turn' in u)return [[t('Turn','转角'),u.turn.toFixed(1)+'°'],[t('Dual grip','已双爪夹持'),u.bimanual?'✓':'–'],last];
    if('lid' in u)return [[t('Lid','盒盖'),u.lid.toFixed(1)+'°'],[t('Bud height','耳机高度'),u.z.toFixed(2)+' mm'],last];
    return [[t('Black','黑笔'),u.black_z.toFixed(1)+' mm'],[t('Red','红笔'),u.red_z.toFixed(1)+' mm'],last];
  }
  return {sim,scene,code,tick,reset,readout,detail,
    checkpoint:()=>aFound,sampleIndex:()=>maskNumber,get image(){return frame},
    dispose(){eye.dispose();code.dispose();sim.dispose()}};
}
