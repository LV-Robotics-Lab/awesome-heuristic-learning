// Align only six-axis wrist references to the current measured cube pose.
// The following is the browser equivalent of handskills/portable_anchor.py.
import {Vector3 as V, Quaternion as Q} from "./math182.js";
import {bodyTurn} from "./observe.js";
const clamp=t=>Math.max(0,Math.min(1,t));
function ease(t){t=clamp(t);return t*t*(3-2*t)}
function power(q,f){return new Q().slerp(q,f)}
const ident=()=>({r:new Q(),p:new V()});
const phases=new Set(["recenter","prepare","home","inset","center","exchange","left_reset","right_reset"]);
function rotationVector(q){
  const sign=q.w<0?-1:1;
  const v=new V(q.x*sign,q.y*sign,q.z*sign);
  const len=v.length();
  return v.multiplyScalar(len>1e-10?2*Math.atan2(len,Math.abs(q.w))/len:2);
}
function orientation(a,j=3){
  return new Q(a[j+1],a[j+2],a[j+3],a[j]).normalize();
}
function correction(a,qpos,frame,offset,coeff,params){
  if(a.finger_start==null||!coeff||!params)return null;
  const {gain=.90,cap=.18}=params,h=+(a.token==="U");
  const inv=offset[h].r.clone().invert();
  const x=new V().fromArray(qpos).sub(offset[h].p).applyQuaternion(inv);
  const rot=inv.multiply(orientation(qpos)).multiply(frame.clone().invert());
  const delta=x.toArray().concat(rotationVector(rot).toArray());
  const s=new Float64Array(a.ticks*12);
  let peak=0;
  for(let i=0;i<s.length;i++){
    let v=0,lo=72*a.finger_start+6*i;
    for(let j=0;j<6;j++)v+=coeff[lo+j]*delta[j];
    s[i]=v;
    if((i%12)<4)peak=Math.max(peak,Math.abs(v));
  }
  const k=Math.min(gain,cap/Math.max(peak,1e-9));
  return (row,i)=>{
    for(let j=0;j<4;j++){
      row[27*h+11+j]+=k*s[12*i+j];
      row[54+26*h+10+j]+=k*s[12*i+4+j];
      row[106+26*h+10+j]+=k*s[12*i+8+j];
    }
  };
}
// Recompute one forearm path about the measured centre. Rotational velocity
// and acceleration stay in that wrist's frame for MuJoCo free joints.
function turnPath(rows,a,index,qpos,frame,offset){
  const [begin,,h]=a.phases[index],end=a.phases[index+1][0],n=end-begin;
  const sign=["R'","L"].includes(a.token)?1:-1;
  const center=new V().fromArray(qpos),axis=new V(1,0,0).applyQuaternion(orientation(qpos).multiply(frame.clone().invert()));
  const j=160*(a.start+begin)+27*h;
  const first=orientation(rows,j+3).premultiply(offset[h].r);
  const origin=new V().fromArray(rows,j).applyQuaternion(offset[h].r).add(offset[h].p).sub(center);
  const local=axis.clone().applyQuaternion(first.clone().invert());
  const path=new Float64Array((n+1)*8),speed=new Float64Array(n*6);
  const position=new V(),delta=new Q(),rot=new Q();
  for(let k=0;k<=n;k++){
    const angle=sign*Math.PI/2*ease(k/n),i=k*8;
    delta.setFromAxisAngle(axis,angle);
    position.copy(origin).applyQuaternion(delta).add(center).toArray(path,i);
    rot.multiplyQuaternions(delta,first);
    path[i+3]=rot.w;path[i+4]=rot.x;path[i+5]=rot.y;path[i+6]=rot.z;path[i+7]=angle;
    if(k>0)for(let b=0;b<3;b++){
      speed[6*(k-1)+b]=1000*(path[i+b]-path[i-8+b]);
      speed[6*(k-1)+b+3]=1000*(angle-path[i-1])*local.getComponent(b);
    }
  }
  const goal=160*(a.start+end)+27*h;
  const relative=rot.clone().multiply(orientation(rows,goal+3).invert());
  const dst={r:relative,p:position.sub(new V().fromArray(rows,goal).applyQuaternion(relative))};
  return (row,i)=>{
    const k=i-begin;
    row.set(path.subarray(8*k,8*k+7),27*h);
    for(let j=0;j<6;j++){
      const v=speed[k*6+j],prev=k?speed[(k-1)*6+j]:-v;
      row[54+26*h+j]=(v+prev)/2;
      row[106+26*h+j]=(v-prev)*1000;
    }
    if(i+1===end)offset[h]=dst;
  }
}
export function makeAnchor(tuning,tilted,rows,coeff,tipCfg){
  const {settle=.85,drift=.9,retain=1,wrist=false,reach=0}=tuning||{};
  const offset=[ident(),ident()],temp=[ident(),ident()];
  const raw=new Float64Array(160),pt=new V(),ori=new Q();
  let adjust,arm;
  let frame=tilted.clone(),updates=null,time=null;
  function prepare(a,j,pos,unwindFront=false){
    const [start,name,h]=a.phases[j];
    if(j===0)adjust=correction(a,pos,frame,offset,coeff,tipCfg);
    if(j===0&&a.token&&"xy".includes(a.token[0]))frame.premultiply(bodyTurn(a.token)).normalize();
    arm=wrist&&!a.sweep&&name==="turn"&&"RL".includes(a.token[0])?turnPath(rows,a,j,pos,frame,offset):null;
    const reaching=reach&&name==="reach"&&j===0&&a.token?.startsWith("U");
    if(!tuning||!phases.has(name)&&!reaching){updates=null;return}
    if(j>0&&a.phases[j-1][1]===name&&a.phases[j-1][2]===h)return;
    let end=j+1;
    while(end<a.phases.length&&a.phases[end][1]===name&&a.phases[end][2]===h)end++;
    const dt=(a.phases[end]?.[0]??a.ticks)-start;
    const mat=new Q(pos[4],pos[5],pos[6],pos[3]).normalize().multiply(frame.clone().invert());
    const x=new V().fromArray(pos);
    if(name==="recenter"){
      time=k=>ease((k-start)/dt);
      // Three.js clamps slerp fractions to [0,1]. Invert first so the
      // measured attitude error is actually removed during regrasp.
      const until=power(mat.clone().invert(),settle);
      updates=offset.map(({r,p})=>({
        r:power(until.clone().multiply(r),retain),
        p:p.clone().addScaledVector(x,-settle).applyQuaternion(until).multiplyScalar(retain)
      }));
      // A repeated wrist roll can leave R short of a quarter turn. Follow
      // through during the same regrip before the index loads the U layer.
      if(a.to==="C:RU/1"||a.to==="C:RU2/1"){
        const rad=Math.PI/180,angle=pos[7]/rad;
        const lag=angle-90*Math.round(angle/90);
        if(lag>2.5)updates[1].r.multiply(new Q().setFromAxisAngle(new V(1,0,0),-Math.min(3,1.5*(lag-2.5))*rad));
      }
    }else if(reaching){
      time=k=>ease((k-start)/dt);
      const hand=+(a.token==="U");
      updates=[];
      updates[hand]={r:offset[hand].r.clone().slerp(mat,reach),p:offset[hand].p.clone().lerp(x,reach)};
    }else{
      time=k=>ease(((k-start)/dt-.22)/.56);
      const hand=name==="left_reset"?0:name==="right_reset"?1:h;
      // Avoid following a tilted front layer while returning the left thumb before U.
      const angular=unwindFront&&name==="left_reset"?0:drift;
      updates=[];updates[hand]={r:power(mat,angular),p:x.multiplyScalar(drift)};
    }
    updates.stop=start+dt;
  }
  function apply(base,k=-1){
    if(!tuning)return base;
    raw.set(base);
    for(let h=0;h<2;h++){
      let {r,p}=offset[h];
      if(updates?.[h]&&k>=0){
        const dst=updates[h],u=time(k);
        r=temp[h].r.copy(r).slerp(dst.r,u);
        p=temp[h].p.copy(p).lerp(dst.p,u);
        if(k+1===updates.stop)offset[h]=dst;
      }
      const i=27*h;
      pt.fromArray(base,i).applyQuaternion(r).add(p).toArray(raw,i);
      ori.set(base[i+4],base[i+5],base[i+6],base[i+3]).normalize().premultiply(r);
      raw[i+3]=ori.w;raw[i+4]=ori.x;raw[i+5]=ori.y;raw[i+6]=ori.z;
      for(const j of [54+26*h,106+26*h])pt.fromArray(base,j).applyQuaternion(r).toArray(raw,j);
    }
    if(k>=0){arm?.(raw,k);adjust?.(raw,k)}
    return raw;
  }
  return {prepare,apply};
}
export function* actions(turns,rot,pickup=[],regrip=-1){
  for(const t of pickup)yield "C:"+t;
  let at="C";
  for(const [i,t]of turns.entries()){
    if(i===regrip){
      if(at==="L"){yield "L>I";at="I"}
      if(at==="I"){yield "I>C";at="C"}
    }
    const f=t[0];
    // A direct left roll into an inverse right roll can slip on transfer.
    // Seat the thumb on F before loading the right layer.
    if(at==="L"&&"RF".includes(f)){
      yield "L>I";at="I";
      if(t==="R'"&&turns[i-1][0]==="L"){yield "I>C";at="C"}
    }
    if(at==="C"&&f==="L"){yield "C>I";at="I"}
    if(at==="I"&&"FL".includes(f)){
      at=f==="F"?"C":"L";yield "I>"+at;
    }
    yield at+":"+t;
    if(i+1===rot)yield "C:x'";
  }
}

