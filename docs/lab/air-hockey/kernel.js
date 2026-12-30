// Independent vector formulation of the AirHockeyArm-v0 equations.
// Coordinates are metres. The rink's positive x axis points at the open goal.
// A yield reports one completed operation, including the value of a test.
import {invoke,nested} from '../calls.js';
import {pcg} from './random.js';
import {atan2} from './bearing.js';

export const DT=1/30, LIMIT=500;
export const X=.60, Y=.35, BASE=[-.50,0], LINK=[.22,.16,.10];
export const PUCK=.025, MALLET=.028, MOUTH=.05, DRAG=.993;
const [A,B,C]=LINK, GOAL=[X,0], RANGE=[X-MALLET,Y-MALLET];
const {sin,cos,sqrt,abs,max,min,PI}=Math;
const add=([a,b],[x,y])=>[a+x,b+y];
const sub=([a,b],[x,y])=>[a-x,b-y];
const mul=([x,y],s)=>[x*s,y*s];
const div=([x,y],s)=>[x/s,y/s];
const dot=([a,b],[x,y])=>a*x+b*y;
const norm=v=>sqrt(dot(v,v));
const unit=v=>div(v,max(.001,norm(v)));
const direction=r=>[cos(r),sin(r)];
const azimuth=([x,y])=>atan2(y,x);
const clip=(v,b)=>min(b,max(-b,v));
const f32=values=>values.map(Math.fround);
const mark=(key,value)=>({key,value});

function arc(r){
  const n=(r+PI)%(2*PI);
  return (n<0?n+2*PI:n)-PI;
}

export function forward(q){
  const nodes=[BASE];
  let turn=0;
  for(let i=0;i<3;i++){
    turn+=q[i];
    nodes.push(add(nodes[i],mul(direction(turn),LINK[i])));
  }
  return nodes;
}

function observe(s){
  const tip=invoke('forward',()=>forward(s.q))[3];
  return f32([...s.q,...s.rate,...tip,...s.puck,...s.velocity,s.n/LIMIT]);
}

function encode([x,y],fire){
  return f32([clip(x/X,1),clip(y/Y,1),Number(fire)]);
}

function* sense(s){
  s.tests=[];s.reward=0;s.rel=null;s.power=null;
  s.wall=false;s.entered=false;s.request=null;s.target=null;s.axis=null;s.strike=null;
  s.prediction=null;s.aim=null;s.phase='';s.touchAt=null;
  s.input=s.obs; yield mark('read',s.input);
}

function* improved(s){
  const [mx,my,x,y,u,v]=s.input.slice(6,12); yield mark('six',[mx,my,x,y,u,v]);
  const p=[x,y], toPuck=sub(p,[mx,my]);
  const gap=norm(toPuck); yield mark('gap',gap);
  const t=min(.25,2*gap); yield mark('time',t);
  const moving=t>.005 && norm([u,v])>.02; yield mark('moving',moving);
  s.prediction=p;
  if(moving){
    s.tests.push('lead');
    const scale=DRAG**max(1,Math.floor(t/DT)); yield mark('decay',scale);
    s.prediction=add(p,mul(mul([u,v],t),scale)); yield mark('lead',s.prediction);
  }
  const border=[X-PUCK-.01,Y-PUCK-.01];
  s.prediction=s.prediction.map((z,i)=>clip(z,border[i])); yield mark('bound',s.prediction);
  s.aim=[X,abs(y)>.03?-.04*Math.sign(y):0]; yield mark('aim',s.aim);
  const line=unit(sub(s.aim,p)); yield mark('line',line);
  const leadLine=unit(sub(s.aim,s.prediction)); yield mark('leadLine',leadLine);
  const offset=.05*(gap>.25?2:gap>.15?1.4:1); yield mark('offset',offset);
  const setup=sub(s.prediction,mul(leadLine,offset)); yield mark('setup',setup);
  const alignment=dot(unit(toPuck),line); yield mark('alignment',alignment);
  let request=setup;
  const close=gap<.08; yield mark('close',close);
  let fire=close;
  if(close)s.phase='near';
  else{
    fire=gap<.14 && alignment>-.30; yield mark('ready',fire);
    if(fire)s.phase='lined';
    else{
      const detour=gap<.25 && alignment<-.10; yield mark('detour',detour);
      s.phase=detour?'around':'track';
      if(detour){
        const across=mul([-line[1],line[0]],y>0?-.07:.07); yield mark('sideStep',across);
        request=sub(add(p,across),mul(line,1.5*offset)); yield mark('route',request);
      }
    }
  }
  s.tests.push(s.phase);
  const nearSide=abs(y)>Y-.07; yield mark('nearSide',nearSide);
  if(nearSide){
    s.tests.push('side');
    const shift=abs(y)>Y-.04 ? .12 : .07;
    request=add(request,[.05,-Math.sign(y)*shift]); yield mark('side',request);
  }
  const nearBack=x<.10-X; yield mark('nearBack',nearBack);
  if(nearBack){
    s.tests.push('back');
    request=add(request,[.08,0]); yield mark('back',request);
  }
  s.request=[min(RANGE[0],max(BASE[0]-.40,request[0])),clip(request[1],RANGE[1])]; yield mark('request',s.request);
  s.lead=[...s.prediction,s.aim[1],alignment,offset,...setup,...s.request,t];
  s.action=invoke('encode',()=>encode(s.request,fire)); yield mark('plan',s.action);
}

