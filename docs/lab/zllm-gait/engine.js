import {cameras,compile,readScene,setupWorld,visuals} from './assets.js';
import {interpreter} from './judge.js';

const copied=a=>Array.from(a);
function check(code,op){
  if(code)throw Error(op+' failed (status '+code+')');
}
function ground(points,x){
  if(x<=points[0][0])return points[0][1];
  for(let i=1;i<points.length;i++){
    if(x<=points[i][0]){
      const [a,b]=points[i-1],[c,d]=points[i];
      return b+(d-b)/(c-a)*(x-a);
    }
  }
  return points.at(-1)[1];
}

// A stop is one host operation or one completed 4 ms exchange. The C control
// call runs atomically. Function probes observe only paths actually executed.
export async function openTrial(options={},fast=true){
  const [world,{e,key},python]=await Promise.all([readScene(options),compile(fast),interpreter()]);
  const {cfg}=world;
  const art=cfg.camera==='off'?null:await visuals(cfg.name);
  const {put,camera,lut}=setupWorld(e,world,art);
  const judge=python.inputs(cfg),{times,values}=judge;
  const constants=new Float64Array([...cfg.pose,...cfg.bias,...cfg.idx,...cfg.beams,...values.subarray(0,14)]);
  if(constants.length!==77)throw Error('Setup ABI');
  put(constants,e.setup());
  const noise=put(values.subarray(14));
  // No JS references into linear memory survive allocations in start.
  e.tap(1);
  if(e.controller_init(cfg.index,cameras.indexOf(cfg.camera))!==cfg.frames)throw Error('Mode mismatch');
  check(e.start(+(cfg.plant==='electric'),cfg.params.voltage,cfg.params.resistance_scale,
                cfg.phase,cfg.delay,noise,lut),'start');

  const b=e.memory.buffer,view=(T,ptr,n)=>new T(b,ptr,n);
  const doubles=(fn,n)=>view(Float64Array,e[fn](),n);
  const q=doubles('qpos',cfg.qpos),drawQ=doubles('draw_pos',cfg.qpos);
  const row=doubles('row',e.row_words()),nav=view(Int32Array,e.nav(),11);
  const eye=view(Uint8Array,e.pixels(),160*120*3),available=new Uint8Array(eye.length);
  const used=new Uint8Array(eye.length),stamp={};
  const observation=e.observation(),packet=e.telemetry();
  const holds=view(Int32Array,e.held(),10),frame=view(Int32Array,e.frame(),10);
  const read=(at,n,T=Float64Array)=>copied(view(T,at,n));
  const f32=(fn,n)=>read(e[fn](),n,Float32Array);
  let i=0,sub=0,last='start',next='begin',tick=-1,flight=0,roll=-1;
  let due=-1,shot=-1,count=0,seen=0,lost=0,imageSeq=0;
  let result=null,stop='',active=-1,prevPhase=-1,accepted=0;
  let heldSeq=0,currentSub=-1;
  const events=[];
  const event=(kind,value)=>events.push({tick:i+1,x:q[0],kind,value});
  function draw(){drawQ.set(q);e.draw(e.time())}
  function complete(){
    judge.log(i,row,q);
    const mode=cfg.index>=4?nav[3]:cfg.index;
    if(mode!==active){event('mode',mode);active=mode}
    const status=doubles('status',40);
    if(mode===6&&status[26]!==accepted){accepted=status[26];event('scan',accepted)}
    if((mode===5||mode===7)&&status[5]!==prevPhase){
      prevPhase=status[5];event(mode===5?'jump':'roll',prevPhase);
    }
    if((mode===5||mode===7)&&i>500){
      for(let j=0;j<8;j++){
        const contact=row[115+j]&7;
        if(!contact)flight++;
        else{
          if(flight>=50&&mode===5)event('flight',flight/2);
          flight=0;
        }
      }
    }
    const fallen=q[2]-ground(cfg.points,q[0])<.245||Math.hypot(q[4],q[5])>Math.sin(Math.PI/8);
    if(mode===7&&roll<0)roll=i;
    const rolling=mode===7&&i-roll>=500&&i-roll<=1750;
    i++;
    if(fallen&&!rolling)stop='fall';
    else if(i===cfg.frames)stop='budget';
    if(e.warning())throw Error('MuJoCo warning at '+i);
    next=stop?'score':'begin';
  }
  function step(){
    if(result)return;
    if(next==='begin'){
      tick=i;sub=0;
      e.tap(1);
      next=times[2*count]===i?'eye_render':'measure';
    }
    last=next;stamp[last]=tick;
    switch(last){
      case 'eye_render':
        if(due>=i)throw Error('Capture scheduling mismatch at '+i);
        draw();camera();
        shot=i;due=times[2*count+1];count++;
        if(due<0)lost++;
        next='measure';break;
      case 'measure':
        check(e.measure(),'hw_network_measure');next='decode';break;
      case 'decode':
        check(e.decode(),'hw_sensors');
        next=shot===i?'expose':'control';break;
      case 'expose':
        // Pair the image with *this* exchange's observation. Only see()
        // reads this pair, after readout + optional jitter.
        e.expose();next='control';break;
      case 'control':
        e.control();
        if(imageSeq!==heldSeq){used.set(available);heldSeq=imageSeq}
        next='encode';break;
      case 'encode':
        e.encode();next=i===due?'see':'dispatch';break;
      case 'see':
        // Like CameraStream.observe(Native): save the held result before
        // processing the arrival for possible use on the NEXT exchange.
        e.see(count,shot*4000);seen++;available.set(eye);imageSeq=count;
        next='dispatch';break;
      case 'dispatch':
        check(e.dispatch(),'hw_network_dispatch');next='motor';break;
      case 'motor':
        check(e.motor(),'hw_network_step');currentSub=sub;next='integrate';break;
      case 'integrate':
        e.integrate();next=++sub===8?'sample':'motor';break;
      case 'sample':
        if(e.sample()!==i+1)throw Error('Misaligned control and mechanical clocks');
        complete();break;
      case 'score':
        result=judge.finish(i);next='done';break;
      default:throw Error(next);
    }
  }
  function cycle(){
    if(result)return;
    const before=i;
    do{step()}while(!result&&(i===before||next==='score'));
  }

  async function rhythm(){
    if(!result||result.rhythm)return;
    const score=await judge.rhythm(i);
    result={...result,rhythm:score.summary,scipy:score.scipy,calls:result.calls.concat(score.calls)};
    last='rhythm';
  }

  // All displayed values are copied at a host stop. draw() writes to a
  // different mjData, so inspecting a stop cannot alter the next contact.
  function inspect(){
    draw();
    if(e.memory.buffer!==b)throw Error('Memory changed after startup');
    const path=read(e.paths(),e.path_count()*3,Int32Array);
    const paths=[];
    for(let j=0;j<path.length;j+=3)paths.push(path.slice(j,j+3));
    const showNew=last==='eye_render'||last==='expose';
    const arrived=!showNew&&(last==='see'||!heldSeq&&imageSeq>0);
    const display=showNew?count:arrived?imageSeq:heldSeq;
    return {
      i,tick,sub,last,next,stamp:{...stamp},motorSub:currentSub,stop,events:events.slice(),result,
      paths,now:e.time(),ground:ground(cfg.points,q[0]),
      camera:{shot,due,count,seen,lost,key:display,raw:showNew,arrived,
        pixels:showNew?eye.slice():arrived?available.slice():heldSeq?used.slice():null,
        held:copied(holds),view:copied(frame)},
      status:read(e.status(),e.live_goal?48:40),nav:copied(nav),compass:e.uses_compass(),
      live:e.live_goal?read(e.live_goal(),e.goal_words()):[],
      loads:e.loads?f32('loads',8):[],use:e.use_view?read(e.use_view(),10,Int32Array):[],
      ref:e.reference?f32('reference',70):[],target:e.target?f32('target',66):[],
      anchors:e.anchors?read(e.anchors(),69):[],
      q:copied(q),row:copied(row),contacts:e.ncon(),
      xyz:doubles('body_pos',cfg.bodies*3).slice(),mat:doubles('body_mat',cfg.bodies*9).slice(),
      goal:read(e.goal(),e.goal_words()),beams:read(e.beams(),19),range:read(e.range(),4,Uint16Array),
      rx:read(e.rx(),160,Uint32Array),tx:read(e.tx(),144,Uint32Array),
      obs:read(observation,77,Float32Array),us:read(observation+308,1,Uint32Array)[0],
      rays:read(observation+312,4,Uint16Array),raysUS:read(observation+320,1,Uint32Array)[0],
      pads:read(observation+324,8,Uint16Array),adc:read(e.adc(),8,Uint16Array),
      request:f32('request',66),cmd:f32('command',66),
      power:read(packet,202),codes:read(packet+1616,132,Uint16Array),
      times:read(packet+1880,132,BigUint64Array).map(Number),
      due:read(e.future(),44,BigUint64Array).map(Number)
    };
  }
  return {
    cfg,key,version:python.build,source:python.texts,inspect,step,cycle,rhythm,
    get i(){return i},get result(){return result},get phase(){return next},
    get events(){return events},get stopped(){return stop},
    get progress(){return {i,last,sub,now:e.time(),x:q[0],active,seen}},
    dispose(){judge.release();e.close()},
    // Low-level access for same-input tests outside the gallery.
    e,row,q,holds,nav,
  };
}