// Substitute a calibrated group only if its grip and full token sequence
// match. A body turn or grip transfer is always a hard boundary.
export function schedule(plan,meta){
  const out=[],used=[],skills=meta.skills||{};
  const pllStart=plan.turns.length-plan.stages[3];
  const ending=skills[plan.pll];
  const linked=ending?.from==="C"&&plan.turns.slice(pllStart).some((t,i)=>
    t===ending.tokens[0]&&ending.tokens.every((m,k)=>m===plan.turns[pllStart+i+k]));
  const keys=Array.from(actions(plan.turns,plan.rot,plan.pickup,linked?pllStart:-1));
  let count=0;
  for(let j=0;j<keys.length;){
    const a=meta.actions[keys[j]],name=a.from+":U2"+(a.token==="U'"?"'":"");
    const candidates=[];
    // Unload the right fingertips after the front turn before the index
    // reaches over the top. The supporting thumb stays on the F centre.
    if(meta.actions["C:seat"]&&["C:F","C:F'"].includes(keys[j-1])&&keys[j]==="C:U")
      out.push({key:"C:seat"});
    if(linked&&count>=pllStart)candidates.push(plan.pll);
    if(a.from==="C"&&a.token==="F'")candidates.push("C:F'R'");
    if(a.token==="R"||a.token==="L'")candidates.push(a.from+":"+a.token[0]+"2");
    if(keys[j]==="C:R"&&keys[j+1]==="C:U")candidates.push(keys[j+2]==="C:U"?"C:RU2":"C:RU");
    if(a.token?.startsWith("U"))candidates.push(name);
    const chosen=candidates.find(n=>{
      const s=skills[n];
      if(linked&&s&&count<pllStart&&count+s.tokens.length>pllStart)return false;
      if(!s||s.from!==a.from||s.tokens.length!==s.keys.length||
          !s.tokens.every((t,k)=>meta.actions[keys[j+k]]?.token===t))return false;
      return meta.actions[keys[j+s.tokens.length-1]].to===s.to;
    });
    if(chosen){
      const s=skills[chosen];
      used.push({name:chosen,i:count+1,n:s.tokens.length});
      for(let k=0;k<s.keys.length;k++){
        const key=s.keys[k];
        if(meta.actions[key].token!==s.tokens[k])throw Error("Incorrect gesture table");
        out.push({key,digit:s.digits?.[k],skill:chosen});
      }
      count+=s.keys.length;j+=s.keys.length;
    }else{
      if(a.token&&!meta.frames[a.token])count++;
      out.push({key:keys[j++]});
    }
  }
  if(linked&&!used.some(v=>v.name===plan.pll))throw Error("Missing linked PLL");
  if(count!==plan.turns.length)throw Error("Gesture sequence length mismatch");
  return {out,used};
}
