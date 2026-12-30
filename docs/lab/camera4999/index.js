import {prepare} from './source.js';
import {outline,resultLabel} from './notes.js';

const mm=(n,d=1)=>(n*1000).toFixed(d);
const seconds=n=>Math.max(0,n).toFixed(2)+' s';
const flag=(t,yes)=>yes?t('Yes','是'):t('No','否');
export function simulation(app,options,t){
  const {driver,data:d,model:m,renderer,visual,source,raw}=app;
  const {task,layout}=options;
  const {lines,keys,guide}=outline(task,t);
  const fingers=['L','R'].map(arm=>m.jnt_qposadr[driver.info.index.joint[arm+'_joint7']]);
  const grippers=['L','R'].map(arm=>driver.info.index.actuator[arm+'_gripper']);
  const gap=()=>fingers.map(i=>mm(d.qpos[i]-d.qpos[i+1]));
  const now=()=>d.time-.6;
  const camera={eye:[-.30,-.05,1.08],target:[.19,0,.109],up:[0,0,1],fit:1.22,fov:39,
    start:{eye:[-.46,-.065,1.235],target:[.135,0,.18],duration:1.25}};
  let s,shown;
  function reset(){
    // Replay the actual workcell seed selected in the menu.
    driver.reset(task,layout);
    shown=0;
    s={seed:layout,op:null,path:[],at:null,origin:null,selected:null,arm:null,masks:null,
       tick:0,targets:0,reads:0,width:null,grips:0,push:null,kicks:0,hold:0,atDecision:false,result:null};
  }
  reset();

  // Only the result operation publishes a verdict. In particular a pending
  // push, a partial hold and a finger-width read don't imply a later result.
  function record(x){
    const {value:a,op}=x;
    s.op=op;s.path.push(...x.lines);s.at=x.at??null;s.origin=x.origin??null;
    if(x.at&&s.path.at(-1)!==x.at.line)s.path.push(x.at.line);
    s.atDecision=false;
    switch(op){
      case 'see':{
        const shot=driver.shot();
        s.reads=shot.serial;s.masks=null;
        return '#'+shot.serial+' · '+seconds(shot.at);
      }
      case 'masks':s.masks=a;return a.join(' · ');
      case 'solve':return 'Δ '+mm(a[2])+' / '+mm(a[5])+' mm';
      case 'blue':if(a)s.selected='earbuds';return s.masks[0]+' · '+flag(t,a);
      case 'four':if(a)s.selected='letters';return Math.min(...s.masks)+' · '+flag(t,a);
      case 'green':s.selected=a?'markers':'cube';return s.masks[1]+' / '+s.masks[3]+' · '+flag(t,a);
      case 'axis':
        return a.includes(null)?t('No axis','无方向'):mm(a[0])+' / '+mm(a[1])+' mm';
      case 'goal':{
        s.arm=a[0];s.goal=a;s.targets++;
        // These are staged target openings, never measured finger gaps.
        s.atDecision=!s.firstPinch&&((task==='cube'&&a[4]===.035)||
          (task==='markers'&&a[4]===.006)||(task==='earbuds'&&a[4]===.007));
        if(s.atDecision)s.firstPinch=true;
        return a[0]+' · '+a.slice(1,4).map(n=>mm(n,0)).join(' ')+' · '+mm(a[4],1)+' mm';
      }
      case 'width':s.width=a;s.widthTick=s.tick;s.grips++;s.atDecision=task==='letters'&&s.grips===1;
        return a[0]+' · '+mm(a[1],2)+' mm';
      case 'run':return seconds(a);
      case 'control':return grippers.map(i=>mm(d.ctrl[i])).join(' / ')+' mm';
      case 'physics':s.tick++;return seconds(now());
      case 'judge':{
        s.hold=a[0];
        const pushed=driver.push();
        if(pushed&&pushed.at!==s.push?.at){
          s.push=pushed;s.pushTick=s.tick;s.kicks++;s.atDecision=s.kicks===1;
          return pushed.name+' · '+Math.hypot(pushed.x,pushed.y).toFixed(2)+' m/s';
        }
        return seconds(s.hold)+' / 1.00 s';
      }
      case 'result':s.result=x.result;return resultLabel(s.result,t);
      default:throw Error('Missing camera action '+op);
    }
  }

  function* tick(){
    s.path=[];
    for(;;){
      const event=driver.next();
      const value=record(event);
      const flick=event.op==='judge'&&s.pushTick===s.tick;
      yield {line:keys[flick?'kick':event.op],value};
      if(event.op==='result')return true;
      if(event.op==='judge'&&!event.value[1])return false;
    }
  }
  function readout(){
    const result=s.result;
    const outcome=result?[t('Result','结果'),resultLabel(result,t)]:
      [t('Hold','达标'),Math.round(s.hold*1000)+' ms'];
    return [[t('Frames','取图'),s.reads],[t('Gap L / R','左 / 右爪距'),gap().join(' / ')+' mm'],outcome];
  }
  function detail(){
    const shot=driver.shot();
    const fresh=shot&&shot.serial!==shown;
    if(fresh)shown=shot.serial;
    return {camera4999:{...s,shot:fresh?shot:undefined}};
  }
  return {model:m,data:d,visual,mj:renderer,camera,dt:.02,source,raw,lines,guide,language:'Python',
    tick,reset,detail,readout,time:()=>seconds(now()),result:()=>s.result,checkpoint:()=>s.atDecision,
    dispose:app.dispose};
}

export async function load({mj,zh=false,options={},signal}){
  const {task='letters_push',layout=500}=options;
  const app=await prepare(mj,task,signal);
  return simulation(app,{task,layout},(en,cn)=>zh?cn:en);
}
