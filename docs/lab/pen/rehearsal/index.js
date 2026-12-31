import {entered,invoke,nested} from '../../calls.js';
import {solver,world} from '../../vendor/mj315/index.js?v=contacts';
import {camera,observe,penAxis,sceneBytes} from '../index.js?v=traffic1';
import {plant,targetCodes} from '../inputs.js?v=dex';
import {settings,label,first} from './options.js';
import {prepare,inputs} from './source.js';
import {describe} from './guide.js';

const fixed=(x,n=3)=>x.toFixed(n);
const xyz=a=>a.slice(0,3).map(x=>fixed(1000*x,1)).join(' ')+' mm';
const clock=n=>fixed(.005*n)+' s';
const tau=2*Math.PI;
const packed=String.fromCodePoint(...targetCodes);
const weights=targetCodes.map(n=>(n+26)%226-127);
const poses=Array.from({length:8},(_,p)=>Array.from({length:22},(_,j)=>.014*weights[8*j+p]));

// Identify the actual row returned by the interpreter. This label never drives a motor.
function poseNumber(row){
  for(const p of [1,.78,1.16]){
    const index=poses.findIndex(pose=>pose.every((x,i)=>x*p===row[i]));
    if(index>=0)return index;
  }
  throw Error('Unknown submitted command');
}
function phaseIndex(rows){
  if(rows.length!==48)throw Error('Expected the 365 B loop');
  const order=rows.map(poseNumber);
  for(let i=0;i<48;i++)if(order.every((p,j)=>p===Math.floor((i+j)%48/6)))return i;
  throw Error('Invalid eight-pose order');
}
function reason(ok,total,x,y,z){
  if(ok)return 'ok';
  return z<.10?'drop':!(total < -1.27)?'spin':!(Math.abs(y)<.045)?'y':
    !(Math.abs(x+.105)<.047)?'x':'z';
}
function* frame(op){yield op}

