// Copyright 2026 Garena Online Private Limited. Apache-2.0, see LICENSE.txt.
// Adapted from sail-sg/envpool v1.4.0, _paddle.py and _paths.py. We use
// discrete controls, one frame per step and measured object coordinates.
// The UI consumes the actual operations in order, including skipped branches.
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const round=x=>x%1===.5||x%1===-.5?2*Math.round(x/2):Math.round(x);
export function reflect(x,lo,hi){
  const width=hi-lo, period=2*width;
  return hi-Math.abs(((x-lo)%period+period)%period-width);
}
const speeds=[-2,-1.5,-1,-.5,.5,1,1.5,2];
const best=(choices,loss)=>choices.reduce((a,b)=>loss(b)<loss(a)?b:a);
const fixed=v=>v==null?'—':v.toFixed(1);
const actions=[0,-1,1];
export function create(game){
  const pong=game==='pong';
  const [center,gain,decay,lo,hi]=pong?[103.3,-5.78,.70,32,198]:[107.1,5.75,.49,16,152];
  return {pong,center,gain,decay,lo,hi,sprite:center,dial:0,target:center,contact:null,prev:null,
    flight:[],fast:false,narrow:false,offset:0,shot:null,rallies:0,tried:new Map(),remaining:0,
    second:false,cleared:false,nudge:0,hit:0,projection:null,command:0,dx:0,dy:0};
}
// Fit the horizontal ray and snap the vertical slope to an observed speed.
function intercept(s,t){
  const flight=s.flight;
  const [ax,ay,at]=flight.findLast(([x,y])=>x>12&&x<148&&y<184)??flight.at(-1);
  const vx=best(s.fast?[-2,2]:speeds,v=>flight.reduce((sum,[x,,i])=>sum+(reflect(ax+v*(i-at),8,152)-x)**2,0));
  const slope=flight.reduce((sum,[,y,i])=>sum+(i-at)*(y-ay),0)/flight.reduce((sum,[,,i])=>sum+(i-at)**2,0);
  const vy=s.fast?3.375:best([1,1.5,2,3.375],v=>Math.abs(v-slope));
  const clear=flight.filter(([,y])=>y<187);
  const yend=clear.length?clear.reduce((a,[,y,i])=>a+y+vy*(t-i),0)/clear.length:flight.at(-1)[1];
  const wait=Math.ceil((187.5-yend)/vy);
  return {hit:reflect(ax+vx*(t-at+wait),8,152),wait,vx,vy};
}
function side(s,bricks,x,vy){
  const count=bricks.length;
  if(count!==s.remaining){
    if(s.remaining<54&&count>80&&s.rallies)s.second=true;
    s.tried.clear();s.remaining=count;s.rallies=s.nudge=0;
  }
  s.rallies++;
  if(!count){s.cleared=s.second;return 0}
  if(s.rallies%6===3)s.nudge=1;
  else if(s.rallies%6===0)s.nudge=-1;
  const sector=round(x/4);
  const tries=d=>s.tried.get(sector+','+d)??0;
  const loss=d=>{
    let error=Infinity;
    for(const b of bricks){
      const y=60+6*Math.floor(b/18),col=12+8*(b%18);
      for(const distance of [188-y,188-66+y]){
        const ray=x+d*Math.min(2,vy)*(distance/vy);
        error=Math.min(error,Math.abs(reflect(ray,8,152)-col));
      }
    }
    return error+9*tries(d);
  };
  const d=loss(-1)<=loss(1)?-1:1,n=tries(d);
  s.tried.set(sector+','+d,n+1);
  s.offset=2-1.25*Math.floor((n+2)/5)+.25*((n+2)%5);
  return d;
}
function turn(s,t){
  const {lo,hi,center,gain,decay}=s;
  const wait=(s.contact??0)-t;
  if(wait<=1||wait>4){
    const error=(s.target-center)/gain-s.dial;
    return Math.abs(error)<.5?0:Math.sign(error);
  }
  // Enumerate all 3^(wait-1) discrete command sequences in upstream order.
  let move=0,min=Infinity;
  const target=clamp(s.target,lo,hi);
  function plan(i,off,end,first){
    end+=clamp(center+gain*(s.dial+off),lo,hi)*((1-decay)*decay**(wait-1-i));
    if(i<wait-1){
      for(const d of actions)plan(i+1,off+d,end,i?first:d);
    }else{
      end+=s.sprite*decay**wait;
      const risk=s.pong?0:Math.max(0,Math.abs(end-s.hit)-(7-2*Number(s.narrow)));
      const cost=Math.abs(end-target)+4*risk;
      if(cost<min){min=cost;move=first}
    }
  }
  plan(0,0,0,0);
  return move;
}
export function* trace(s,frame,t,bricks=[]){
  const [x,y,,width]=frame;
  const sighted=x!=null;
  s.dx=s.dy=0;
  yield {line:0,value:sighted?'x = '+fixed(x)+'  y = '+fixed(y):'∅'};
  if(!s.pong&&!s.cleared&&s.sprite>32&&s.sprite<130&&Math.abs(s.center+s.gain*s.dial-s.sprite)<.5&&(!sighted||y<175)&&width>11&&width<18)s.narrow=width<14;
  if(sighted&&!s.cleared){
    if(s.prev&&t-s.prev[2]<=24){
      s.dx=(x-s.prev[0])/(t-s.prev[2]);s.dy=(y-s.prev[1])/(t-s.prev[2]);
    }
    s.prev=[x,y,t];
    yield {line:1,value:'Δx = '+fixed(s.dx)+'  Δy = '+fixed(s.dy)};
  }
  if(s.pong){
    if(s.dx>.5){
      const speed=clamp(round(s.dx),1,4);
      const wait=Math.ceil((140-round(x))/speed);
      yield {line:2,value:wait+' f'};
      const hit=reflect(y+wait*round(s.dy),34,195);
      s.projection={hit,wait,vx:speed,vy:round(s.dy)};
      yield {line:3,value:fixed(hit)+' px'};
      s.target=hit+(hit<114?-7.5:7.5);s.contact=t+wait;
    }else if(s.dx<-.5){s.target=114;s.contact=null;s.projection=null}
  }else if(s.cleared){s.target=16;s.contact=null}
  else if(!sighted){
    if(s.nudge*s.dial>=16.58){s.nudge=0;s.target=80}
  }else{
    if(!s.flight.length||t-s.flight.at(-1)[2]>1||s.dy<0)s.flight=[s.prev];
    else{
      s.flight.push(s.prev);
      if(t-s.flight[0][2]>16)s.flight.shift();
    }
    const [,y0,t0]=s.flight[0];
    if(s.dy>0&&s.flight.length>=2){
      if(t-t0>=4&&y<185)s.fast=(y-y0)/(t-t0)>2.75;
      s.projection=intercept(s,t);
      const {hit,wait,vy}=s.projection;
      yield {line:2,value:fixed(hit)+' px · '+wait+' f'};
      if(s.shot==null&&t-t0>=8&&y>=132)s.shot=side(s,bricks,hit,vy);
      yield {line:3,value:s.shot==null?'—':s.shot+' × '+s.offset+' px'};
      s.hit=hit+2*Number(s.narrow);
      s.target=s.hit-(s.shot||0)*s.offset;
      s.contact=t+wait;
    }else if(s.dy<0){
      if(s.nudge&&s.dial*s.nudge<16.58)s.target=s.center+25*s.gain*s.nudge;
      else {s.nudge=0;s.target=80}
      s.contact=s.shot=s.projection=null;
    }
  }
  yield {line:4,value:fixed(s.target)+' px'};
  const d=turn(s,t);
  s.command=d===0?(!sighted||s.cleared?1:0):d>0?3:4;
  yield {line:5,value:['NOOP','FIRE','UP','RIGHT','LEFT'][s.command]};
  const setting=clamp(s.center+s.gain*s.dial,s.lo,s.hi);
  s.sprite=setting+s.decay*(s.sprite-setting);
  yield {line:6,value:fixed(s.sprite)+' px'};
  s.dial=clamp(s.dial+d,-16.58,16.58);
  yield {line:7,value:fixed(s.dial)};
}
