// PEARL Φ7. The Python players and their JSON payloads are bundled verbatim.
// This file implements play() and the 60 second evaluator in the browser.
import {solver,world} from '../../vendor/mj315/index.js?v=contacts';
import {camera,observe,penAxis,sceneBytes} from '../index.js?v=pearl1';
import {plant} from '../inputs.js?v=dex';
import {invoke,nested} from '../../calls.js';
import {verified} from '../../upstream.js';
import {makeGuide} from './guide.js';
import {parse,steps,firstSeed,release} from './options.js';

const round=x=>{
  const n=Math.floor(x);
  return x-n===.5?(n%2?n+1:n):Math.round(x);
};
const mod=(x,p)=>((x%p)+p)%p;

async function read(path,signal,digest){
  const response=await fetch(new URL(path,import.meta.url),{signal});
  if(!response.ok)throw Error(path+' · HTTP '+response.status);
  const bytes=await response.arrayBuffer();
  return new TextDecoder().decode(digest?await verified(bytes,digest):bytes);
}

function* phase(eye,P){
  const [y,z]=eye.slice(1,3).map(t=>invoke('Math.atanh',()=>Math.atanh(4*t))/4);
  yield {line:1,value:y.toFixed(4)+', '+z.toFixed(4)+' m'};
  const height=.09455411-.17364818*y+.98480775*z;
  yield {line:2,value:(height*1000).toFixed(1)+' mm'};
  const theta=invoke('Math.atan2',()=>Math.atan2(eye[3],-.98480775*eye[4]-.17364818*eye[5]));
  yield {line:3,value:theta.toFixed(4)+' rad'};
  const flight=50*invoke('Math.sqrt',()=>Math.sqrt(2*Math.max(0,height-.145)/9.81));
  yield {line:4,value:flight.toFixed(3)+' ticks'};
  const p=-theta*P/Math.PI-flight;
  yield {line:5,value:p.toFixed(3)};
  return p;
}

function calibration(eye,P){
  const gen=phase(eye,P);
  let r;
  do{r=gen.next()}while(!r.done);
  return r.value;
}

function decode(table,a){
  const loop=[];
  for(let i=0;i<48;i++){
    const start=Math.floor(mod(a+i,48)/6);
    loop.push(Array.from({length:22},(_,j)=>((table.charCodeAt(start+8*j)+26)%226-127)*.014));
  }
  return loop;
}
const repeatRows=(rows,laps)=>Array.from({length:50*laps},(_,i)=>rows[Math.floor(i%50/5)]);

function* play(eye,cfg,player,zero,plan){
  const P=cfg.period;
  if(cfg.name==='365b'){
    const v=invoke('complex power',()=>{
      const angle=invoke('Math.atan2',()=>Math.atan2(eye[4],eye[3]));
      const norm=invoke('Math.hypot',()=>Math.hypot(eye[3],eye[4]));
      return norm**1e-6*invoke('Math.sin',()=>Math.sin(angle*1e-6));
    });
    yield {line:1,value:v.toExponential(6)+' i'};
    const a=-15278875*v-139.94*eye[2]+18.299;
    plan.shift=mod(Math.floor(a),48);
    yield {line:2,value:a.toFixed(4)+' → '+plan.shift};
    plan.loop=invoke('decode',()=>decode(player,a));
    yield {line:3,value:'48 × 22'};
    return;
  }
  const p=yield* nested('phase',phase(eye,P));
  plan.shift=invoke('mod',()=>mod(invoke('round',()=>round(p-zero)),P));
  yield {line:6,value:(p-zero).toFixed(3)+' → '+plan.shift};
  if(cfg.name==='handoff'){
    plan.intro=invoke('repeat_rows',()=>repeatRows(player.entry,player.laps)).slice(plan.shift);
    yield {line:7,value:plan.intro.length+' × 22'};
    plan.loop=invoke('repeat_rows',()=>repeatRows(player.cycle,1));
    yield {line:8,value:'50 × 22'};
  }else{
    plan.intro=invoke('intro.slice',()=>player.intro.slice(plan.shift));
    plan.loop=player.loop;
    yield {line:7,value:plan.intro.length+' + '+plan.loop.length+' ticks'};
  }
}

