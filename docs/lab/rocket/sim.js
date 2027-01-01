import {world} from './world.js';
import {steer,gains} from './policy.js';
import {layout} from './layout.js';

const {hypot,abs,min}=Math;
const unassigned=n=>new Int8Array(n).fill(-1);
const upsetLimit=Math.sin(75*Math.PI/360);
const finished=s=>s.phase==='success'||s.phase==='failed';
function sense({n,pads,q,signals,contact}){
  const seen=new Uint16Array(pads.length);
  for(let j=0;j<pads.length;j++){
    const [x,y,z]=pads[j];
    for(let i=0;i<n;i++){
      const r=i*7,dz=q[r+2]-z-1.25;
      if(contact[i]===j||dz>-.5&&dz<2.9&&(x-q[r])**2+(y-q[r+1])**2<1.56**2)
        seen[j]|=1<<i;
    }
    signals[j]=(signals[j]&seen[j])||seen[j];
  }
}
function decide(s,g){
  sense(s);
  const {pads,n,m,signals,q,v,ctrl,targets,owners,landed,pursuers}=s;
  const events=Array.from({length:n},()=>[]);
  for(let i=0;i<n;i++){
    const record=(op,...args)=>events[i].push({op,args});
    record('sense',signals.filter(Boolean).length,m);
    if(landed[i]>=0){record('rest',landed[i]);continue}
    const free=Array.from(pads,(_,j)=>owners[j]<0&&!(signals[j]&~(1<<i)));
    const pose=q.subarray(i*7,i*7+7),speed=v.subarray(i*6,i*6+6);
    record('read',free.filter(Boolean).length,pose[2],speed[2]);
    const prev=targets[i];
    const {target,command}=steer(prev,free,pose,speed,pads,g,record);
    if(prev>=0&&target>=0&&target!==prev)s.switches++;
    targets[i]=target;
    ctrl.set(command,4*i);
    record('write',target,...command);
  }
  pursuers.fill(0);
  for(const t of targets)if(t>=0)pursuers[t]++;
  s.contests=pursuers.filter(p=>p>1).length;
  return events;
}
function stable({q,v,contact,pads},i,j){
  const r=i*7,k=i*6,[x,y,h]=pads[j];
  return contact[i]===j&&abs(q[r+2]-h-1.25)<.025&&hypot(q[r]-x,q[r+1]-y)<.44&&
    hypot(v[k],v[k+1],v[k+2])<.18&&hypot(q[r+4],q[r+5])<.065;
}
function settle(s){
  const {contact,landed,targets,owners,pursuers,touchPad,ctrl}=s;
  for(let i=0;i<s.n;i++){
    if(landed[i]>=0)continue;
    const pad=contact[i];
    if(pad<0||owners[pad]>=0||!stable(s,i,pad)){
      touchPad[i]=-1;s.stable[i]=0;continue;
    }
    s.stable[i]=touchPad[i]===pad?s.stable[i]+1:1;
    touchPad[i]=pad;
    if(s.stable[i]<12)continue;
    const old=targets[i];
    if(old>=0&&old!==pad&&pursuers[old]>0&&--pursuers[old]===1)s.contests--;
    if(pursuers[pad]>1)s.contests--;
    pursuers[pad]=0;
    landed[i]=pad;
    owners[pad]=i;
    s.count++;
    ctrl.fill(0,i*4,i*4+4);
    targets[i]=-1;
  }
}
function judge(s){
  const {q,v,ticks,contact,pads,landed,upset,displaced}=s;
  function fail(reason,i=-1){s.phase='failed';s.reason=reason;s.failedRocket=i}
  let safe=true;
  for(let i=0;i<s.n;i++){
    const r=i*7,k=i*6,z=q[r+2],tilt=hypot(q[r+4],q[r+5]);
    const speed=hypot(v[k],v[k+1],v[k+2]),spin=hypot(v[k+3],v[k+4],v[k+5]);
    if(contact[i]===-2||z<.9)return fail('floor',i);
    if(tilt>Math.SQRT1_2)return fail('inverted',i);
    upset[i]=tilt>upsetLimit?upset[i]+1:0;
    if(upset[i]>=24)return fail('spin',i);
    if(hypot(q[r],q[r+1])>19||z>14)return fail('boundary',i);
    if(!(speed<15&&spin<13&&Number.isFinite(z+tilt)))return fail('runaway',i);
    const j=landed[i];
    if(j>=0){
      displaced[i]=contact[i]===j&&hypot(q[r]-pads[j][0],q[r+1]-pads[j][1])<1.15?0:displaced[i]+1;
      if(displaced[i]>=18)return fail('slipped',i);
      safe&&=stable(s,i,j);
    }else safe&&=contact[i]===-1&&z>1.45&&speed<3.5&&spin<3.4&&tilt<.383;
  }
  if(s.count<s.capacity){
    if(ticks>=1080)fail('timeout');
    return;
  }
  if(s.filledAt<0){
    s.phase='checking';
    s.filledAt=ticks;
    s.contests=0;
    s.pursuers.fill(0);
  }
  s.safeSteps=safe?s.safeSteps+1:0;
  if(ticks-s.filledAt>=120&&s.safeSteps>=30)s.phase='success';
  else if(ticks>=1200)fail('unsteady');
}
function snap(s){
  const {ticks,phase,reason,failedRocket,count,contests,filledAt,safeSteps,switches}=s;
  const out={ticks,phase,reason,failedRocket,count,contests,filledAt,safeSteps,switches};
  for(const k of ['q','v','ctrl','targets','landed','owners','contact','stable','pursuers','signals'])
    out[k]=s[k].slice();
  return out;
}
export function simulation(files){
  const engine=world(files),g=gains(files.js);
  let state,batch;
  const frames=[];
  function reset(seed,options){
    const scenario=layout(seed,options);
    const fields=engine.reset(scenario);
    const {n,m}=fields;
    state={...scenario,...fields,seed,capacity:min(n,m),ticks:0,count:0,contests:0,switches:0,
      phase:'flying',reason:'',failedRocket:-1,filledAt:-1,safeSteps:0,
      targets:unassigned(n),landed:unassigned(n),touchPad:unassigned(n),contact:unassigned(n),
      owners:unassigned(m),pursuers:new Int8Array(m),signals:new Uint16Array(m),
      stable:new Int16Array(n),displaced:new Int16Array(n),upset:new Int16Array(n)};
    frames.length=0;
    const before=snap(state),events=decide(state,g),issued=snap(state);
    frames.push({before,events,issued,first:true,after:issued,substep:0});
    return state;
  }
  function step(){
    if(finished(state))return null;
    if(state.ticks%4===0){
      const before=snap(state),events=decide(state,g);
      batch={before,events,issued:snap(state)};
    }
    const ops=[];
    engine.advance();
    state.ticks++;
    ops.push('advance');
    const pairs=engine.readContacts(state.contact);
    ops.push('readContacts');
    settle(state);
    ops.push('settle');
    judge(state);
    ops.push('judge');
    const frame={...batch,ops,pairs,after:snap(state),substep:1+(state.ticks-1)%4};
    frames.push(frame);
    return frame;
  }
  return {reset,step,frames,get state(){return state},get done(){return finished(state)},close:engine.close};
}
