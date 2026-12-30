import {invoke,nested} from '../calls.js';
import {home,limits,add,sub,mul,dot,cross,lerp,norm,unit,frame,advance,evaluate,calibrate} from './motion.js';
import {plan} from './plan.js';
import {solve} from './solver.js';

const onTable=([x,y])=>Math.abs(x)<=1.37 && Math.abs(y)<=.7625;
const over=[0,0,2];
const down=([p,v])=>p[2]<=.02 && v[2]<0;
const depth=(p,bat)=>dot(sub(p,bat.p),bat.n)-.026;
const travel=state=>invoke('advance',()=>advance(state,.001,false));
const mix=(x,y,t)=>x.map((v,i)=>v*(1-t)+y[i]*t);

// Measured end points for the *display* of the incoming shot. The first
// planner only receives the strike. No endpoint is fed back before the bounce.
function inbound({stroke,bounce,ms}){
  let ball=stroke;
  const points=[];
  for(let i=0;i<ms;i++){
    points.push(ball[0]);
    ball=travel(ball);
  }
  const correction=sub(bounce[0],ball[0]);
  return points.map((p,i)=>{
    const t=i/ms;
    return add(p,mul(correction,t*t*(3-2*t)));
  });
}

// Effective inverse mass seen by a 2.7 g ball. J and M are evaluated on
// the actual robot at the interpolated impact, not the planner's ghost.
function inverseMass(mj,axes,pt){
  const {J,M}=invoke('mj_forward + mj_jac + mj_fullM',()=>mj.tensors(axes,pt));
  const matrix=new Float64Array(9);
  for(let j=0;j<3;j++){
    const column=solve(M,J.subarray(j*8,j*8+8));
    for(let i=0;i<3;i++){
      let sum=0;
      for(let k=0;k<8;k++)sum+=J[8*i+k]*column[k];
      matrix[3*i+j]=.0027*sum+Number(i===j);
    }
  }
  return matrix;
}

function rebound(mj,hit,body){
  const [p,v,spin]=hit,n=body.n;
  const point=sub(p,mul(n,.02));
  const bladeV=add(body.v,cross(body.omega,sub(point,body.p)));
  const incoming=sub(sub(v,bladeV),mul(cross(spin,n),.02));
  const closing=dot(n,incoming);
  if(closing>=0)return null;
  const W=inverseMass(mj,body.q,point);
  const system=W.map((v,i)=>v+1.5*(Number(i%4===0)-n[Math.floor(i/3)]*n[i%3]));
  let dv=Array.from(solve(system,sub(mul(incoming,-1),mul(n,.8*closing))));
  const tangent=sub(dv,mul(n,dot(n,dv)));
  if(norm(tangent)>.65*dot(n,dv)){
    const direction=add(n,mul(unit(tangent),.65));
    const effective=[0,1,2].map(i=>dot(W.subarray(3*i,3*i+3),direction));
    dv=mul(direction,-1.8*closing/dot(n,effective));
  }
  return [p,add(v,dv),sub(spin,mul(cross(n,dv),75))];
}

export function ready(shot){
  calibrate();
  const q=evaluate([],0);
  return {ms:0,shot,q,bat:frame(q),p:shot.stroke[0],path:[],frames:[],moves:[],seen:0,
    peakSpeed:0,peakRatio:0,ratios:new Float64Array(8),offset:null,hit:-1,collision:-1,
    result:null,landing:null,clearance:null,closest:null,op:'ready'};
}
function servo(s,t,measure=true){return invoke('servo',()=>move(s,t,measure))}
function move(s,t,measure){
  const q=evaluate(s.moves,t),cmd=evaluate(s.moves,t,false);
  s.ms=t;s.q=q;s.frames.push(q);
  s.bat=frame(q);
  if(!measure)return;
  s.peakSpeed=Math.max(s.peakSpeed,norm(s.bat.v));
  for(let j=0;j<32;j++){
    const group=j>>3;
    s.ratios[group]=Math.max(s.ratios[group],Math.abs(cmd[j])/limits[j]);
    s.ratios[group+4]=Math.max(s.ratios[group+4],Math.abs(q[j])/limits[j]);
  }
}
function point(s,p){s.p=p;s.path.push(p)}
function meet(s,old,before,ball,fraction){
  const p=lerp(before[0],ball[0],fraction);
  const v=lerp(before[1],ball[1],fraction);
  const bat={q:mix(old.q,s.q,fraction)};
  for(const field of ['p','v','omega','n'])bat[field]=lerp(old.bat[field],s.bat[field],fraction);
  bat.n=unit(bat.n);
  s.offset=norm(sub(sub(p,bat.p),mul(bat.n,.026)));
  s.closest=p;
  return {impact:[p,v,before[2]],bat};
}
function event(op,props={}){return {op,...props}}

