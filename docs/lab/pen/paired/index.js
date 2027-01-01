import {entered,invoke,nested} from '../../calls.js';
import {verified} from '../../upstream.js';
import {solver,world} from '../../vendor/mj315/index.js?v=contacts';
import {camera,observe,penAxis,sceneBytes} from '../index.js?v=reach22';
import {plant} from '../inputs.js?v=dex';
import {config} from './options.js';
import {controller,starts} from './source.js';
import {describe} from './guide.js';

const cycle=48, second=200, minute=60*second, hour=3600*second;
const tau=2*Math.PI, mod=i=>(i%cycle+cycle)%cycle;
const digits=(x,n=3)=>x.toFixed(n),seconds=k=>digits(k/second)+' s';
const pos=(a,n)=>a.map(x=>digits(x,n)).join(' ');
function* event(op){yield op}

// These are annotations on actual output rows. The full precision angles
// written to d.ctrl always come directly from play, edit, plan or Noesis.
function labels(a,values){
  return Array.from({length:a.length/22},(_,i)=>{
    for(let p=0;p<8;p++){
      let j=0;
      while(j<22&&a[22*i+j]===.014*values[j*8+p])j++;
      if(j===22)return p;
    }
    throw Error('Unexpected hand pose');
  });
}
function identify(order){
  for(let i=0;i<cycle;i++)if(order.every((x,k)=>x===Math.floor((k+i)%cycle/6)))return i;
  throw Error('No matching phase');
}

