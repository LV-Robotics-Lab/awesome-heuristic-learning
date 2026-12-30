import {invoke} from '../calls.js';
import {assets,simulation,drive,read} from './simulation.js';
import {camera} from './camera.js';
import {controller} from './controller.js';

const phases={
  look:'观察',approach:'接近',descend:'下降',grasp:'抓取',lift:'提起',transfer:'转移',
  orient:'调姿',turn:'旋转',release:'松开',insert:'插入',close:'合盖',retreat:'退回',
  reacquire:'重定位',solved:'检查'
};

export async function start({task,layout},signal,t){
  const resources=assets(task,signal);
  const [code,{mj}]=await Promise.all([controller(resources,signal),resources]);
  const sim=simulation(mj,task),{model:m,data:d}=sim;
  const cap=task==='jepa'?5400:2600;
  let frame,fresh,at,stage,visits,cycles,issued,carry,operate,hold,result,frames,phase,retries;
  function reset(){
    sim.reset(code.reset(task,layout,sim));
    frame=at=issued=result=null;fresh=operate=false;
    stage=phase='';visits=[];cycles=hold=frames=retries=0;carry=[];
  }
  reset();
  const sensor=camera(sim);
  function event(kind,value){
    stage=kind;return {kind,value};
  }
  function action(){
    if(result&&phase==='solved')return t('solved','完成');
    return phase?t(phase==='solved'?'checking':phase,phases[phase]||phase):'—';
  }
  function* tick(){
    if(result)return true;
    const [need,checks]=invoke('request',()=>code.need(cycles));
    visits=checks;
    yield event('need','t='+cycles+' · '+(need?'True':'False'));
    if(need){
      frame=invoke('top.render',()=>sensor.observe());
      fresh=true;at=cycles;frames++;
      yield event('capture','#'+frames+' · '+(at*.02).toFixed(2)+' s');
    }
    const joints=invoke('qpos[READ]',()=>Float64Array.from(read,i=>d.qpos[i]));
    yield event('joints',[joints[6],joints[13]].map(v=>(1000*v).toFixed(1)).join(' · ')+' mm');
    const [cmd,next,target,n,attempts,reason,path]=invoke('control',()=>code.command(cycles,joints,need?frame:null));
    if(frames!==n)throw Error('Image count mismatch');
    phase=next;retries=attempts;issued=cmd;visits=visits.concat(path);
    yield event('command',action()+(target?' · '+target:'')+' · L'+path.at(-1));
    invoke('ctrl.set',()=>d.ctrl.set(drive.map(i=>cmd[i])));
    yield event('ctrl',[cmd[0],cmd[7]].map(v=>v.toFixed(3)).join(' · ')+' rad');
    invoke('advance',()=>{for(let i=0;i<10;i++)invoke('mj_step',()=>mj.mj_step(m,d))});
    cycles++;
    yield event('step',(cycles*.02).toFixed(3)+' s');
    const [picked,operated,streak,stable,judgePath]=invoke('evaluate',()=>code.inspect(sim));
    carry=picked;operate=operated;hold=streak;visits=visits.concat(judgePath);
    yield event('judge',carry.filter(Boolean).length+'/'+carry.length+' · '+(20*hold)+' ms');
    const done=stable&&phase==='solved';
    const stop=done||cycles>=cap||retries>=3;
    yield event('stop',t('Retries ','重试 ')+retries+'/3 · '+(stop?'True':'False'));
    if(stop){
      result={ok:done,cycles,frames,retries,reason};
      yield event('result',done?'True':'False');
      return true;
    }
    return false;
  }
  function detail(){
    const pixels=fresh?frame:null;fresh=false;
    return {yam:{at,pixels,stage,cycles,visits,frames,retries,action:action(),hold,
      carry,operate,pass:result?.ok??null}};
  }
  function readout(){
    return [[t('Phase','阶段'),action()],[t('Still','稳定'),hold*20+' ms'],result?
      [t('Result','结果'),result.ok?t('Pass','通过'):t('Miss','未通过')]:
      [t('Images','图像'),frames]];
  }
  return {sim,code,tick,detail,readout,reset,
    time:()=>(cycles*.02).toFixed(3)+' s',
    get audit(){return {phase,issued,cycles,frames,at,visits,msaa:sensor.samples}},
    get result(){return result},
    dispose(){sensor.dispose();code.dispose();sim.dispose()}};
}
