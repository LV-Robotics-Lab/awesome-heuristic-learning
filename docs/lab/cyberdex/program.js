// Port of CyberOrigin's inhand.py, Apache 2.0. See ATTRIBUTION.md.
// Only bytes, joint limits and time enter command(). Scoring has no control path.
import {nested,invoke} from '../calls.js';
import {result,works,angle} from './world.js';

const rad=2*Math.PI;
const row=(line,value,python)=>({line,value,python});
const range=a=>Math.min(...a).toFixed(3)+' … '+Math.max(...a).toFixed(3);
const format=a=>Array.from(a,x=>x.toFixed(4)).join('  ');

function* decode(view,w){
  const bytes=invoke('bytes.fromhex',()=>Uint8Array.from(w.doc.bytes.match(/../g),v=>parseInt(v,16)));
  view.bytes=bytes;
  yield row(0,'3 × 21 = '+bytes.length+' B',340);
  const weights=invoke('from_bytes',()=>{
    const out=new Float64Array(63);
    for(let j=0;j<21;j++){
      out[j]=w.lo[j]+bytes[j]/255*(w.hi[j]-w.lo[j]);
      out[j+21]=(bytes[j+21]-128)/127*w.config.amplitude;
      out[j+42]=(bytes[j+42]-128)/127*w.config.amplitude;
    }
    return out;
  });
  view.weights=weights;
  yield row(1,'q₀  '+format([weights[0],weights[21],weights[42]])+' rad',333);
}

function* command(view,t,math){
  const phase=view.omega*t;
  const s=invoke('sin',()=>math.sine(phase)),c=invoke('cos',()=>math.cosine(phase));
  view.phase=phase;view.s=s;view.c=c;view.inputTime=t;
  yield row(2,'φ '+phase.toFixed(4)+' · sin '+s.toFixed(4)+' · cos '+c.toFixed(4),232);
  const weights=view.weights,u=view.target;
  for(let j=0;j<21;j++)u[j]=weights[j]+weights[21+j]*s+weights[42+j]*c;
  view.pending=true;
  yield row(3,'u[0] '+u[0].toFixed(5)+' · '+range(u)+' rad',232);
  return u;
}

function* rollout(w,math,view,t){
  const {state:s,data:d,config:cfg}=w;
  const ctrl=yield* nested('command',command(view,d.time,math));
  d.ctrl.set(ctrl);
  view.pending=false;view.issued++;
  yield row(4,'#'+view.issued+' · '+range(d.ctrl)+' rad',250);
  invoke('mj_step',w.step);
  yield row(5,'#'+s.n+' · '+d.time.toFixed(3)+' s',251);
  invoke('rotation',w.angular);
  view.measured=s.n;
  yield row(6,(w.free&&w.spec.either?t('Rod','杆轴'):'Z')+' '+s.speed.toFixed(3)+' rad/s · '+(s.turn[2]/rad).toFixed(5),253);
  invoke('contacts',w.contacts);
  view.sample=s.n;
  yield row(7,s.contacts+t(' contact(s) · ',' 处接触 · ')+(s.now*1000).toFixed(3)+' mm',262);
  invoke('drift_and_lean',w.assess);
  view.assessed=s.n;
  yield row(8,'Δ '+(s.far*1000).toFixed(3)+' mm · '+angle(s.straight).toFixed(2)+'° · '+t('lost ','丢失 ')+(s.lost!==null?'1':'0'),269);
  if(s.lost===null&&s.n<w.steps)return false;
  const r=view.result=invoke('result',()=>result(w));
  yield row(9,'Σ '+r.turns.toFixed(4)+' · '+(r.depth_mm).toFixed(4)+' mm',274);
  const success=invoke('works',()=>works(w,r));
  view.works=success;
  const nominal=view.trial==='rest';
  view.passed=nominal?success&&r.depth_mm<cfg.entry.depth_mm&&(!w.free||r.no_contact<cfg.entry.no_contact):success;
  yield row(10,(view.passed?t('Pass','通过'):t('Fail','未通过'))+' · '+r.seconds.toFixed(3)+' s',nominal?386:293);
  return true;
}

export function program(w,math,options,t){
  const {state:s,data:d,doc}=w;
  const offset=w.config.starts[options.draw];
  let view,first;
  function reset(){
    w.reset(offset);
    view={omega:doc.omega,target:new Float64Array(21),phase:null,s:null,c:null,
      issued:0,measured:0,sample:0,assessed:0,trial:options.trial,pending:false,
      inputTime:null,weights:null,bytes:null,result:null,passed:null,works:null,python:null};
    first=true;
  }
  function* tick(){
    if(w.prelost){
      view.result=invoke('_try',()=>result(w));
      view.passed=view.works=false;
      yield row(11,t('Lost while settling','静置时已脱手'),364);
      return true;
    }
    if(!view.bytes)yield* nested('load',decode(view,w));
    return yield* nested('rollout',rollout(w,math,view,t));
  }
  function* traced(){
    const g=tick();
    for(;;){
      const issue=g.next();
      if(issue.done)return issue.value;
      view.python=issue.value.python;
      yield issue.value;
    }
  }
  function detail(){
    const info=first?{
      names:doc.joints,controller:w.spec.controller,lo:w.lo,hi:w.hi,omega:doc.omega,
      offset,entry:options.entry,move:options.move,trial:options.trial,
      xml:w.config.code['cyberdex/right.xml'],rig:w.config.code['rig.py'],
      sim:w.model.opt.timestep
    }:undefined;
    first=false;
    return {cyber:{info,move:options.move,trial:options.trial,bytes:view.bytes,weights:view.weights,
      q:w.addr.map(i=>d.qpos[i]),target:view.pending?view.target:null,ctrl:d.ctrl.slice(),
      step:s.n,issued:view.issued,t:view.inputTime,phase:view.phase,s:view.s,c:view.c,python:view.python,
      measured:view.measured,sample:view.sample,assessed:view.assessed,turns:s.turn[2]/rad,lean:s.lean,
      maxLean:angle(s.straight),speed:s.speed,far:s.far,contacts:s.contacts,bits:s.bits,now:s.now,
      air:view.sample?s.air/view.sample:0,mean:view.sample?s.depth/view.sample:0,lost:s.lost,
      passed:view.passed,works:view.works,result:view.result}};
  }
  function readout(){
    const status=view.passed==null?(s.lost!=null?t('Lost','脱手'):null):
      view.passed?t('Pass','通过'):s.lost!=null?t('Lost','脱手'):t('Fail','未通过');
    return [[t('Turns','有向圈数'),view.measured?(s.turn[2]/rad).toFixed(3):'—'],
      [w.spec.lean?t('Peak tilt','最大倾角'):t('Drift','最大偏移'),
       !view.assessed?'—':w.spec.lean?angle(s.straight).toFixed(2)+'°':(1000*s.far).toFixed(1)+' mm'],
      status?[options.entry?t('Test','用例'):t('Stress','扰动'),status]:
        [t('Contacts','接触点'),view.sample?String(s.contacts):'—']];
  }
  reset();
  return {tick:traced,readout,reset,detail,getResult:()=>view.result};
}
