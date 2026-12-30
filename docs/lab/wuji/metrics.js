// Streaming equivalents of baoding/metrics.py, dice/metrics.py and
// dice/holds.py from ImDipsy/heuristic-hands. No scorer state drives p().
import info from './model.js';
const HZ=500, TAU=2*Math.PI;
const failures=checks=>Object.keys(checks).filter(key=>!checks[key]);
const rounded=(x,n)=>Number(x.toFixed(n));

// Balls count only hand-object touches. Their penetration diagnostic includes
// the whole manifold. The die counts only contacts involving the die itself.
export function contacts(api,first,balls){
  let depth=0,mask=0;
  for(let i=0,n=api.ncon();i<n;i++){
    const a=api.contact_geom(i,0),b=api.contact_geom(i,1),d=api.contact_dist(i);
    if(balls||a===first||b===first)depth=Math.max(depth,-d);
    if(d<=0&&Math.min(a,b)<first&&Math.max(a,b)>=first)mask|=1<<(Math.max(a,b)-first);
  }
  return {mask,depth};
}

export function orbit(q0){
  const [c,s]=info.tilt,[mx,my,mz]=info.middle;
  const history=new Float64Array(2*HZ+1);
  const gaps=[0,0],hits=[0,0];
  let n=0,low=Infinity,reach=0,gap=Infinity,worst=0,deep=0;
  let lastX=0,lastY=0,turns=0,minimum=Infinity,minimum2=Infinity,backward=0,good=true;
  function position(q){
    // Rotate the two world-space centers back into the tilted palm frame.
    let x=0,y=0;
    for(const i of [20,27]){
      const a=c*q[i]-s*q[i+2],b=q[i+1],z=s*q[i]+c*q[i+2];
      low=Math.min(low,z);
      reach=Math.max(reach,Math.hypot(a-mx,b-my,z-(mz-.019)));
      if(i===20){x=a;y=b}else{x-=a;y-=b}
    }
    gap=Math.min(gap,Math.hypot(x,y));
    if(n){
      const step=-Math.atan2(y*lastX-x*lastY,x*lastX+y*lastY)/TAU;
      turns+=step;
      backward-=Math.min(0,step);
      if(n>=HZ)minimum=Math.min(minimum,turns-history[(n-HZ)%history.length]);
      if(n>=2*HZ)minimum2=Math.min(minimum2,turns-history[(n-2*HZ)%history.length]);
      history[n%history.length]=turns;
    }
    lastX=x;lastY=y;
    good=good&&q.every(Number.isFinite);
  }
  position(q0);
  function push(q,{mask,depth},warning,time){
    n++;
    position(q);
    for(let j=0;j<2;j++){
      if(mask&(1<<j)){hits[j]++;gaps[j]=0}
      else worst=Math.max(worst,++gaps[j]);
    }
    deep=Math.max(deep,depth);
    good=good&&!warning&&Math.abs(time-n/HZ)<1e-7;
  }
  function score(reads){
    if(n!==60*HZ)throw Error('Expected 60 s of ball physics');
    const failed=failures({solver:good,in_hand:low>.003&&reach<.085&&worst/HZ<=.2,
      separation:gap>.024,continuous:minimum>=.15&&minimum2>=.5,turns:turns>=30});
    return {seconds:60,passed:+!failed.length,failed:failed.join('|'),turns:rounded(turns,6),
      backward:rounded(backward,5),worst_1s:rounded(minimum,6),worst_2s:rounded(minimum2,6),
      min_z_mm:rounded(low*1000,4),max_reach_mm:rounded(reach*1000,4),
      min_separation_mm:rounded(gap*1000,4),max_contact_gap_ms:2*worst,
      max_penetration_mm:rounded(deep*1000,5),contact_amber:rounded(hits[0]/n,5),
      contact_azure:rounded(hits[1]/n,5),reads};
  }
  return {push,score,get turns(){return turns},get gapMS(){return 2*worst}};
}