export async function load({zh=false,options,seed,signal,accelerate=true}){
  const cfg=parse(options.grip);
  if(!cfg)throw Error('Unknown PEARL policy');
  const [engine,bytes,text]=await Promise.all([
    solver(signal,accelerate),sceneBytes(signal,cfg.wide),read('inputs.json',signal)
  ]);
  const book=JSON.parse(text);
  const keys=[cfg.name+'.py'];
  if(cfg.name!=='365b')keys.push(cfg.name+'.json');
  if(cfg.arm!=='base')keys.push('policy.py');
  keys.push('eval.py');
  const sources=await Promise.all(keys.map(async name=>{
    const {path,size,sha256,upstream}=book.files[name];
    const source=book.origin+upstream;
    return {name,size,text:await read(path,signal,sha256),source};
  }));
  const player=cfg.name==='365b'?sources[0].text.split("'")[1]:JSON.parse(sources[1].text);
  const zero=cfg.name==='365b'?0:cfg.name==='handoff'?-player.offset:calibration(player.eye,cfg.period);
  if(cfg.name==='365b'&&player.length!==176||
     cfg.name==='handoff'&&player.laps!==2||
     cfg.arm!=='base'&&(player.period!==cfg.period||player.intro.length!==2*cfg.period||player.loop.length!==cfg.period))
    throw Error('Unexpected PEARL file');
  const meta={sources,zero,bytes:sources.slice(0,-1).reduce((n,r)=>n+r.size,0)};
  const mj=world(engine,bytes),{model:m,data:d}=mj;
  const fixed=m.dof_frictionloss.slice(0,22),{kinetic,span,speed}=plant;
  const radius=m.geom_size[144],half=m.geom_size[145];
  if(m.nq!==29||m.nu!==44||m.ngeom!==49||m.opt.timestep!==.005||
     Math.abs(radius-(cfg.wide?.0088:.008))>1e-9)throw Error('Incompatible Dex5-S scene');
  const t=(en,cn)=>zh?cn:en;
  const lines=steps(cfg),at=lines.length-10;
  let count,drop,eye,plan,prior,sum,touched,floorAt,warning,passed,row,target;
  const turns=()=>warning?0:Math.abs(sum)/(2*Math.PI);
  function reset(n=seed){
    drop=book.drops[release(n)-firstSeed];
    m.dof_frictionloss.set(fixed);
    mj.mj_resetData(m,d);
    d.qpos.fill(0,0,22);
    d.qpos.set(drop.q,22);
    mj.mj_forward(m,d);
    prior=penAxis(d.qpos);
    plan={shift:null,intro:[],loop:[]};
    count=sum=0;
    touched=warning=false;
    row=eye=target=floorAt=passed=null;
  }
  function friction(){
    for(let k=0;k<22;k++)
      m.dof_frictionloss[k]=kinetic[k]+span[k]*mj.decay(-((d.qvel[k]/speed)**2));
  }
  function record(){
    const axis=invoke('penAxis',()=>penAxis(d.qpos));
    const [x,y,z]=axis;
    const bottom=d.qpos[24]-radius*Math.sqrt(Math.max(0,1-z*z))-half*Math.abs(z);
    warning=Boolean(mj.warning())||!Number.isFinite(bottom);
    if(!touched)touched=Boolean(invoke('mj_contact',()=>mj.contact(48)));
    if(floorAt===null){
      if(bottom<=0)floorAt=d.time;
      else sum+=prior[0]*y-prior[1]*x;
    }
    prior=axis;
    return bottom;
  }
  function* advance(){
    for(let n=0;n<4;n++){
      yield {line:at+5,value:'j = '+n};
      invoke('set_friction',friction);
      yield {line:at+6,value:'f₀ '+m.dof_frictionloss[0].toFixed(5)+' N·m'};
      invoke('mj_step',()=>mj.mj_step(m,d));
      yield {line:at+7,value:d.time.toFixed(3)+' s'};
      const h=invoke('record_contact_and_pose',record);
      yield {line:at+8,value:(h*1000).toFixed(2)+' mm · '+turns().toFixed(3)};
      if(warning)break;
    }
  }
  function* tick(){
    if(count===0){
      eye=invoke('observe',()=>observe(d,drop));
      yield {line:0,value:'eye[2] = '+eye[2].toFixed(5)};
      yield* nested('play',play(eye,cfg,player,zero,plan));
    }
    const enter=count<plan.intro.length;
    yield {line:at,value:count+' < '+plan.intro.length+' → '+(enter?'True':'False')};
    if(enter){
      row=count+plan.shift;
      target=plan.intro[count];
      yield {line:at+1,value:'intro['+count+']'};
    }else{
      yield {line:at+2,value:'tick '+count};
      row=(count-plan.intro.length)%plan.loop.length;
      target=plan.loop[row];
      yield {line:at+3,value:'loop['+row+']'};
    }
    for(let k=0;k<22;k++)d.ctrl[k*2]=target[k];
    yield {line:at+4,value:'q₀ '+target[0].toFixed(4)+' rad'};
    yield* nested('substeps',advance());
    count++;
    if(count===3000||warning){
      passed=invoke('score',()=>!warning&&touched&&floorAt===null&&turns()>=10);
      yield {line:at+9,value:result()};
      return true;
    }
    return false;
  }
  function result(){
    if(warning)return t('Solver warning','求解器异常');
    if(floorAt!==null)return t('Floor at ','落地于 ')+floorAt.toFixed(3)+' s';
    return passed?t('Pass','通过'):t('Fail','未通过');
  }
  function readout(){
    return [[t('Net turns','净转数'),turns().toFixed(2)],
      [t('Offset','偏移'),plan.shift??'—'],
      passed!==null||floorAt!==null?[t('Result','结果'),result()]:
        [t('Contact','已触笔'),touched?t('Yes','是'):t('No','否')]];
  }
  const details=()=>({seed:drop.seed,count,offset:plan.shift,enter:target&&plan.intro.includes(target),
    intro:plan.intro.length,period:cfg.period,target,row,touched,turns:turns(),floorAt,passed});
  reset();
  return {mj,model:m,data:d,camera,dt:.02,lines,raw:sources[0].text,guide:{...makeGuide(cfg,t,zero),...meta},source:sources[0].source,reset,tick,readout,
    fixPhase(){},detail:()=>({pearl:details()}),
    sample:()=>({eye,plan,...details()})};
}