// Evaluate one rally causally. The routine is suspended whenever a sensor,
// controller, servo, impact or scoring operation completes.
export function* rally(s,mj){
  const shot=s.shot,t0=shot.ms;
  s.seen=1;
  const input=invoke('read_strike',()=>shot.stroke);
  yield event('strike',{obs:input});
  s.moves=yield* nested('act',plan([],input,0));
  s.initial=s.moves;
  const path=invoke('observed_path',()=>inbound(shot));
  for(let t=0;t<t0;t++){
    servo(s,t);
    point(s,path[t]);
    if(t%8===7||t===t0-1)yield event('approach');
  }

  const sample=invoke('read_bounce',()=>shot.bounce);
  servo(s,t0);point(s,sample[0]);
  s.seen=2;
  s.moves=yield* nested('act',plan(s.moves,sample,t0));
  const end=Math.max(t0+701,420+Math.max(...s.moves.map(p=>p.start+p.width+p.rise)));
  let incoming=sample,prev=depth(sample[0],s.bat),second=false,crossed=false;
  let provisional='miss',flying=null;
  for(let j=1;j<=400;j++){
    const old={q:s.q,bat:s.bat};
    if(!crossed && incoming[0][2]<.02&&incoming[1][2]<0&&onTable(incoming[0]))second=true;
    const before=incoming;
    incoming=travel(before);
    servo(s,t0+j);
    const next=depth(incoming[0],s.bat);
    if(!crossed&&prev>0&&next<=0){
      crossed=true;
      if(second){
        provisional='second_bounce';
        yield event('second');
      }else{
        const {impact,bat}=invoke('interpolate_contact',()=>meet(s,old,before,incoming,prev/(prev-next)));
        s.p=impact[0];
        yield event('cross');
        if(s.offset<=.08){
          flying=invoke('impact',()=>rebound(mj,impact,bat));
          if(flying){
            s.hit=j;s.contact=flying[0];s.impactSpeed=norm(bat.v);
            point(s,flying[0]);
            yield event('hit',{ball:flying});
            break;
          }
        }
      }
    }
    point(s,incoming[0]);
    prev=next;
    if(j%8===0)yield event('follow');
  }

  if(flying){
    const forward=flying[1][0]>0;
    provisional=forward?'short':'backward';
    const flightStart=s.ms;
    for(let j=1;j<=1200&&!down(flying);j++){
      const before=flying[0];
      flying=travel(flying);
      const now=flying[0];
      const t=flightStart+j;
      // Keep moving the arm until the ball lands. The limit test
      // has its own fixed horizon in the published referee.
      servo(s,t,t<end);
      point(s,now);
      if(forward&&s.clearance==null&&now[0]>=0){
        s.clearance=before[2]-before[0]*(now[2]-before[2])/(now[0]-before[0])-.1725;
        provisional=s.clearance<0?'net':'long';
        yield event('net');
      }
      if(down(flying)&&provisional==='long'){
        s.landing=lerp(before,now,(.02-before[2])/(now[2]-before[2]));
        provisional=onTable(s.landing)&&s.landing[0]>0?'in':'out';
        yield event('land');
      }
      if(j%8===0)yield event('return');
    }
  }
  for(let t=s.frames.length;t<end;t++){
    servo(s,t);
    if(t%12===0)yield event('brake');
  }
  s.peakRatio=Math.max(...s.ratios);
  if(s.peakRatio>1.000001 || s.peakSpeed>19.8)provisional='limits';
  if(provisional==='limits'&&s.contact){
    // The published scorer does not launch a return after failed motion limits.
    s.clearance=s.landing=null;
  }
  yield event('bounds');
  // The upstream fast audit only considers otherwise legal returns. It
  // rechecks the complete incoming and outgoing track, including braking.
  if(provisional==='in'){
    for(let t=0;t<s.frames.length;t++){
      const code=invoke('mj_fwdPosition',()=>mj.contact(s.frames[t],s.path[t]||over,t-t0-s.hit));
      s.audited=t+1;
      if(code){
        s.collision=t;
        provisional=['','early','repeat','body','collision'][code];
        break;
      }
    }
    yield event('audit',{provisional});
  }
  s.result=provisional;
  yield event('result');
  return true;
}