function* initial(s){
  s.request=s.input.slice(8,10); yield mark('follow',s.request);
  s.action=invoke('encode',()=>encode(s.request,false)); yield mark('chase',s.action);
}

function* random(s){
  const sample=()=>invoke('uniform',()=>s.draw(-1,1));
  s.action=f32([sample(),sample(),sample()]); yield mark('sample',s.action);
}

function* command(s){
  s.n+=1; yield mark('count',s.n);
  s.strike=max(0,clip(s.action[2],1)); yield mark('strike',s.strike);
  s.target=RANGE.map((r,i)=>clip(s.action[i],1)*r); yield mark('target',s.target);
  const assist=s.strike>.5; yield mark('assist',assist);
  if(assist){
    s.axis=azimuth(sub(GOAL,s.puck)); yield mark('axis',s.axis);
    const reach=.08+.06*s.strike; yield mark('push',reach);
    s.target=add(s.puck,mul(direction(s.axis),reach)); yield mark('override',s.target);
  }
}

function* inverse(target,axis){
  const local=sub(target,BASE); yield mark('local',local);
  const heading=axis??azimuth(local); yield mark('heading',heading);
  let wrist=sub(local,mul(direction(heading),C)); yield mark('wrist',wrist);
  let r=norm(wrist); yield mark('radius',r);
  if(r>A+B){
    wrist=mul(mul(div(wrist,r),A+B),.97); yield mark('outer',wrist);
    r=.97*(A+B);
  }else if(r<abs(A-B)){
    wrist=mul(wrist,abs(A-B)/max(r,1e-8)*1.03); yield mark('inner',wrist);
    r=1.03*abs(A-B);
  }
  const c=clip((r*r-A*A-B*B)/(2*A*B),1); yield mark('cosine',c);
  const d=-sqrt(max(0,1-c*c));
  const elbow=atan2(d,c); yield mark('elbow',elbow);
  const shoulder=azimuth(wrist)-atan2(B*d,A+B*c); yield mark('shoulder',shoulder);
  const angles=[shoulder,elbow,heading-shoulder-elbow].map(arc); yield mark('angles',angles);
  return angles;
}

function* servo(s){
  s.ik=yield* nested('inverse',inverse(s.target,s.axis));
  for(let i=0;i<3;i++){
    const delta=clip(arc(s.ik[i]-s.q[i]),6*DT); yield mark('delta',[i,delta]);
    s.q[i]+=delta; yield mark('joint',[i,s.q[i]]);
    s.rate[i]=delta/DT; yield mark('rate',[i,s.rate[i]]);
  }
  const tip=invoke('forward',()=>forward(s.q))[3]; yield mark('tip',tip);
  s.tipSpeed=div(sub(tip,s.tip),DT); yield mark('tipSpeed',s.tipSpeed);
  s.tip=tip;
}

function* drift(s){
  s.velocity=mul(s.velocity,DRAG); yield mark('slow',s.velocity);
  s.puck=add(s.puck,mul(s.velocity,DT)); yield mark('move',s.puck);
}

