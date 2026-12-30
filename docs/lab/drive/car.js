// Four independent tire responses feeding the actual Box2D system.
// Derived from Gymnasium's car_dynamics.py and car_racing.py. See NOTICE.md.
import {invoke,nested} from '../calls.js';
import {loadBox} from '../classic/box/physics.js';
import {layout} from './track.js';

const {min,max,abs,sign,sqrt}=Math;
const DT=1/50, MOTOR=40000, INERTIA=1.6, RADIUS=.54;
const event=(key,value)=>({key,value});

export async function kernels(signal){
  const bytes=async name=>{
    const resp=await fetch(new URL(name,import.meta.url),{signal});
    if(!resp.ok)throw Error('Missing driving kernel '+name);
    return resp.arrayBuffer();
  };
  const [road,eye]=await Promise.all(['./road.wasm','./camera.wasm'].map(name=>bytes(name).then(loadBox)));
  return {road,eye};
}

export function reset({road,eye},seed){
  const map=layout(seed);
  const geo=new Float64Array(road.memory.buffer,road.geometry(),map.n*8);
  const flags=new Uint8Array(road.memory.buffer,road.membership(),map.n);
  const state=new Float32Array(road.memory.buffer,road.instruments(),48);
  const screen=eye&&new Float64Array(eye.memory.buffer,eye.polygons(),map.n*17);
  for(const [i,tile] of map.tiles.entries()){
    geo.set(tile.pavement.flat(),8*i);
    if(screen){
      screen.set(tile.pavement.flat(),17*i);
      screen[17*i+8]=Number(!!tile.border);
      if(tile.border)screen.set(tile.border.flat(),17*i+9);
    }
  }
  road.start(map.n,map.x,map.y,map.yaw);
  const s={road,eye,map,flags,state,seed,clock:0,t:0,score:0,points:0,reward:0,
    command:[0,0,0],wheels:Array.from({length:4},()=>({gas:0,omega:0})),
    seen:0,done:false,lap:false,beyond:false,timeout:false};
  if(eye){
    s.pigment=new Uint8Array(eye.memory.buffer,eye.labels(),map.n);
    s.observation=new Uint8Array(eye.memory.buffer,eye.samples(),19*48);
  }
  // Gymnasium initializes each track with an actual zero-input step.
  for(const e of integrate(s))void e;
  capture(s);
  return s;
}

export function capture(s){
  if(!s.eye)return;
  s.pigment.set(s.flags);
  const [x,y,a]=s.state;
  const zoom=.6*Math.max(1-s.clock,0)+2.7*6*Math.min(s.clock,1);
  s.eye.capture(s.map.n,x,y,a,zoom);
  return s.observation;
}

function* tire(s,i){
  const offset=6+10*i,w=s.wheels[i],v=s.state;
  const [steer,gas,brake]=s.command;
  const turn=(i<2?-steer:0)-v[offset+6];
  const motor=sign(turn)*min(abs(turn)*50,3); yield event('motor',[i,motor]);
  const grip=v[offset+9]?400:240; yield event('grip',[i,grip]);
  const vx=v[offset+3],vy=v[offset+4],cx=v[offset+7],sy=v[offset+8];
  const forward=-sy*vx+cx*vy,side=cx*vx+sy*vy; yield event('component',[i,forward,side]);
  w.gas+=min(.1,(i>=2?gas:0)-w.gas); yield event('gas',[i,w.gas]);
  w.omega+=DT*MOTOR*w.gas/INERTIA/(abs(w.omega)+5); yield event('spin',[i,w.omega]);
  if(brake>=.9){
    w.omega=0; yield event('lock',[i,w.omega]);
  }else if(brake>0){
    w.omega-=sign(w.omega)*min(15*brake,abs(w.omega)); yield event('drag',[i,w.omega]);
  }
  let push=82*(RADIUS*w.omega-forward),lateral=-82*side;
  const total=sqrt(push*push+lateral*lateral); yield event('slip',[i,total]);
  if(total>grip){
    push=push/total*grip;lateral=lateral/total*grip; yield event('limit',[i,push,lateral]);
  }
  w.omega-=DT*push*RADIUS/INERTIA; yield event('response',[i,w.omega]);
  const fx=lateral*cx-push*sy,fy=lateral*sy+push*cx;
  invoke('Box2D.motor',()=>s.road.motor(i,motor,fx,fy)); yield event('forces',[i,fx,fy]);
}

export function* integrate(s){
  for(let i=0;i<4;i++)yield* nested('tire',tire(s,i));
  invoke('Box2D.Step',()=>s.road.advance()); yield event('world',s.state.slice(0,6));
  s.clock+=DT;
  const gains=s.state[46]-s.seen; yield event('coverage',[gains,s.state[46]]);
  for(let i=0;i<gains;i++)s.points+=1000/s.map.n;
  s.seen=s.state[46];
}

export function* step(s,controls){
  s.command=Array.from(controls,Math.fround); yield event('action',s.command);
  yield* nested('integrate',integrate(s));
  s.t++;
  const sensor=invoke('capture',()=>capture(s)); yield event('camera',sensor?.length);
  s.points-=.1; yield event('cost',s.points);
  s.lap=s.seen===s.map.n||!!s.state[47]; yield event('lap',s.lap);
  s.beyond=abs(s.state[0])>2000/6||abs(s.state[1])>2000/6; yield event('beyond',s.beyond);
  s.timeout=s.t>=1000; yield event('timeout',s.timeout);
  s.reward=s.beyond?-100:s.points-s.score; yield event('reward',s.reward);
  s.done=s.lap||s.beyond||s.timeout;
  s.score+=s.reward; yield event('return',s.score);
}