const goal=[1,3,6,4,1,3,6,4,1,3], windowSize=60;
export function tumble(q0){
  const past=q0.slice(-7),hits=[],spans=[];
  const path=new Float64Array(windowSize+1),spin=path.slice(),blocks=[0,0,0];
  let n=0,radius=0,low=Infinity,high=-Infinity,depth=0,signed=0,tail=0;
  let touch=0,gap=0,worst=0,raw=0,count=0,level=0,held=0,active=0;
  let angular=0,distance=0,stable=true,changes=0;
  function sample(q){
    const [a,b,c,w,x,y,z]=q.subarray(20);
    const [a0,b0,c0,w0,x0,y0,z0]=past;
    radius=Math.max(radius,Math.hypot(a+.1,b));
    low=Math.min(low,c);high=Math.max(high,c);
    stable=stable&&q.every(Number.isFinite);
    if(n){
      const dot=w*w0+x*x0+y*y0+z*z0;
      const half=Math.acos(Math.min(1,Math.abs(dot)));
      const yrot=y*w0-w*y0+x*z0-z*x0;
      const angle=(dot<0?-1:1)*yrot/(Math.PI*(half?Math.sin(half)/half:1));
      signed+=angle;blocks[Math.floor((n-1)/(2*HZ))]+=angle;
      if(n>5*HZ)tail+=angle;
      angular+=2*half;
      distance+=Math.hypot(a-a0,b-b0,c-c0);
      past.set(q.subarray(20));
    }
    // Project world up onto the six painted normals. Face 1 starts up.
    const nx=2*(x*z-w*y),ny=2*(y*z+w*x),nz=1-2*(x*x+y*y);
    const dots=[nz,ny,nx,-nx,-ny,-nz];
    const up=Math.max(...dots),face=dots.indexOf(up)+1;
    const visible=up>=.84?face:0;
    count=visible===raw?count+1:1;raw=visible;
    const prev=hits.at(-1)?.face;
    if(count===15&&raw&&raw!==prev){
      const adjacent=!!prev&&prev+raw!==7;
      hits.push({face:raw,confirmed:n,adjacent});
      if(adjacent)changes++;
    }
    const flat=up>=.90?face:0;
    held=flat===level?held+1:1;level=flat;
    const len=path.length;
    spin[n%len]=angular;path[n%len]=distance;
    if(n<windowSize)return;
    const start=n-windowSize;
    const av=(angular-spin[start%len])*HZ/windowSize;
    const v=(distance-path[start%len])*HZ/windowSize;
    // A 120 ms interval contains 60 increments and 61 face samples.
    const valid=held>windowSize&&av<=1.5&&v<=.05?flat:0;
    if(valid){
      if(active===valid)spans.at(-1).end=n;
      else spans.push({start,end:n,face:valid});
    }
    active=valid;
  }
  sample(q0);
  function push(q,contact,warning){
    n++;
    sample(q);
    stable=stable&&!warning;
    depth=Math.max(depth,contact.depth);
    if(contact.mask){touch++;gap=0}
    else if(touch)worst=Math.max(worst,++gap); // Exclude free fall before first contact.
  }
  function labels(){
    let ordered=0,paused=0,end=false;
    const holds=hits.map(({face,confirmed,adjacent},i)=>{
      const begin=confirmed-14,until=hits[i+1]?hits[i+1].confirmed-14:n+1;
      let ms=0;
      for(const span of spans){
        if(span.face===face&&span.start>=begin&&span.end<until){
          ms=Math.max(ms,2*(span.end-span.start));
          if(i===hits.length-1&&face===3&&span.end===n)end=true;
        }
      }
      if(ms&&i&&face===goal[i])ordered++;
      if(ms&&adjacent)paused++;
      return ms;
    });
    const route=hits.length===goal.length&&hits.every((h,i)=>h.face===goal[i]);
    return {route:+route,end_3:+end,ordered_holds:ordered,paused_changes:paused,holds_ms:holds.slice(1).join('|')};
  }
  function score(velocity){
    if(n!==6*HZ)throw Error('Expected 6 s of dice physics');
    const direction=signed>=0?1:-1,windows=blocks.map(v=>v*direction);
    const sequence=hits.map(h=>h.face),colors=new Set(sequence).size;
    const gapMS=2*(touch?worst:n);
    const errors=failures({unstable:stable&&velocity.every(Number.isFinite),
      deep_contact:depth*1000<=8,escaped:radius*1000<70&&low*1000>8&&high*1000<140,
      lost_contact:touch>0&&gap<50&&gapMS<=150,short:Math.abs(signed)>=2,
      interrupted:Math.min(...windows)>=.25&&direction*tail>=.125,few_changes:changes>=8,few_faces:colors>=4});
    const success=+!errors.length;
    const kept=+!errors.some(x=>['unstable','deep_contact','escaped','lost_contact'].includes(x));
    const flags=labels();
    return {success,failure:errors[0]||'',all_failures:errors.join('|'),kept,net_turns:Math.abs(signed),
      signed_y:signed,first_2s:windows[0],mid_2s:windows[1],final_2s:windows[2],last_s:direction*tail,
      changes,unique_faces:colors,sequence:sequence.join('-'),radius_mm:radius*1000,
      min_z_mm:low*1000,max_z_mm:high*1000,max_gap_ms:gapMS,contact_fraction:touch/n,
      depth_mm:depth*1000,...flags,strict:+!!(success&&flags.route&&flags.end_3&&flags.ordered_holds===9)};
  }
  return {push,score,labels,get turns(){return Math.abs(signed)},get changes(){return changes},
    get faces(){return hits.map(h=>h.face)},get top(){return hits.at(-1)?.face||0}};
}
