// Gymnasium LunarLander-v3 and BipedalWalker-v3. See Gymnasium-LICENSE.txt
// one level up, Box2D-LICENSE.txt and ../../ant/NumPy-LICENSE.txt.
import {invoke} from '../../calls.js';
const {sin,cos,sqrt,abs,fround:f}=Math;
const width=20,height=400/30;
const rays=Array.from({length:10},(_,i)=>[sin(1.5*i/10)*(160/30),-cos(1.5*i/10)*(160/30)]);

// Start NumPy PCG64 from the two 128-bit parameters for the requested seed.
// The 32-bit bounded draws use their own cached upper half.
function pcg([init,inc]){
  let state=BigInt(init),cached=null;
  const plus=BigInt(inc),a=(2549297995355413924n<<64n)+4865540595714422341n;
  function next(){
    state=BigInt.asUintN(128,state*a+plus);
    const z=BigInt.asUintN(64,(state>>64n)^state),rotation=state>>122n;
    return BigInt.asUintN(64,(z>>rotation)|(z<<(64n-rotation)));
  }
  function u32(){
    if(cached!==null){const u=cached;cached=null;return u}
    const u=next();
    cached=Number(u>>32n);
    return Number(u&0xffffffffn);
  }
  return {
    random:()=>Number(next()>>11n)/9007199254740992,
    span(){let x;do{x=u32()*5}while((x>>>0)===0);return 5+Math.floor(x/4294967296)}
  };
}
function moon(rng){
  const m=Array.from({length:12},()=>rng.random()*(height/2));
  m.fill(height/4,3,8);
  const terrain=Float32Array.from({length:11},(_,i)=>.33*(m[(i+11)%12]+m[i]+m[i+1]));
  return {terrain,launch:[rng.random()*2000-1000,rng.random()*2000-1000]};
}
function field(rng){
  const terrain=new Float32Array(200);
  let y=height/4,dy=0,counter=20,pause=false;
  for(let i=0;i<200;i++){
    if(!pause){
      dy=.8*dy+.01*Math.sign(height/4-y);
      if(i>20)dy+=(2*rng.random()-1)/30;
      y+=dy;
    }
    terrain[i]=y;
    pause=!--counter;
    if(pause)counter=rng.span();
  }
  // The environment draws ten clouds with eleven samples each before
  // applying the starting force. Keep this consumption order in the stream.
  for(let i=0;i<110;i++)rng.random();
  return {terrain,launch:[rng.random()*10-5,0]};
}

export async function loadBox(bytes){
  const stub=()=>8; // WASI EBADF. The physics loop uses no I/O.
  const {instance}=await WebAssembly.instantiate(bytes,{wasi_snapshot_preview1:{
    fd_close:stub,fd_fdstat_get:stub,fd_seek:stub,fd_write:stub,poll_oneoff:stub
  }});
  const e=instance.exports;
  e._initialize();
  return e;
}

function impulse(env,action){
  const rx=(2*invoke('rng.random',()=>env.rng.random())-1)/30,ry=(2*invoke('rng.random',()=>env.rng.random())-1)/30;
  if(!action)return;
  const [x,y,angle]=env.pose,s=sin(angle),c=cos(angle);
  const main=action===2;
  const along=main?4/30+2*rx:rx;
  const side=main?ry:3*ry+(action-2)*12/30;
  const dx=s*along-c*side,dy=-c*along-s*side;
  const power=main?13:.6;
  invoke('kernel.thrust',()=>env.kernel.thrust(-dx*power,-dy*power,main?x+dx:x+dx-s*17/30,main?y+dy:y+dy+c*14/30));
}
function lunarStep(env,action){
  invoke('impulse',()=>impulse(env,action));
  const k=env.kernel;
  const raw=new Float32Array(k.memory.buffer,invoke('kernel.advance',()=>k.advance()),16);
  env.pose=raw.slice(0,9);
  const state=[(raw[0]-10)/10,(raw[1]-(height/4+18/30))/(height/2),
    raw[9]*(width/2)/50,raw[10]*(height/2)/50,raw[2],20*raw[11]/50,raw[12],raw[13]];
  const [x,y,u,v,a,,r,l]=state;
  const potential=-100*sqrt(x*x+y*y)-100*sqrt(u*u+v*v)-100*abs(a)+10*r+10*l;
  let reward=potential-env.potential;
  env.potential=potential;
  if(action===2)reward-=.30;else if(action)reward-=.03;
  if(raw[14]||abs(x)>=1){env.outcome=raw[14]?'impact':'outside';reward=-100}
  if(!raw[15]){env.outcome='landed';reward=100}
  env.state=Float32Array.from(state);
  env.reward=reward;
}
function walkerStep(env,action){
  const k=env.kernel;
  for(let i=0;i<4;i++)invoke('kernel.motor',()=>k.motor(i,Math.sign(action[i])*(i%2?6:4),80*Math.min(abs(action[i]),1)));
  const raw=new Float32Array(k.memory.buffer,invoke('kernel.advance',()=>k.advance()),30);
  env.pose=raw.slice(0,15);
  const [x,y,angle]=raw;
  const state=[angle,2*raw[17]/50,.3*raw[15]*width/50,.3*raw[16]*height/50,
    raw[22],raw[23]/4,raw[24]+1,raw[25]/6,raw[18],
    raw[26],raw[27]/4,raw[28]+1,raw[29]/6,raw[19]];
  for(const [dx,dy] of rays)state.push(invoke('kernel.ray',()=>k.ray(x+dx,y+dy)));
  const potential=130*x/30-5*abs(angle);
  let reward=potential-env.potential;
  env.potential=potential;
  // NumPy 2 preserves the dtype of the Kori policy's scalar action.
  // The other Classic trials use the original double-precision reward.
  for(const a of action){
    const amount=Math.min(abs(a),1);
    reward=env.numpy2?f(f(reward)-f(f(.00035*80)*amount)):reward-.00035*80*amount;
  }
  if(raw[20]||x<0){env.outcome='fell';reward=-100}
  if(x>190*(14/30))env.outcome='finish';
  env.state=Float32Array.from(state);
  env.reward=reward;
}

export function simulateBox(kernel,key,stream,slots){
  const walking=key==='walker',rng=pcg(stream);
  const {terrain,launch}=walking?field(rng):moon(rng);
  new Float32Array(kernel.memory.buffer,kernel.terrain(),terrain.length).set(terrain);
  if(walking && slots instanceof Uint16Array){
    if(slots.length!==407)throw Error('Invalid Box2D reset order');
    new Uint16Array(kernel.memory.buffer,kernel.slotsPtr(),407).set(slots);
  }
  // Mode 3 is for the sequential test harness after a complete teardown.
  kernel.start(!walking?0:slots==='sequential'?3:slots?2:1,...launch);
  const update=walking?walkerStep:lunarStep;
  const env={key,kernel,rng,terrain,launch,pose:null,outcome:null,steps:0,score:0,done:false,
    potential:0,action:null,gait:{phase:1,moving:0,knee:.1},
    step(action){
      this.action=action;this.pending=null;
      invoke(update.name,()=>update(this,action));
      this.steps++;
      this.score+=this.reward;
      if(!this.outcome&&this.steps===(this.limit??(walking?1600:1000)))this.outcome='limit';
      this.done=!!this.outcome;
    }
  };
  // Gymnasium reset advances the world once with no action. This sets the
  // shaping baseline but contributes neither a decision nor a reward.
  update(env,walking?[0,0,0,0]:0);
  env.reward=0;
  return env;
}
