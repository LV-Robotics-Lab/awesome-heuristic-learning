import {Table,unpack} from './world.js?v=layouts';
import {episode} from './policy.js?v=layouts';
import {trace,replayTrace} from './trace.js?v=layouts';
import {edition,layout} from './layout.js?v=layouts';
import {paired,prepared,replay} from './pair.js?v=layouts';
const root='https://github.com/YasinOlin/five-demos-mujoco/blob/443f7e3352bf3539ed4e2a0c7ee99a70fee92655/';
const mm=x=>x.toFixed(2)+' mm',degrees=x=>Math.abs(x).toFixed(1)+'°';
const poses={
  pods:{eye:[.048,-.305,.315],target:[0,.005,.06],fov:40,fit:1.26},
  marker:{eye:[.06,-.39,.32],target:[0,0,.097],fov:43,fit:1.3},
  cube:{eye:[.184,-.256,.2],target:[0,0,.069],fov:41,fit:1.2},
  jepa:{eye:[0,-.32,.66],target:[0,-.014,.043],fov:33,fit:1.52}
};
async function get(name,signal){
  const r=await fetch(new URL(name,import.meta.url),{signal});
  if(!r.ok)throw Error('Table data HTTP '+r.status);
  return name.endsWith('.txt')?r.text():unpack(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export async function load({mj,zh,signal,options}){
  const {task,seed,revision}=options,t=(en,cn)=>zh?cn:en;
  const group=edition(task,seed)?.set;
  const pair=group==='pair',tapeMode=revision==='replay',clean=revision==='clean';
  if(!(pair?['feedback','clean','replay']:['first','revised']).includes(revision))throw Error('Expected a published condition');
  const base=tapeMode?'paired':pair?'revised':revision;
  const [spec,raw]=await Promise.all([group?layout(task,seed,signal):get(task+'-'+seed+'.bin',signal),get(base+'.txt',signal)]);
  const check=tapeMode?prepared(mj,spec):null;
  const table=check?check.c:new Table(mj,spec,base);
  // B keeps the disturbed layout and camera, changing only the push switch.
  if(clean)table.task='jepa';
  const {lines,guide}=check?replayTrace(check,t):trace(table,t);
  if(clean)guide.summary=t('Run B uses the same initial positions, with both pushes disabled. Run C follows the commands measured here. ','B 组保持相同初始位置，关闭两次推力。C 组将照着此处实时算出的指令执行。')+guide.summary;
  if(spec.scale===3)guide.summary=t('Stress test. Both noise and sensor bias are tripled. ','压力测试。传感器噪声和固定偏差均放大三倍。')+guide.summary;
  const actions=()=>check?replay(table,check.tape,t):episode(table,lines.length-1,t);
  const camera=structuredClone(poses[task]||poses.jepa);
  if(task==='cube'){
    const [x,y]=table.xyz('base');
    for(const p of [camera.eye,camera.target]){p[0]+=x*.001;p[1]+=y*.001}
  }
  let it=actions();
  function readout(){
    const result=table.result;
    const flag=result?[t('Result','判分'),result.ok?t('Pass','通过'):t('Fail','失败')]:[t('Move','动作'),table.moves];
    if(task==='pods')return [[t('R tip','右尖端'),mm(table.ear('R')[0])],[t('Lid','开角'),degrees(table.joint('lid_angle'))],flag];
    if(task==='cube')return [[t('Turn','顶层'),degrees(table.joint('twist'))],[t('Both held','双爪夹持过'),table.both?'✓':'–'],flag];
    if(task==='marker'){
      const [xy,,tilt]=table.pen();
      return [[t('Tip','笔尖'),mm(xy)],[t('Tilt','倾斜'),degrees(tilt)],flag];
    }
    const [xy,yaw]=table.letters();
    return [[t('Max gap','最大偏差'),mm(xy)],task==='disturb'&&!clean?[t('Pushes','推力'),table.events.length+' / 2']:[t('Yaw','转角'),degrees(yaw)],flag];
  }
  return {model:table.model,data:table.data,dt:.004,lines,raw,guide,camera,readout,
    source:root+(check?'checks.py#L15-L64':base==='first'?'history/first.py#L29':'policy.py'),
    reset(){table.reset();it=actions()},
    *tick(){
      const e=it.next();
      if(!e.done)yield e.value;
      return e.done||e.value.final;
    },
    detail(){
      const e=table.events.at(-1);
      return {slides:table.slides.join(' · '),push:e&&table.data.time-e.start<.66?e.name:null,score:table.result};
    },
    compare(){
      if(pair)return Object.entries(paired(mj,spec)).map(([condition,result])=>({...result,revision:condition}));
      const versions=['first','revised'];
      return versions.map(key=>{
        const s=new Table(mj,spec,key);
        try{
          for(const _ of episode(s,0,t)){/* Independent run, no frames sent to the renderer. */}
          return {...s.result,slides:s.slides};
        }finally{s.destroy()}
      });
    },
    // One manual step completes the current sensor burst or one wrist command.
    stepAction(runner){
      do{runner.step()}while(!runner.done&&!runner.event?.end);
      if(!runner.done&&runner.event?.final)runner.step();
    }
  };
}
