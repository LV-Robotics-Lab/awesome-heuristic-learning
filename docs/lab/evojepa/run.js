import {invoke} from '../calls.js';
import {physics} from '../jepa2265/simulation.js';
import {camera} from '../jepa2265/optics.js';
import {Score} from '../jepa4948/score.js';
import {controller,initial} from './controller.js';
import {starts} from './trials.js';

const digest='b8d2322680ab3e31da90031b26667485077e14ad5f04bca041cc3a0a54add98c';
const row=(a,k=1)=>a.map(x=>x.toFixed(k)).join(' · ');
const degrees=a=>(a*180/Math.PI).toFixed(2)+'°';
const stops={view:.48,pair:.12,desk:.22,extreme:.11,edge:.11,corners:.16,matrix:.09,top:.11,
  inverse:.08,groups:.12,mask:.23,project:.12,box:.13,axis:.13,pose:.32,segment:.055,
  queue:.16,step:.004,push:.12,release:.07};
function summary(e,t){
  const name='JEPA'[e.id];
  switch(e.kind){
    case 'init':return e.count+t(' holds',' 次保持');
    case 'pair':return e.ids.map(i=>'JEPA'[i]).join(' + ');
    case 'desk':return e.count+' px';
    case 'extreme':case 'corners':return row(e.corners[0])+' px';
    case 'edge':return '#'+(e.j+1)+' · '+e.count+' px';
    case 'matrix':case 'top':case 'inverse':return row(e.matrix[0],3);
    case 'groups':return e.counts.join(' · ');
    case 'mask':return name+' · '+e.count+' px';
    case 'project':return name+' · '+row(e.center)+' mm';
    case 'box':case 'axis':return name+' · '+degrees(e.angle);
    case 'pose':return name+' · '+row(e.pose.slice(0,2))+' mm · '+degrees(e.pose[2]);
    case 'segment':return name+' · '+e.count+'/150 · '+e.endpoint[2]+' mm';
    case 'queue':return e.count+' × 16';
    case 'target':return row([e.q[0],e.q[8]],4)+' rad';
    case 'batch':return row(e.head[0],4)+' rad';
    case 'command':return e.rows.length+' × '+e.rows[0].length+' · L'+e.source;
    default:throw Error('Unhandled pause '+e.kind);
  }
}

export async function start(mj,options,signal,t,validation=false){
  if(!starts[options.task]?.some(([i,n])=>i===options.index&&n===options.seed))throw Error('Unknown trial');
  const [sim,code]=await Promise.all([
    physics(mj,new URL('../jepa4948/',import.meta.url),options.seed,digest,signal),
    controller(options.revision,signal,validation)
  ]);
  const {model:m,data:d}=sim;
  if(sim.meta.task!==options.task||m.opt.timestep!==.004)throw Error('Trial mismatch');
  const sensor=camera(sim,true);
  let score,step,frames,at,stage,visits,active,pressure,updates,goal,next;
  function reset(){
    goal=frames===1?2:1;
    sim.reset();
    if(initial.some((v,i)=>Math.abs(v-d.ctrl[i])>1e-12))throw Error('Home mismatch');
    code.reset(sim.meta.seed,sensor);
    d.ctrl.set(initial);d.qpos.set(initial);mj.mj_forward(m,d);
    score=new Score(sim);step=frames=0;next=null;at=active=null;stage='';visits=[];pressure=false;updates=[];
  }
  reset();
  function event(kind,value){
    stage=kind;
    return {kind,value,hold:stops[kind]??0};
  }
  function* tick(){
    if(score.result)return true;
    const [need,checks,cycle]=invoke('check image',()=>code.need());
    if(cycle*5!==step)throw Error('Control clock mismatch');
    visits=checks;active=null;
    yield event('need','t = '+cycle+' · '+(need?'True':'False'));
    if(need){
      const frame=invoke('see',()=>code.see(d.time));
      at=step;frames=frame.n;visits.push(...frame.lines);
      updates.push({kind:'view',n:frames,cycle,pixels:frame.pixels});
      yield event('view','#'+frames+' · '+frame.azimuth.toFixed(1)+'° · '+frame.elevation.toFixed(1)+'°');
    }
    let e;
    do{
      e=invoke('resume',()=>code.next());
      visits.push(...e.visits);
      active=e.span?{line:e.source,span:e.span}:null;
      if(e.kind==='queue')next=0;
      if(e.kind==='target'&&next!==null&&next<150){
        // Mark only targets that the program has removed from the queue.
        updates.push({kind:'target',index:next++,q:e.q});
      }
      if(need&&!['target','batch','command'].includes(e.kind)){
        const {visits:_,...measurement}=e;
        updates.push(measurement);
      }
      yield event(e.kind,summary(e,t));
    }while(e.kind!=='command');
    const rows=e.rows;
    const valid=invoke('joint limits',()=>score.bounds(rows));
    yield event('bounds',valid?'True':'False');
    for(const row of rows){
      if(score.shift&&(step===score.when||step===score.when+35)){
        pressure=step===score.when;
        invoke('xfrc_applied',()=>score.push(pressure));
        const v=pressure?score.force:[0,0];
        yield event(pressure?'push':'release',score.spec.letters[score.shift[0]]+' · '+v.map(x=>x.toFixed(3)).join(', ')+' N');
      }
      invoke('ctrl.set',()=>d.ctrl.set(row));
      yield event('ctrl',(step%5+1)+' / 5 · '+row[0].toFixed(3)+' · '+row[8].toFixed(3));
      invoke('mj_step',()=>mj.mj_step(m,d));
      step++;
      yield event('step',d.time.toFixed(3)+' s');
    }
    invoke('letter checks',()=>score.letters(step-1));
    yield event('letter',row(score.lift)+' mm');
    if(step===5*score.n){
      const result=invoke('finish',()=>score.final(frames));
      yield event('result',result.ok?t('Pass','通过'):t('Miss','未通过'));
      return true;
    }
    return false;
  }
  function detail(){
    // Flush changes only when the UI asks. A fast finish still delivers both
    // inputs and every measured feature, in the original evaluation order.
    const pending=updates;updates=[];
    const unique=[...new Set(visits)];
    if(visits.length&&unique.at(-1)!==visits.at(-1))unique.push(visits.at(-1));
    return {evo:{at,frames,stage,step,updates:pending,visits:unique,active,pass:score.result?.ok??null,
      pressure:pressure?score.spec.letters[score.shift[0]]:null}};
  }
  function readout(){
    const final=score.result?[t('Result','结果'),score.result.ok?t('Pass','通过'):t('Miss','未通过')]:
      [t('Images','图像'),frames+' / 2'];
    const q=d.qpos;
    const gap=Math.max(...score.goals.map(([x,y],i)=>Math.hypot(q[16+7*i]*1000-x,q[17+7*i]*1000-y)));
    return [[t('Max gap','最大偏差'),gap.toFixed(2)+' mm'],score.shift?
      [t('Shove','推移距离'),score.moved.toFixed(1)+' mm']:
      [t('Min peak','最低峰值'),Math.min(...score.lift).toFixed(1)+' mm'],final];
  }
  return {sim,code,tick,detail,readout,reset,get score(){return score},
    checkpoint:()=>stage==='view'&&frames===goal,
    dispose(){sensor.dispose();code.dispose();sim.dispose()}};
}