function simulation(main,trial,program,lookup,cfg,t){
  const {model:m,data:d}=main;
  const {lines,guide,keys:K,source}=describe(cfg,program,t);
  const staticFriction=m.dof_frictionloss.slice(0,22);
  const [radius,half]=m.geom_size.slice(3*48,3*48+2);
  if(m.nq!==29||m.nv!==28||m.nu!==44||m.ngeom!==49||m.opt.timestep!==.005||
    Math.abs(radius-.008)>1e-9)throw Error('Expected the 16 mm Dex5-S model');

  let sample,eye,programRun,state,rows,preview,hand,tickIndex,substep,ground,touched,
    previous,net,score,warning,applied,row,pose,caseIndex,tests;
  const turns=()=>Math.abs(net)/tau;
  const target=()=>row?row[0].toFixed(4)+' rad':'—';
  function display(other){
    preview=other;
    hand=preview?trial.data:d;
    task.poseChanged=true;
  }
  function reset(seed=first){
    programRun?.return();programRun=null;
    sample=lookup(Number(seed));
    main.mj_resetData(m,d);m.dof_frictionloss.set(staticFriction);
    d.qpos.fill(0,0,22);d.qpos.set(sample.q,22);
    main.mj_forward(m,d);
    previous=penAxis(d.qpos);
    eye=rows=score=touched=ground=applied=pose=row=null;
    net=tickIndex=substep=0;warning=false;
    caseIndex=-1;tests=[];
    state={seed:Number(seed),preview:false,line:0,observations:0,phase:null,choice:null,
      attempts:[],matrix:Array.from({length:11},()=>[]),count:0,stage:'release',
      candidate:null,best:null,cases:null,misses:null,frame:0,version:program.version};
    display(false);
  }
  function stop(key,value,hold=0){
    const line=K[key],at=source[line];
    state.line=at||0;state.key=key;
    return {line,value:at?'L'+at+' · '+value:String(value),hold};
  }
  function write(q){
    for(let j=0;j<22;j++)d.ctrl[2*j]=q[j];
  }
  function readCommand(data){
    row=Array.from({length:22},(_,j)=>data.ctrl[j*2]);
    pose=poseNumber(row);
  }
  function apply(event){
    const {data:x,key}=event;
    switch(key){
      case 'loop':{
        const phase=phaseIndex(x);
        if(state.phase!=null&&state.phase!==phase)throw Error('Base controller changed');
        state.phase=phase;
        return stop(key,phase+' / 48 · 48 × 22',.04);
      }
      case 'shift':case 'hold':case 'scale':
        return stop(key,String(x[0])+' → '+x[1]+' × 22 · '+fixed(x[2])+' rad',.012);
      case 'palm':
        if(preview){display(false);row=null;pose=null}
        return stop(key,xyz(x));
      case 'inverse':
        state.inverse=x;
        return stop(key,xyz(x));
      case 'center':
        state.center=x;
        return stop(key,xyz(x),.042);
      case 'height':
        state.h=x;
        return stop(key,'h = '+x);
      case 'offset':return stop(key,xyz(x),.014);
      case 'cases':
        state.cases=x;state.stage='testing';
        return stop(key,'7 × 5 · '+xyz(x[0]),.07);
      case 'candidate':
        if(preview){display(false);row=null;pose=null}
        state.candidate=x[0];state.attempts.push(x[0]);state.misses=0;
        caseIndex=-1;
        return stop(key,'#'+x[0]+' '+label(x[0],t)+' · '+x[1]+' × 22',.04);
      case 'guess':
        display(true);row=null;pose=null;
        state.case=++caseIndex;state.guess=x;state.frame=0;state.spin=0;
        state.test=null;
        return stop(key,(caseIndex+1)+'/7 · '+xyz(x),.023);
      case 'cmd':
        readCommand(hand);
        return stop(key,Math.round(x*50)+' · q₀ '+target());
      case 'step':
        state.frame=Math.round(x*50);
        return stop(key,state.frame+'/52 · '+fixed(x)+' s');
      case 'sum':
        state.spin=x;
        return stop(key,fixed(x,4),.003);
      case 'low':case 'short':{
        const [ok,total,a,b,c]=key==='low'?[false,...x]:x;
        const why=reason(ok,total,a,b,c);
        state.test=why;state.spin=total;state.matrix[state.candidate].push(why);
        tests.push([why,state.frame,total,a,b,c]);
        const whyText=why==='spin'?t('spin','旋转'):why==='drop'?t('low','过低'):why;
        return stop(key,(ok?'✓':'× '+whyText)+' · '+fixed(total)+' · '+xyz([a,b,c]),.03);
      }
      case 'miss':
        state.count=x[0];state.misses=x[1];
        return stop(key,'#'+x[0]+' · '+x[1]+' / '+x[2]);
      case 'prune':
        return stop(key,x[0]+' ≥ '+x[1],.05);
      case 'best':
        state.best=x;
        return stop(key,'#'+x[0]+' · '+(7-x[1])+'/7',.05);
      case 'perfect':return stop(key,'#'+x+' · 7/7',.05);
      case 'select':
        state.choice=state.best[0];
        return stop(key,'#'+state.choice+' · '+label(state.choice,t)+' · '+x,.08);
      case 'return':{
        [state.intro,rows]=x;
        if(state.intro!==(cfg.plan?30:0)||rows.length!==state.intro+48||
            !rows.every(r=>r.length===22&&r.every(Number.isFinite)))throw Error('Incorrect policy output');
        if(!cfg.plan)state.phase=phaseIndex(rows);
        state.stage='scoring';row=null;pose=null;display(false);
        state.start=rows.slice(0,8).map(poseNumber);
        return stop(key,state.intro+' + 48 · '+t('poses ','手势 ')+state.start.map(p=>1+p).join(' '),.22);
      }
      default:throw Error('Unmapped Python event '+key);
    }
  }

  function advance(){
    for(let j=0;j<22;j++){
      const ratio=d.qvel[j]/plant.speed;
      m.dof_frictionloss[j]=plant.kinetic[j]+plant.span[j]*main.decay(-ratio*ratio);
    }
    invoke('mj_step',()=>main.mj_step(m,d));substep++;
    warning=!!main.warning();
  }
  function measure(){
    if(!touched&&main.contact(48))touched=substep;
    if(ground)return;
    const axis=penAxis(d.qpos),[x,y,z]=axis;
    const bottom=d.qpos[24]-radius*Math.sqrt(Math.max(0,1-z*z))-half*Math.abs(z);
    if(!Number.isFinite(bottom))warning=true;
    if(bottom<=0)ground=substep;
    else net+=previous[0]*y-previous[1]*x;
    previous=axis;
  }
  function verdict(){
    const reason=warning?'warning':ground?'floor':!touched?'no-contact':turns()<10?'turns':'pass';
    return {passed:reason==='pass',turns:warning?0:turns(),reason,
      floor:ground,touched,steps:substep};
  }
  function* tick(){
    if(score)return true;
    if(!eye){
      eye=invoke('observe',()=>observe(d,sample));
      state.observations++;state.stage=cfg.plan?'planning':'release';
      yield stop('release',eye.map(x=>fixed(x)).join(' '),.22);
      programRun=program.run(eye);
    }
    // Bound the trace packet to one simulated trial. A runner resume never
    // advances the physical clock of the scored hand until play() returns.
    while(programRun){
      const step=programRun.next();
      if(step.done){programRun=null;break}
      const event=step.value;
      for(const name of event.calls)entered(name);
      const op=apply(event);
      if(event.owner)yield* nested(event.owner,frame(op));
      else yield op;
      if(event.key==='miss'||event.key==='return')return false;
    }
    if(!rows||Math.round(d.time/.02)!==tickIndex)throw Error('Incorrect evaluation tick');
    const slot=tickIndex<state.intro?tickIndex:state.intro+(tickIndex-state.intro)%48;
    state.slot=slot;
    yield stop('slot',tickIndex+' → '+slot);
    invoke('ctrl.set',()=>write(rows[slot]));
    applied=slot;readCommand(d);
    yield stop('write','q₀ '+target());
    for(let n=0;n<4;n++){
      invoke('advance',advance);
      yield stop('advance',clock(substep)+' · '+(n+1)+'/4');
      if(warning)break;
      invoke('measure',measure);
      yield stop('measure',ground?t('Floor ','触地 ')+clock(ground):touched?
        t('Touch ','触碰 ')+clock(touched)+' · '+fixed(turns()):t('In air','空中'),n===3?.02:0);
      if(warning)break;
    }
    tickIndex++;
    if(!warning&&substep<12000)return false;
    state.stage='done';score=invoke('verdict',verdict);
    const outcome=score.passed?t('Pass','通过'):warning?t('Unstable','仿真异常'):
      ground?t('Floor ','触地 ')+clock(ground):!touched?t('No contact','未触手'):t('Below 10','不足 10 圈');
    yield stop('judge',outcome+' · '+fixed(score.turns,4)+t(' turns',' 圈'));
    return true;
  }
  function readout(){
    if(preview)return [
      [t('Trial','试算'),'#'+state.candidate+' · '+label(state.candidate,t)],
      [t('Guess','假设'),(caseIndex+1)+' / 7'],
      [t('Spin sum','旋转累加'),fixed(state.spin,2)+' '+(state.test?(state.test==='ok'?'✓':'×'):'')]
    ];
    if(!rows)return [
      [t('Readings','观测'),String(state.observations)],
      [t('Start tick','起始拍'),state.phase??'—'],
      [t('Pen','笔径'),'16 mm']
    ];
    const outcome=warning?t('Warning','异常'):ground?t('Drop ','落地 ')+clock(ground):
      score?(score.passed?t('Pass','通过'):t('Fail','未通过')):touched?clock(touched):'—';
    return [[t('Turns','有效圈数'),fixed(turns(),2)],
      [t('Pose','手势'),pose==null?'—':(pose+1)+' / 8'],
      [score||ground?t('Result','结果'):t('First touch','首次接触'),outcome]];
  }
  function detail(){
    return {rehearsal:{...state,preview,substep,score,ground,touched,row,applied,pose,
      tests,actual:Array.from(hand.qpos.subarray(0,22)),position:Array.from(hand.qpos.subarray(22,25))}};
  }
  const task={mj:main,model:m,get data(){return hand},camera,dt:.02,paceByEvent:true,
    raw:program.raw,language:'Python',source:cfg.source,guide,lines,packed,weights,
    tick,reset,detail,readout,poseChanged:false,fixPhase(){},getObservation:()=>eye,
    startTick:()=>state.phase,poseIndex:()=>pose,checkpoint:()=>cfg.plan?!!rows:!!touched||!!ground,
    time:()=>preview?fixed(hand.time)+' s':clock(substep),
    audit:()=>({tests,rows,state,score,eye,positions:d.qpos.slice(22),time:d.time,pose:hand.qpos.slice(22)}),
    destroy(){programRun?.return();program.close();trial?.model.delete();m.delete()}
  };
  reset();
  return task;
}

export async function load({zh=false,signal,options,accelerate=true}){
  const cfg=settings(options?.grip||'rehearse');
  const [bytes,physics,forecast,adapter,lookup]=await Promise.all([
    sceneBytes(signal,false),solver(signal,accelerate),cfg.plan?solver(signal,accelerate):null,
    prepare(signal,cfg.plan),inputs(signal)]);
  signal.throwIfAborted();
  const main=world(physics,bytes),trial=cfg.plan?world(forecast,bytes):null;
  const program=adapter.attach(trial,bytes);
  return simulation(main,trial,program,lookup,cfg,(en,cn)=>zh?cn:en);
}