function* impact(s){
  const between=sub(s.puck,s.tip);
  s.distance=norm(between); yield mark('distance',s.distance);
  const touch=s.distance>1e-8 && s.distance<PUCK+MALLET; yield mark('touch',touch);
  if(touch){
    s.touchAt=s.puck;
    const normal=div(between,s.distance); yield mark('normal',normal);
    const clear=PUCK+MALLET-s.distance+.005;
    s.puck=add(s.puck,mul(normal,clear)); yield mark('separate',s.puck);
    const powered=s.axis!==null; yield mark('powered',powered);
    if(powered){
      s.power=2+4*s.strike; yield mark('power',s.power);
      s.velocity=mul(direction(s.axis),s.power); yield mark('launch',s.velocity);
    }else{
      s.rel=dot(sub(s.velocity,s.tipSpeed),normal); yield mark('relative',s.rel);
      if(s.rel<0){
        s.velocity=add(s.velocity,mul(normal,-1.2*s.rel)); yield mark('bounce',s.velocity);
      }
    }
    s.entered=!s.touching; yield mark('fresh',s.entered);
    if(s.entered){
      s.hits+=1; yield mark('hit',s.hits);
      s.reward+=1; yield mark('point',s.reward);
    }
  }
  s.touching=touch;
}

function* rails(s){
  const [x,y]=s.puck;
  const side=abs(y)>Y-PUCK; yield mark('edge',side);
  if(side){
    s.puck[1]=Math.sign(y)*(Y-PUCK-.005); yield mark('sideClamp',s.puck[1]);
    // The reference assigns a negative velocity at both lateral edges.
    s.velocity[1]=-.70*abs(s.velocity[1]); yield mark('sideBounce',s.velocity[1]);
    s.wall=true;
  }
  const right=x>X-PUCK && abs(s.puck[1])>=MOUTH; yield mark('right',right);
  if(right){
    s.puck[0]=X-PUCK-.005; yield mark('rightClamp',s.puck[0]);
    s.velocity[0]=-.70*abs(s.velocity[0]); yield mark('rightBounce',s.velocity[0]);
    s.wall=true;
  }
  const left=x<PUCK-X; yield mark('left',left);
  if(left){
    s.puck[0]=PUCK-X+.005; yield mark('leftClamp',s.puck[0]);
    s.velocity[0]=.70*abs(s.velocity[0]); yield mark('leftBounce',s.velocity[0]);
    s.wall=true;
  }
  if(s.wall){
    s.walls+=1; yield mark('wall',s.walls);
  }
}

function* settle(s){
  s.goal=s.puck[0]>=X-.01 && abs(s.puck[1])<=MOUTH; yield mark('goal',s.goal);
  if(s.goal){
    s.reward+=10; yield mark('bonus',s.reward);
  }
  if(s.velocity[0]>0){
    s.reward+=.05*(s.velocity[0]/3); yield mark('progress',s.reward);
  }
  s.reward-=.01; yield mark('cost',s.reward);
  s.timeout=s.n>=LIMIT; yield mark('timeout',s.timeout);
  s.obs=invoke('observe',()=>observe(s)); yield mark('feedback',s.obs);
  s.score+=s.reward; yield mark('score',s.score);
}

const agents={initial,improved,random};
export function* decision(s){
  yield* nested('sense',sense(s));
  yield* nested(s.kind,agents[s.kind](s));
}

export function* tick(s){
  yield* decision(s);
  yield* nested('step',step(s));
  return s.goal||s.timeout;
}

function* step(s){
  yield* nested('command',command(s));
  yield* nested('servo',servo(s));
  yield* nested('drift',drift(s));
  yield* nested('impact',impact(s));
  yield* nested('rails',rails(s));
  yield* nested('settle',settle(s));
}

export function reset(kind,seed){
  if(!Object.hasOwn(agents,kind)||!Number.isInteger(seed)||seed<0||seed>=20)throw RangeError('Unknown dev trial');
  const rng=pcg(seed),phi=rng(-PI/2,PI/2),radius=rng(.12,.38);
  const puck=add(BASE,mul(direction(phi),radius)).map((z,i)=>clip(z,[X,Y][i]-PUCK-.03));
  const velocity=[rng(-.2,.2),rng(-.2,.2)];
  const start=inverse(add(BASE,[.15,.05]),null);
  let value;
  do{value=start.next()}while(!value.done);
  const q=value.value;
  const s={kind,seed,q,rate:[0,0,0],tip:forward(q)[3],tipSpeed:[0,0],draw:pcg(seed),puck,velocity,
    n:0,score:0,reward:0,touching:false,wall:false,hits:0,walls:0,goal:false,timeout:false,tests:[]};
  s.obs=observe(s);
  return s;
}