function simulation(mj,program,lookup,cfg,t){
  const {data:d,model:m}=mj;
  if(m.nq!==29||m.nv!==28||m.nu!==44||m.ngeom!==49||m.opt.timestep!==.005)
    throw Error('Wrong Dex5-S model');
  const [radius,half]=m.geom_size.slice(144,146);
  if(Math.abs(radius-(cfg.wide?.0088:.008))>1e-9)throw Error('Wrong pen radius');
  const initial=m.dof_frictionloss.slice(0,22);
  const weights=Array.from(program.codes,c=>(c+26)%226-127);
  const {lines,guide,keys,spans,primary}=describe(cfg,program,t);
  const prefix=new Float64Array(2201*7),axes=new Float64Array((minute+1)*3);
  // Keep just one post-switch block of the long run and the final 10 s
  // before the optional measurement at 3,600 s from release.
  const block=cfg.hour?new Float64Array(2001*3):null;
  const ending=cfg.hour?new Float64Array(2001*3):null;
  const trail=[];
  const capture=new Set([0,200,2000,2200,6000,minute,120000,hour]);
  let sample,eye,stream,reference,candidate,commands,order,idx,joint,actual,previous,frames;
  let count,steps,measured,limit,net,warning,touch,floor,s,score,minuteResult,full,window,low;
  const turns=()=>warning?0:Math.abs(net)/tau;
  const hash=values=>invoke('adapter.signature',()=>program.signature(values));
  const enabled=b=>b?t('yes','是'):t('no','否');

  function reset(seed=cfg.first){
    stream?.return();
    stream=eye=commands=candidate=reference=order=idx=joint=actual=null;
    count=steps=measured=net=0;
    limit=minute;warning=false;touch=floor=score=minuteResult=full=low=null;
    window={n:0,min:null,net:0,last:null,bad:null};
    sample=lookup(Number(seed));
    mj.mj_resetData(m,d);m.dof_frictionloss.set(initial);
    d.qpos.fill(0,0,22);d.qpos.set(sample.q,22);mj.mj_forward(m,d);
    previous=penAxis(d.qpos);
    trail.length=0;trail.push(previous);
    frames={0:Array.from(d.qpos.subarray(22))};
    prefix.set(frames[0]);axes.set(previous);
    s={grip:cfg.grip,seed:Number(seed),key:'ready',mode:'release',span:null,ready:false,readings:0,
      ref:null,predicted:null,phase:null,edit:null,cut:null,split:0,first:null,check:null,
      loop:null,baseline:null,refLoop:null,mask:null,vm:null,changed:null,applied:null};
  }
  function stop(key,text,hold=0){
    const line=keys[key];
    if(!Number.isInteger(line))throw Error('Missing stop '+key);
    s.key=String(key);s.span=spans[line];
    const tag=s.span?'L'+s.span[2]+' · ':'';
    return {line,value:tag+text,hold};
  }
  function accept(rows,split){
    if(rows.length!==22*(split+cycle)||!rows.every(Number.isFinite))throw Error('Invalid schedule');
    commands=rows;
    order=invoke('labels',()=>labels(rows,weights));
    s.split=split;
    s.loop=order.slice(split);
    s.baseline=Array.from({length:cycle},(_,i)=>s.refLoop[mod(i+split)]);
    s.changed=s.loop.flatMap((p,i)=>s.baseline[i]===p?[]:[i]);
    if(cfg.seven){
      if(s.changed.length!==(cfg.base?0:6)||order.slice(0,split).some((p,i)=>p!==s.refLoop[i%cycle]))
        throw Error('Unexpected edit');
      s.phase=s.ref;
      s.first=cfg.base?s.cut:split+s.changed[0];
      if(cfg.hour)limit=hour+split*4;
    }else{
      s.phase=cfg.base?s.ref:s.predicted;
      s.first=s.vm.diff[0]??0;
    }
    s.digests={original:hash(reference),applied:hash(rows),vm:candidate?hash(candidate):null};
    s.ready=true;
  }
  function apply(x){
    const v=x.value;
    switch(x.key){
      case 'library':return stop('library',v+t(' starts',' 个起点'),.12);
      case 'play':
        reference=x.commands;
        s.refLoop=invoke('labels',()=>labels(reference,weights));
        s.ref=invoke('identify',()=>identify(s.refLoop));
        return stop('play',v+' × 22 · k = '+s.ref,.18);
      case 'offset':
        s.offset=v;
        if(mod(Math.floor(v))!==s.ref)throw Error('Unexpected Python rounding');
        return stop('offset',digits(v,10)+' → '+s.ref,.2);
      case 'key':
        if(v!==s.ref)throw Error('SHA table and output disagree');
        s.cut=500+mod(42-v-500);
        return stop('key','k = '+v,.12);
      case '18':
        s.edit=v;
        return stop(x.key,v+' → P'+(v+1),.12);
      case '19':case '29':case '38':
        s.planned=v;
        return stop(x.key,v+' × 20 ms = '+seconds(v*4),.17);
      case '20':case '37':case '39':case '44':case '45':
        return stop(x.key,v+' × 22',.1);
      case '21':
        s.mask=v;
        return stop(x.key,'['+v.join(' ')+']',.1);
      case '22':case '32':case '42':return stop(x.key,'q₀ = '+digits(v,4)+' rad',.12);
      case '30':return stop(x.key,v.join(' × '),.1);
      case '43':return stop(x.key,v+' × 20 ms',.11);
      case 'join':
        if(s.planned!==v[0])throw Error('Cut moved');
        accept(x.commands,v[0]);
        return stop(x.key,v[0]+' + '+v[1]+' · '+new Set(s.loop).size+t(' poses',' 个手势'),.19);
      case 'parse':{
        const {weights:raw,bias,gain,canonical,tokens,params}=x;
        if(gain!==.014||bias!==-127||raw.some((b,i)=>b+bias!==weights[(i%22)*8+Math.floor(i/22)]))
          throw Error('Noesis and Python tables differ');
        s.vm={bias,gain,canonical,tokens,params,raw};
        return stop(x.key,x.count+' × '+x.cols+' · '+params+' B',.13);
      }
      case 'pack':
        s.vm.bytes=x.bytes;
        return stop(x.key,x.bytes+' B · '+t('round-trip ✓','解码一致 ✓'),.1);
      case 'patch':
        s.vm.alternate=x.alternate;
        s.vm.changes=x.alternate.reduce((n,b,j)=>n+Number(b!==s.vm.raw[j]),0);
        return stop(x.key,'16 → 17.6 mm · Δ '+s.vm.changes+'/176',.15);
      case 'bind':
        s.vm.phase=x.phase;
        return stop(x.key,'r6 = '+digits(x.phase,10),.2);
      case 'emit':{
        candidate=x.commands;
        const rows=invoke('labels',()=>labels(candidate,weights));
        s.predicted=invoke('identify',()=>identify(rows));
        if(s.predicted!==mod(Math.floor(x.phase))||rows.some((p,j)=>p!==x.order[j]))
          throw Error('VM row trace and output disagree');
        const diff=rows.flatMap((p,i)=>p===s.refLoop[i]?[]:[i]);
        let peak=0;
        for(let j=0;j<candidate.length;j++)peak=Math.max(peak,Math.abs(candidate[j]-reference[j]));
        const {fuel,bound,limit:budget,topology,behavior,hits}=x;
        Object.assign(s.vm,{fuel,bound,budget,topology,behavior,hits,rows,diff,peak});
        accept(cfg.base?reference:candidate,0);
        return stop(x.key,'k = '+s.predicted+' · Δ '+diff.length+'/48',.23);
      }
      default:throw Error('Unexpected program operation '+x.key);
    }
  }
  function write(){
    for(let j=0;j<22;j++)d.ctrl[2*j]=commands[22*idx+j];
    joint=Array.from({length:22},(_,j)=>d.ctrl[2*j]);
    s.applied=count;
    const ref=s.refLoop[count%cycle];
    const alternate=cfg.seven?ref:cfg.base?s.vm.rows[count%cycle]:ref;
    actual={pose:order[idx],ref,alternate,index:idx,slot:idx-s.split,tick:count};
  }
  function advance(){
    for(let j=0;j<22;j++){
      const ratio=d.qvel[j]/plant.speed;
      m.dof_frictionloss[j]=plant.kinetic[j]+plant.span[j]*mj.decay(-ratio*ratio);
    }
    invoke('mj_step',()=>mj.mj_step(m,d));
    steps++;warning=!!mj.warning();
    if(steps<=2200)prefix.set(d.qpos.subarray(22),steps*7);
    if(capture.has(steps)||steps===limit)frames[steps]=Array.from(d.qpos.subarray(22));
  }
  function measure(){
    measured=steps;
    if(!touch&&mj.contact(48))touch=steps;
    const next=penAxis(d.qpos),[x,y,z]=next;
    if(steps<=minute)axes.set(next,steps*3);
    const dt=steps-4*s.cut;
    if(cfg.hour&&dt>=0){
      // A boundary sample is shared between consecutive 10 s intervals.
      block.set(next,3*(dt===0?0:((dt-1)%2000+1)));
      if(steps>=hour-2000&&steps<=hour)ending.set(next,3*(steps-hour+2000));
    }
    low=d.qpos[24]-radius*Math.sqrt(Math.max(0,1-z*z))-half*Math.abs(z);
    if(!Number.isFinite(low)){warning=true;return}
    if(low<=0&&!floor)floor=steps;
    if(!floor)net+=previous[0]*y-previous[1]*x;
    if(steps%4===0){trail.push(next);if(trail.length>51)trail.shift()}
    previous=next;
  }
  function check(data,key){
    const x=program.meter(data,key);
    for(const name of x.calls)entered(name);
    return x.value;
  }
  function verdict(){
    const reason=warning?'warning':floor?'floor':!touch?'no-contact':turns()<10?'turns':'pass';
    return {reason,passed:reason==='pass',turns:turns(),floor,touch,steps};
  }
  function* milestones(){
    if((cfg.mode==='normal'||cfg.mode==='replace7_late')&&measured===s.cut*4){
      const [a,b]=check(axes.subarray(0,3*(measured+1)),'check');
      s.check={sha:hash(prefix.subarray(0,7*(measured+1))),first5:floor?null:a,last5:floor?null:b,floor,ready:!floor&&a>=2&&b>=2};
      const value=floor?t('Floor','触地'):digits(a)+' / '+digits(b)+' · '+enabled(s.check.ready);
      yield* nested('windows',event(stop('check',value,.19)));
    }
    if(measured===minute){
      minuteResult=invoke('verdict',verdict);
      if(!floor){
        const last=check(axes.subarray(3*(minute-2000)),'net');
        minuteResult.last10=last;
        minuteResult.maintained=Math.abs(last)>=1;
        yield* nested('net',event(stop('last',digits(last,6)+' · '+enabled(minuteResult.maintained),.1)));
      }else minuteResult.maintained=false;
      if(cfg.hour&&floor)limit=minute;
      if(cfg.hour)yield stop('extend',(minuteResult.passed?'✓ ':'× ')+digits(turns())+' → '+seconds(limit),.12);
    }
    if(!cfg.hour||floor)return;
    if(measured===hour){
      const last=check(ending,'net');
      full={turns:turns(),last,active:Math.abs(last)>=1&&turns()>=10};
      yield* nested('net',event(stop('clock',digits(full.turns)+' · '+enabled(full.active),.11)));
    }
    const dt=measured-4*s.cut;
    if(dt>0&&dt%2000===0){
      const z=check(block,'net');
      window.n++;window.last=z;window.net+=z;
      window.min=Math.min(window.min??Infinity,Math.abs(z));
      if(Math.abs(z)<1&&!window.bad)window.bad=window.n;
      block.copyWithin(0,6000,6003);
      yield* nested('net',event(stop('block',window.n+'/360 · '+digits(z,6))));
    }
  }
  function* tick(){
    if(score)return true;
    if(!eye){
      eye=invoke('observe',()=>observe(d,sample));
      s.readings=1;s.mode='planning';
      yield stop('eye',pos(eye,4),.18);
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
        if(x.key==='library'||x.key==='offset'||s.ready)return false;
      }
    }
    if(!s.ready||Math.round(d.time/.02)!==count)throw Error('Command clock mismatch');
    s.mode='physics';
    idx=count<s.split?count:s.split+(count-s.split)%cycle;
    yield stop('index',count+' → '+idx);
    invoke('ctrl.set',write);
    yield stop('write','P'+(actual.pose+1)+' · q₀ = '+digits(joint[0],4)+' rad');
    for(let j=0;j<4;j++){
      invoke('advance',advance);
      yield stop('advance',seconds(steps)+' · '+(j+1)+'/4');
      if(warning)break;
      invoke('measure',measure);
      yield stop('measure',floor?t('Floor ','触地 ')+seconds(floor):touch?
        t('Touch ','触手 ')+seconds(touch)+' · '+digits(turns()):t('Falling','下落'),.005);
      if(warning)break;
    }
    count++;
    if(!warning&&cfg.seven)yield* milestones();
    if(!warning&&steps<limit)return false;
    s.mode='verdict';score=invoke('verdict',verdict);
    yield stop('judge',(score.passed?'✓ ':'× ')+digits(score.turns,5)+t(' turns',' 圈'),.1);
    if(cfg.hour){
      score.active=!floor&&!warning&&window.n===360&&window.min>=1;
      yield stop('hour',(score.active?'✓ ':'× ')+window.n+'/360 · '+(floor?
        seconds(floor):window.min==null?'—':digits(window.min,5)),.15);
    }
    s.mode='done';
    return true;
  }
  function readout(){
    if(s.mode==='release'||s.mode==='planning')return [
      [t('Readings','观测'),String(s.readings)],
      [t('Python start','Python 起拍'),s.ref??'—'],
      cfg.seven?[t('Prefix','前段'),s.planned==null?'—':s.planned+'']:[t('VM start','虚拟机起拍'),s.predicted??'—']
    ];
    if(score)return [[t('Score','原判'),(score.passed?'✓ ':'× ')+digits(score.turns,2)],
      cfg.hour?[t('Active hour','持续一小时'),score.active==null?'—':enabled(score.active)]:
      cfg.seven?[t('Last 10 s','末十秒'),minuteResult?.last10==null?'—':digits(Math.abs(minuteResult.last10))]:
      [t('Changed','异拍'),s.vm.diff.length+'/48'],
      [floor?t('Floor','触地'):t('Touch','触手'),floor||touch?seconds(floor||touch):'—']];
    return [[t('Turns','有效圈数'),digits(turns(),2)],[t('Pose','手势'),actual?'P'+(actual.pose+1):'—'],
      [floor?t('Floor','触地'):t('Touch','触手'),floor||touch?seconds(floor||touch):'—']];
  }
  const detail=()=>({paired:{...s,steps,measured,limit,index:idx,actual,joint,score,minuteResult,full,window,
    touch,floor,low,turns:turns(),signed:net/tau,axis:previous,trail,warning,
    q:Array.from(d.qpos.subarray(0,22)),pen:Array.from(d.qpos.subarray(22))}});
  const task={mj,model:m,data:d,camera,dt:.02,paceByEvent:true,raw:program.originals[primary],source:cfg.source,
    guide,lines,language:primary.endsWith('.py')?'Python':'Noesis',tick,reset,detail,readout,fixPhase(){},
    checkpoint:()=>s.ready&&s.applied===s.first||!!score,
    time:()=>seconds(steps),getObservation:()=>eye,startTick:()=>s.phase,poseIndex:()=>actual?.pose??null,
    packed:String.fromCodePoint(...program.codes),weights,
    audit:()=>({s,eye,steps,measured,score,reference,candidate,commands,order,frames,actual,joint,minuteResult,
      full,window,prefix:prefix.subarray(0,7*(4*(s.cut??0)+1))}),
    check:()=>program.check(eye),direct:()=>program.vm?.direct(),binary:()=>program.vm?.binary(),
    destroy(){stream?.return();program.close();m.delete()}};
  reset();
  return task;
}

export async function load({options,signal,zh=false,accelerate=true}){
  const cfg=config(options.grip);
  if(!cfg)throw Error('Unknown comparison');
  const [physics,bytes,program,lookup]=await Promise.all([
    solver(signal,accelerate),sceneBytes(signal,cfg.wide),controller(cfg,signal),starts(cfg,signal),
    verified(new Float64Array([...plant.kinetic,...plant.span,plant.speed]).buffer,
      '152938ce030f3587dcef738c664283a6696f048f389dc12801920af0cdeb6f9b')
  ]);
  signal.throwIfAborted();
  return simulation(world(physics,bytes),program,lookup,cfg,(en,cn)=>zh?cn:en);
}
