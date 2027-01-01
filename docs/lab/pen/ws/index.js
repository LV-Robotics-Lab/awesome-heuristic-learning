import {entered,invoke,nested} from '../../calls.js';
import {verified} from '../../upstream.js';
import {solver,world} from '../../vendor/mj315/index.js?v=contacts';
import {camera,observe,penAxis,sceneBytes} from '../index.js?v=reach22';
import {plant,targetCodes} from '../inputs.js?v=dex';
import {settings,example} from './options.js';
import {controller,inputs} from './source.js';
import {describe} from './guide.js';

const tau=2*Math.PI, steps=12000;
const fixed=(x,n=3)=>x.toFixed(n),sec=k=>fixed(k*.005)+' s';
const pack=String.fromCodePoint(...targetCodes),weights=targetCodes.map(c=>(c+26)%226-127);
function* event(op){yield op}

// Identify rows for inspection only. No decoded value below drives the hand.
function identifyPhase(commands){
  const labels=Array.from({length:48},(_,tick)=>{
    for(let p=0;p<8;p++){
      let j=0;
      for(;j<22&&commands[tick*22+j]===.014*weights[j*8+p];j++);
      if(j===22)return p;
    }
    throw Error('Unknown reference target');
  });
  for(let k=0;k<48;k++)if(labels.every((p,i)=>p===Math.floor((k+i)%48/6)))return k;
  throw Error('Unknown reference phase');
}

function keyframes(tables){
  const keys={};
  for(const [table,rows] of Object.entries(tables.rows||{})){
    const a=keys[table]=[];
    rows.forEach(([n],i)=>{
      for(let k=0;k<n;k++)a.push(i);
    });
  }
  return keys;
}

function label(meta,expanded,s,tick,base){
  if(base){
    const index=Math.floor((s.phase+tick)%48/6);
    return {table:'365b',index,line:1,short:'P'+(index+1)};
  }
  let table,index,tag;
  if(s.adjust&&tick>=56&&tick<72){
    table=s.adjust;index=expanded[table][tick-56];tag=table==='RECENTER'?'R':'T';
  }else if(tick<s.prefix){
    table=meta.names[s.group];tag='C';
    index=s.group>=13&&tick<36?s.stage[tick]:expanded[table][tick];
  }else{
    table='HALF_TURN';tag='H';
    index=expanded[table][(tick-s.prefix+s.phase)%expanded[table].length];
  }
  return {table,index,line:meta.lines[table][index],short:tag+(index+1)};
}

// Five measured poses for each crossing, in the same order as the oracle.
// The +x cap is ivory in the shared viewer (local cylinder −z). This
// projection is for the inspector only, never read by the policy or score.
function capSamples(track,events){
  return events.map(row=>row.slice(1,6).map(k=>{
    const p=track.subarray(7*k,7*k+7),[cx,cy,,w,x,y,z]=p;
    const dx=.115*(1-2*(y*y+z*z)),dy=.115*2*(x*y+w*z);
    return [cx+dx,cy+dy,cx-dx,cy-dy];
  }));
}

