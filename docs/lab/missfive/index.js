import {invoke,nested} from '../calls.js';
import {hardware,prepare} from './host.js';
import {settings} from './settings.js';
import {listing} from './guide.js';

const fmt=(v,n=1)=>Number(v).toFixed(n);
function* stop(event){yield event}
export async function load({mj,zh=false,options=settings(),signal,context}){
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  const t=(en,cn)=>zh?cn:en;
  const runtime=context??await prepare(signal);
  const program=runtime.program(options.revision);
  const {rows,raw,source}=program;
  const {lines,guide,ids}=listing(program,t);
  const verdict=v=>v?t('Pass','通过'):t('Miss','未通过');
  let lab,exposed,stage,focus,visits,command,owner,steps,result,progress,site,fault;
  let seconds,settling;
  function reset(){
    lab?.dispose();
    lab=hardware(mj,runtime,options);
    runtime.host.sense=lab.sensor;
    runtime.begin();
    focus=command=owner=steps=result=progress=site=fault=null;
    stage='ready';exposed=seconds=0;visits=[];settling=false;
  }
  reset();

  function event(line,value,hold=0){
    return {line,value,hold};
  }
  function* integrate(){
    const sim=lab.sim;
    const start=sim.elapsed;
    if(!settling){
      const [line,span]=rows[site];
      focus={line,span};
    }
    // Keep a small packet of live frames per trace cycle. Each stop is the
    // real 10 ms judge callback after five guarded integration steps.
    for(let k=0;k<8;k++){
      const before=sim.elapsed,next=steps.next();
      if(next.done){steps=null;return}
      const [i,n]=progress=next.value;
      stage=settling?'settle':'servo';
      const value=settling?fmt(i*.01,2)+' / 0.60 s':
        '#'+lab.actions.length+' · '+fmt(i*sim.dt,2)+' / '+fmt(n*sim.dt,2)+' s';
      const push=lab.force?' · '+t('push ','推 ')+lab.force.name:'';
      if(i===n){
        if(!steps.next().done)throw Error('Unexpected extra servo step');
        steps=null;
      }
      yield event(settling?ids.settle:site,value+push,sim.elapsed-before);
      if(!steps)return;
    }
    if(sim.elapsed<=start)throw Error('Servo clock stalled');
  }
  function* tick(){
    if(result)return true;
    if(!steps&&!settling){
      visits=[];
      while(!steps){
        let row;
        try{
          const encoded=runtime.resume();
          if(!encoded)break;
          row=JSON.parse(encoded);
        }catch(e){
          if(!lab.views.length)throw e;
          fault=String(e).slice(-400);
          break;
        }
        const [id,tag,value,path,cmd,seen,stack]=row;
        owner=path;
        const [line,span]=rows[id];
        focus={line,span};
        visits=[...new Set([...visits,...seen,...stack])];
        stage=tag;
        const fresh=lab.views.length!==exposed;
        exposed=lab.views.length;
        if(tag==='enter'&&owner.endsWith(' › go'))site=id;
        if(tag==='invalid'){
          fault=t('The first invalid target was rejected at line ','目标坐标无效，指令被拒绝于第 ')+line+t(' before motion.',' 行。');
          yield* nested(owner,stop(event(id,t('Rejected · non-finite target','拒绝执行 · 目标坐标无效'),.6)));
          break;
        }
        if(cmd){
          if(site===null)throw Error('Motion without a live caller');
          command=cmd;progress=null;
          try{
            steps=invoke(owner+' › hardware.move',()=>lab.move(cmd));
          }catch(e){fault=String(e).slice(-400);break}
          const [arm,x,y,z,,gap]=cmd;
          const summary=(arm?t('Rear','后爪'):t('Upper','上爪'))+' · '+
            [x,y,z,gap].map(v=>fmt(1000*v)).join(' / ')+' mm';
          yield* nested(owner,stop(event(id,summary,.025)));
        }else{
          const shown=fresh?'RGB #'+exposed+' · '+fmt(lab.views.at(-1),2)+' s':value;
          yield* nested(owner,stop(event(id,shown,fresh?.12:tag==='test'?.042:.017)));
        }
      }
      if(!steps){
        seconds=lab.sim.elapsed;
        settling=true;
        focus=null;visits=[];
        if(fault)yield event(ids.error,fault);
        steps=lab.sim.settle();
      }
    }
    if(steps){
      try{
        yield* nested(settling?'Live.settle':owner+' › Live.move',integrate());
      }catch(e){
        // Invalid target or a time limit is a failed episode, just as in
        // the original host. Infrastructure failures must remain visible.
        if(!(e instanceof RangeError)||settling)throw e;
        fault=String(e);seconds=lab.sim.elapsed;
        settling=true;focus=null;visits=[];steps=lab.sim.settle();
        yield event(ids.error,fault);
        return false;
      }
    }
    if(!settling||steps)return false;
    stage='score';
    result=lab.result(seconds,fault);
    yield event(ids.score,verdict(result.ok)+(result.error&&!result.moves?
      t(' · no valid target',' · 无有效目标'):t(' · penetration ',' · 穿透 ')+fmt(result.penetration_mm,3)+' mm'));
    return true;
  }
  let painted;
  function detail(){
    const pixels=lab.rgb&&lab.rgb!==painted?lab.rgb:null;
    painted=lab.rgb;
    return {five:{pixels,stage,focus,visits,command,progress,result,
      hands:[lab.hand(0),lab.hand(1)],pulses:lab.pulses,force:lab.force,at:lab.sim.elapsed,
      ports:pixels?lab.ports:null,captures:lab.views,camera:lab.rgb?lab.sim.cameraBackend:null,
      actions:lab.actions,checks:lab.guards,ticks:lab.ticks}};
  }
  function readout(){
    if(result){
      const s=result.score;
      const last=s.error_mm?[t('Max error','最大误差'),fmt(Math.max(...s.error_mm),2)+' mm']:
        s.face_deg!=null?[t('Turn','旋转'),fmt(s.face_deg)+'°']:
        s.seatMm!=null?[t('Seat error','入座误差'),fmt(s.seatMm,2)+' mm']:
        [t('Stable','稳定'),fmt(s.settled_s,2)+' s'];
      return [[t('Judge','判定'),verdict(result.ok)],last,[t('Moves','动作'),String(result.moves)]];
    }
    const active=stage==='settle'?t('Rest','静置'):stage==='servo'||stage==='move'?
      command[0]?t('Rear','后方'):t('Upper','上方'):t('Python','计算');
    return [['RGB',String(lab.views.length)],[t('Moves','动作'),String(lab.actions.length)],
      [t('Active','当前'),active]];
  }
  return {
    raw,source,lines,guide,language:'Python',dt:.01,paceByEvent:true,
    get model(){return lab.sim.m},get data(){return lab.sim.d},
    visual:{rig:lab.sim.header},camera:{scene:options.task},
    reset,tick,detail,readout,time:()=>fmt(lab.sim.elapsed,2)+' s',
    checkpoint:()=>lab.pulses.length>0,
    audit:()=>({stage,focus,site,progress,lab,result,rows}),
    dispose(){
      lab.dispose();runtime.host.sense=null;
      if(!context)runtime.dispose();
    }
  };
}
