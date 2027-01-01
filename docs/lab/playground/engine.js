// Adapted from HL Playground · Copyright (c) 2026-2027 杨林 · MIT (LICENSE-HL-Playground.txt).
// Generated with tools/hl-playground/pack.mjs from 9a4dc2ff81c6cfbcc880e94a51c8760b5d93d574.
export const cfg=Object.freeze({dt:.02,steps:2000,width:.8,arm:1.2,maxSpeed:8,maxYaw:.85,tau:.12,accel:3,brake:5,halfWidth:1.8});
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
export function project(line,x,y){
  let segment,px,py,best=Infinity,e,s,heading,behind=false,finish=false;
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],dx=b.x-a.x,dy=b.y-a.y;
    const u=((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy),p=clamp(u,0,1);
    const ex=x-a.x-p*dx,ey=y-a.y-p*dy,d2=ex*ex+ey*ey;
    if(d2<best){
      best=d2; segment=i;px=a.x+p*dx;py=a.y+p*dy;
      e=(dx*ey-dy*ex)/Math.hypot(dx,dy);
      s=a.s+p*(b.s-a.s);heading=a.theta+p*(b.theta-a.theta);
      behind=i===1&&u<-.000001;finish=i===line.length-1&&u>=1;
    }
  }
  return {e,s,heading,behind,finish,segment,px,py};
}
export function admissible(pair){
  if(!Array.isArray(pair)||pair.length!==2||!pair.every(Number.isFinite))return false;
  const [a,b]=pair,v=(a+b)/2;
  return Number.isFinite(v)&&v>=0&&v<=cfg.maxSpeed+1e-10&&Math.abs(b-a)<=cfg.width*cfg.maxYaw+1e-10;
}
const drive=(v,r)=>v+cfg.dt*clamp((r-v)/cfg.tau,-cfg.brake,cfg.accel);
export function* race(sc,policy,record,T){
  const Math=T.numeric;
  const {centerline:line,totalLength:L,halfWidth:h}=sc.trackGeometry;
  let {x,y,yaw}=sc.initialCondition.startPose;
  let left=0,right=0,lastS=0,sq=0,peak=0,du=0,prior=[0,0],sat=0,warn=false,steps=0,elapsed=0;
  const events=[],frames=[];
  for(let i=0;i<=cfg.steps;i++){
    const t=i/50,at=project(line,x,y),e=at.e;
    yield T.axle(i,t,x,y,yaw,left,right,at);
    const sx=x+cfg.arm*Math.cos(yaw),sy=y+cfg.arm*Math.sin(yaw);
    const projection=project(line,sx,sy),sensor=projection.e;
    yield T.probe(sx,sy,projection);
    const signals={e_lat:e,v:(left+right)/2,left,right,sensor,omega:(right-left)/cfg.width,s:at.s};
    if(record) frames.push({t,pose:{x,y,yaw},signals});
    peak=Math.max(peak,Math.abs(e));sq+=e*e;
    let reason=Math.abs(e)>h?'out_of_bounds':at.behind?'back':
      Math.abs(at.s-lastS)>.35?'jump':at.finish?'finish':i===cfg.steps?'timeout':null;
    yield T.engine(35,'bounds',{e,h,ds:at.s-lastS,reason,peak,rms:Math.sqrt(sq/(i+1))},'race',37);
    lastS=at.s;
    let pair;
    if(!reason){
      const obs=Object.freeze({line_error:sensor,left,right});
      yield T.engine(40,'input',obs);
      const start=performance.now();
      try{
        pair=JSON.parse(JSON.stringify(yield* policy(obs,cfg.dt)));
        const ok=admissible(pair);
        yield T.engine(42,'valid',{pair,ok},'admissible');
        if(!ok)reason='invalid';
      }catch{reason='invalid'}
      elapsed+=performance.now()-start;
    }
    if(reason){
      const pass=reason==='finish';
      const label={out_of_bounds:'车轴中心越界',back:'退回起点后方',jump:'投影进度跳变',finish:'抵达终点',timeout:'超时',invalid:'指令非法或程序异常'}[reason];
      events.push({t,type:pass?'finish':reason==='out_of_bounds'?reason:'failure',label});
      const metrics={reason,pass,time:t,progress:clamp(at.s/L,0,1),eta:pass?L/(cfg.maxSpeed*t):null,
        rms:Math.sqrt(sq/(i+1)),peak,smooth:steps?du/steps:null,saturationSeconds:sat*cfg.dt,steps,controlMs:elapsed};
      return {scenarioId:sc.scenarioId,outcome:pass?'pass':'fail',terminationReason:label,metrics,frames,events};
    }
    const [a,b]=pair;
    signals.refL=a;signals.refR=b;
    if(Math.abs(b-a)>=cfg.width*cfg.maxYaw-1e-9 && sat++===0)events.push({t,type:'action',label:'转向指令达到上限'});
    if(!warn&&Math.abs(e)>.75*h){warn=true;events.push({t,type:'warning',label:'偏差超过半宽的 75%'})}
    du+=(a-prior[0])**2+(b-prior[1])**2;prior=[a,b];steps++;
    const l=drive(left,a);
    yield T.engine(58,'motorL',{left,a,l},'drive');
    const r=drive(right,b);
    yield T.engine(58,'motorR',{right,b,r},'drive');
    const dl=(left+l)*cfg.dt/2,dr=(right+r)*cfg.dt/2,turn=(dr-dl)/cfg.width;
    yield T.engine(59,'integrate',{dl,dr,turn});
    x+=(dl+dr)/2*Math.cos(yaw+turn/2);y+=(dl+dr)/2*Math.sin(yaw+turn/2);
    yaw+=turn;left=l;right=r;
    yield T.engine(60,'motion',{x,y,yaw,left,right},'race',61);
  }
}
const avg=(list,key)=>list.length?list.reduce((s,m)=>s+m[key],0)/list.length:null;
export function summary(runs){
  const all=runs.map(r=>r.metrics),ok=all.filter(m=>m.pass),failed=all.filter(m=>!m.pass);
  return {n:all.length,passed:ok.length,invalid:all.filter(m=>m.reason==='invalid').length,
    timeout:all.filter(m=>m.reason==='timeout').length,failedProgress:avg(failed,'progress'),
    eta:avg(ok,'eta'),rms:avg(ok,'rms'),peak:ok.length?Math.max(...ok.map(m=>m.peak)):null,
    smooth:avg(ok,'smooth'),saturationSeconds:avg(ok,'saturationSeconds')};
}
export function compare(a,b){
  if(!a.length||a.length!==b.length||a.some((r,i)=>r.scenarioId!==b[i].scenarioId))throw Error('场次未对齐');
  const x=summary(a),y=summary(b);
  if(x.invalid||y.invalid)throw Error('存在违规，禁止选优');
  const common=a.map((r,i)=>r.metrics.pass&&b[i].metrics.pass);
  const [u,v]=[a,b].map(list=>summary(list.filter((_,i)=>common[i])));
  const delta=[x.passed-y.passed,u.eta-v.eta,v.rms-u.rms,v.smooth-u.smooth,
    x.failedProgress-y.failedProgress,y.timeout-x.timeout];
  return {common:u.n,delta,winner:Math.sign(delta.find(d=>Math.abs(d)>1e-9)||0)};
}
