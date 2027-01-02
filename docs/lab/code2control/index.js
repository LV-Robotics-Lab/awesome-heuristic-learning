// Simulation only. Code2Control by Ropeway, see LICENSE and THIRD_PARTY.md.
import {fixtures} from './fixtures.js?v=c2v2';
import {physics} from './simulation.js?v=c2v2';
import {trace} from './trace.js?v=c2v2';
import {normalize} from './settings.js?v=c2v2';

export async function load({mj,zh,signal=new AbortController().signal,options={}}){
  const t=(en,cn)=>zh?cn:en,config=normalize(options),{skill,policy}=config;
  const pen=skill==='pen',feedback=policy==='closed_loop';
  const bulb=skill.startsWith('bulb'),cube=skill==='cube';
  const sim=await physics(mj,config,signal);
  const {model,data,spec}=sim;
  const {lines,guide,emit}=trace(t,spec,pen,feedback,bulb,cube);
  const file=policy+'.py',name=skill.split('_')[0];
  const source='https://github.com/pengwei07/Code2Control/blob/'+fixtures.rev+'/tasks/'+name+'/'+file;
  let turns,hold,flips,finished,dropped,stalled,trial,phase,seen,line,visits;
  function start(){
    turns=trial=flips=0;hold=null;
    phase='observe';
    dropped=stalled=false;
    finished=seen=line=null;
    visits=[];
  }
  start();
  function reset(){sim.reset();start()}
  function* tick(){
    visits=[];
    for(;;){
      const event=sim.next();
      if(typeof event==='boolean')return event;
      const [id,value]=event;
      phase=id;
      line=Number.isInteger(id)?id:null;
      if(id==='reply')line=cube?647:bulb?130:feedback?(pen?412:304):(pen?23:25);
      if(line)visits.push(line);
      if(id==='observe')seen=value;
      if(id==='tick'){trial++;[turns,dropped,stalled,hold]=value}
      if(id==='stickers')[turns,flips]=value;
      if(id==='result')finished=value;
      yield emit(id,value);
    }
  }
  function detail(){
    const q=data.qpos;
    return {c2:{phase,trial,seen,visits,line,turns,score:finished,stalled,dropped,
      plans:sim.plans,steps:sim.steps,goal:sim.goal,command:data.ctrl.filter((_,i)=>i%2===0),
      joints:q.slice(0,22),xyz:bulb?q.slice(24,27):q.slice(22,25),
      second:skill.startsWith('balls_')?q.slice(29,32):null,
      stickers:sim.stickers,hold,flips,thread:bulb?q[22]:null}};
  }
  function readout(){
    const label=finished?.success?t('Pass','通过'):dropped?t('Dropped','掉落'):stalled?t('Stalled','停转'):t('Fail','未通过');
    const count=finished?.turns??turns;
    if(bulb)return [[t('Twist','捏转'),count.toFixed(2)+' / 3'],
      hold==null?[t('Thread','螺纹'),(-data.qpos[22]/(Math.PI*2)).toFixed(2)+' / 4']:
        [t('Hold','握持'),(hold*.02).toFixed(2)+' s'],
      finished?[t('Result','结果'),label]:[t('Tick','控制步'),String(trial)]];
    if(cube)return [[t('Turns','转面'),String(turns)],[t('Flips','翻滚'),String(flips)],
      finished?[t('Result','结果'),label]:[t('Rollouts','内部试算'),sim.plans.toLocaleString('en-US')]];
    return [[pen&&!finished?t('Sweep','扫过圈数'):t('Turns','圈数'),count.toFixed(2)],
      finished?[t('Result','结果'),label]:[t('Tick','控制步'),trial+' / 3000'],
      feedback?[t('Rollouts','内部试算'),sim.plans.toLocaleString('en-US')]:[t('Targets','目标角'), '22']];
  }
  return {model,data,mj:sim.mj,dt:.02,tick,reset,readout,detail,prime:true,
    source,raw:spec.raw,lines,guide,language:'Python',result:()=>finished,destroy:sim.destroy,
    camera:bulb?{target:[-.071,.029,.135],eye:[.143,-.236,.308],scene:'c2bulb'}:
      cube?{target:[-.081,0,.122],eye:[.102,-.147,.335],scene:'c2cube'}:
      pen?{target:[-.076,0,.113],eye:[.100,-.185,.454],falling:48}:
      {target:[-.073,0,.114],eye:[.017,-.128,.418],fit:1.04}};
}