function simulation(mj,program,lookup,cfg,t){
  const {model:m,data:d}=mj;
  if(m.nq!==29||m.nv!==28||m.nu!==44||m.ngeom!==49||m.opt.timestep!==.005)throw Error('Wrong Dex5-S model');
  const [radius,half]=m.geom_size.slice(144,146);
  if(Math.abs(radius-.008)>1e-9)throw Error('Expected a 16 mm pen');
  const initialFriction=m.dof_frictionloss.slice(0,22);
  const {lines,guide,keys,spans}=describe(cfg,program,t);
  const expanded=keyframes(program.tables);
  const track=new Float64Array((steps+1)*7);
  let sample,eye,s,stream,commands,pose,row,score,diag,floor,touch,warning,prior,net,
    substep,measured,tickIndex,applied,valid,windows;
  const turns=()=>warning?0:Math.abs(net)/tau;
  const vec=(a,n=3)=>a.map(x=>fixed(x,n)).join(' ');
  const yn=b=>b?t('yes','是'):t('no','否');
  const mask=b=>b?t('write','写入'):t('empty','空掩码');
  const group=()=>s.group==null?'—':'#'+s.group;
  function reset(seed=example){
    stream?.return();stream=null;
    sample=lookup(Number(seed));
    mj.mj_resetData(m,d);m.dof_frictionloss.set(initialFriction);
    d.qpos.fill(0,0,22);d.qpos.set(sample.q,22);mj.mj_forward(m,d);
    prior=penAxis(d.qpos);
    track.set(d.qpos.subarray(22),0);
    eye=commands=pose=row=score=diag=floor=touch=applied=null;
    warning=valid=false;
    tickIndex=substep=measured=net=0;
    windows=new Array(12).fill(0);
    s={seed:Number(seed),base:cfg.base,readings:0,line:0,span:[0,0],key:'ready',
       phase:null,mode:'release',changes:[],adjust:null,ready:false};
  }
  function stop(key,text,hold=0){
    const line=keys[key],span=spans[line];
    if(!span)throw Error('Unmapped controller operation '+key);
    s.key=String(key);s.line=span[1];s.span=span;
    return {line,value:(s.line?'L'+s.line+' · ':'')+text,hold};
  }
  function apply({line:n,data:x,rows}){
    if(n===1||n===463){
      commands=rows;
      if(commands.length!==(cfg.base?48:3000)*22)throw Error('Invalid target count');
      s.ready=true;
      if(cfg.base)s.phase=invoke('identifyPhase',()=>identifyPhase(commands));
      return stop(n,x.join(' × ')+(cfg.base?t(' · tick ',' · 起拍 ')+s.phase:''),.2);
    }
    if(n===0){
      s.input=x;
      return stop(n,vec(x),.08);
    }
    if(n>=365&&n<=371){
      const name=['dx','dy','angle','local','x','y','height'][n-365];
      s[name]=x[0];
      if(n===371)s.center=[s.x,s.y,s.height];
      return stop(n,n===368?vec(x[0],4):n===367?fixed(x[0],2)+'°':fixed(x[0],5),.04);
    }
    if(n===374){s.group=x[0];s.changes.push([n,s.group]);return stop(n,group(),.1)}
    if(n===375||n===390)return stop(n,yn(x[0]),.018);
    if(n>=376&&n<=424){
      s.hit=x[1];s.group=x[0];
      if(s.hit)s.changes.push([n,s.group]);
      return stop(n,mask(s.hit)+' · '+group(),s.hit?.09:.008);
    }
    switch(n){
      case 426:return stop(n,x+t(' slots',' 组'),.025);
      case 427:case 428:return stop(n,x.join(' × '),.035);
      case 433:
        if(x[3]){s.prefix=x[1];s.phase=x[2]}
        return stop(n,'#'+x[0]+' · '+x[1]+' + '+x[2]+' → '+mask(x[3]),x[3]?.14:.008);
      case 438:s.flight=x[0];return stop(n,s.flight+' × 20 ms',.07);
      case 439:return stop(n,x[0][0]+' … '+x[0].at(-1),.04);
      case 440:s.stage=x[0];return stop(n,s.stage.join(''),.06);
      case 442:s.timed=x[0];return stop(n,yn(s.timed),.04);
      case 443:return stop(n,x.length?x[0][0]+' … '+x[0].at(-1):'∅',.012);
      case 444:s.stage=x[1];return stop(n,mask(x[0])+' · '+s.stage.join(''),x[0]?.09:.012);
      case 448:
        if(x[1])s.retimed=true;
        return stop(n,'#'+x[0]+' · '+mask(x[1]),x[1]?.14:.008);
      case 450:s.slope=x[0];return stop(n,fixed(s.slope,5),.02);
      case 451:s.signs=x[0];return stop(n,String(s.signs),.02);
      case 453:s.features=x[0];return stop(n,vec(s.features),.05);
      case 454:s.offset=x[0];return stop(n,fixed(s.offset,3)+' mm',.1);
      case 457:case 458:case 459:
        s.threshold=x[0];return stop(n,(n===457?'':mask(x[1])+' · ')+s.threshold+' mm',.03);
      case 460:case 462:{
        const name=n===460?'RECENTER':'TRANSFER';
        if(x)s.adjust=name;
        return stop(n,mask(x)+' · '+name,x?.15:.08);
      }
      case 461:return stop(n,yn(x[0]),.035);
      default:throw Error('Unexpected program line '+n);
    }
  }
  function write(index){
    for(let j=0;j<22;j++)d.ctrl[2*j]=commands[index*22+j];
    row=Array.from({length:22},(_,j)=>d.ctrl[2*j]);
  }
  function advance(){
    for(let j=0;j<22;j++){
      const ratio=d.qvel[j]/plant.speed;
      m.dof_frictionloss[j]=plant.kinetic[j]+plant.span[j]*mj.decay(-ratio*ratio);
    }
    invoke('mj_step',()=>mj.mj_step(m,d));
    substep++;warning=!!mj.warning();
    track.set(d.qpos.subarray(22),7*substep);
  }
  function measure(){
    measured=substep;
    if(!touch&&mj.contact(48))touch=substep;
    if(floor)return;
    const axis=penAxis(d.qpos),[x,y,z]=axis;
    const bottom=d.qpos[24]-radius*Math.sqrt(Math.max(0,1-z*z))-half*Math.abs(z);
    if(!Number.isFinite(bottom)){warning=true;return}
    if(bottom<=0){floor=substep;return}
    const cross=prior[0]*y-prior[1]*x;
    net+=cross;
    // Display only. For adjacent valid samples, the azimuth increment contributes
    // to the same 5 s window as the full Python check. It never drives a joint.
    const dot=prior[0]*x+prior[1]*y;
    const good=substep>=200&&Math.hypot(x,y)>=.70&&dot+prior[2]*z>.96;
    if(good&&valid)windows[Math.floor((substep-1)/1000)]+=Math.atan2(cross,dot)/tau;
    valid=good;prior=axis;
  }
  function verdict(){
    const why=warning?'warning':floor?'floor':!touch?'no-contact':turns()<10?'turns':'pass';
    return {passed:why==='pass',turns:turns(),reason:why,floor,touched:!!touch,contact:touch,steps:substep};
  }
  function* tick(){
    if(score)return true;
    if(!eye){
      eye=invoke('observe',()=>observe(d,sample));
      s.mode='planning';s.readings=1;
      yield stop('eye',vec(eye),.22);
      stream=program.run(eye);
    }
    if(stream){
      for(;;){
        const next=stream.next();
        if(next.done){stream=null;break}
        const x=next.value;
        for(const name of x.calls)entered(name);
        const op=apply(x);
        yield* nested(x.owner,event(op));
        // Keep a history packet small enough to inspect at normal speed.
        if([371,395,424,428,444,454,463,1].includes(x.line))return false;
      }
    }
    if(!commands||Math.round(d.time/.02)!==tickIndex)throw Error('Unexpected command clock');
    s.mode='physics';
    const index=cfg.base?tickIndex%48:tickIndex;
    yield stop('index',tickIndex+' → '+index);
    invoke('ctrl.set',()=>write(index));
    applied=tickIndex;pose=label(program.tables,expanded,s,tickIndex,cfg.base);
    yield stop('write',pose.short+' · q₀ '+fixed(row[0],4)+' rad');
    for(let j=0;j<4;j++){
      invoke('advance',advance);
      yield stop('advance',sec(substep)+' · '+(j+1)+'/4');
      if(warning)break;
      invoke('measure',measure);
      yield stop('measure',floor?t('Floor ','触地 ')+sec(floor):touch?
        t('Touch ','触手 ')+sec(touch)+' · '+fixed(turns()):t('Falling','下落'),.005);
      if(warning)break;
    }
    tickIndex++;
    if(!warning&&substep<steps)return false;
    s.mode='formal';score=invoke('verdict',verdict);
    yield stop('judge',(score.passed?'✓ ':'× ')+fixed(score.turns,5)+t(' turns',' 圈'),.16);
    if(score.passed){
      s.mode='checking';
      diag=program.check(track);
      for(const path of diag.calls)entered(path);
      diag.samples=invoke('capSamples',()=>capSamples(track,diag.events));
      if(Math.abs(diag.formal_turns-score.turns)>1e-7)throw Error('Formal score and audit disagree');
      const op=stop('audit',diag.verified_turns+' / '+diag.whole_crossings+' · '+
        t('last ','末段 ')+fixed(Math.abs(diag.final_5s_sweep),4),.24);
      yield* nested('analyze',event(op));
      diag.passed=diag.continuous_turns&&diag.verified_turns>=10;
      s.mode='done';
      yield stop('gate',(diag.passed?'✓ ':'× ')+t('verified ','整圈 ')+diag.verified_turns+
        ' · '+t('continuous ','持续 ')+yn(diag.continuous_turns),.02);
    }else s.mode='done';
    return true;
  }
  function readout(){
    if(s.mode==='release'||s.mode==='planning')return [
      [t('Readings','观测'),String(s.readings)],
      cfg.base?[t('Start','起拍'),s.phase??'—']:[t('Angle','取向'),s.angle==null?'—':fixed(s.angle,1)+'°'],
      cfg.base?[t('Poses','手势'),'8']:[t('Grip','组号'),group()]
    ];
    if(score)return [[t('Score','原判'),(score.passed?'✓ ':'× ')+fixed(score.turns,2)],
      [t('Full turns','整圈'),diag?.verified_turns??'—'],
      [t('Extra test','追加检查'),diag?.passed==null?'—':diag.passed?t('Pass','通过'):t('Fail','未通过')]];
    return [[t('Turns','有效圈数'),fixed(turns(),2)],[t('Pose','手势'),pose?.short||'—'],
      [floor?t('Floor','触地'):t('Touch','触手'),floor||touch?sec(floor||touch):'—']];
  }
  function detail(){
    return {whole:{...s,pose,row,substep,measured,applied,score,diag,touch,floor,windows,turns:turns(),
      actual:Array.from(d.qpos.subarray(0,22)),pen:Array.from(d.qpos.subarray(22))}};
  }
  const task={mj,model:m,data:d,camera,dt:.02,paceByEvent:true,raw:program.raw,source:cfg.source,guide,
    lines,language:'Python',tick,reset,detail,readout,fixPhase(){},checkpoint:()=>measured>=11000||!!score,
    time:()=>sec(substep),getObservation:()=>eye,startTick:()=>cfg.base?s.phase:null,poseIndex:()=>pose?.index??null,
    packed:cfg.base?pack:undefined,weights:cfg.base?weights:undefined,
    audit:()=>({s,eye,track,commands,score,diag,windows,substep,measured,pose,applied,row,floor,touch}),
    direct:()=>program.direct(),destroy(){stream?.return();program.close();m.delete()}};
  reset();
  return task;
}

export async function load({options,signal,zh=false,accelerate=true}){
  const cfg=settings(options?.grip||'whole');
  const [physics,bytes,program,lookup]=await Promise.all([
    solver(signal,accelerate),sceneBytes(signal,false),controller(cfg,signal),inputs(signal),
    verified(new Float64Array([...plant.kinetic,...plant.span,plant.speed]).buffer,
      '152938ce030f3587dcef738c664283a6696f048f389dc12801920af0cdeb6f9b')
  ]);
  signal.throwIfAborted();
  return simulation(world(physics,bytes),program,lookup,cfg,(en,cn)=>zh?cn:en);
}
