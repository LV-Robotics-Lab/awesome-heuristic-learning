import {invoke,nested} from '../../calls.js';
// Live numerical equivalents of Jiayi Weng's pinned policies. No actions
// or states are loaded. The generator pauses after each displayed operation.
import {trials} from './parameters.js';
const {abs,min,max,PI,sin}=Math;
const clip=(x,r=1)=>invoke('clip',()=>max(-r,min(r,x)));
const fmt=x=>x.toFixed(4);
const show=x=>Array.from(x,v=>v==null?'—':fmt(v)).join('  ');
const at=(line,value)=>({line,value});
const advance=(env,u)=>{
  invoke('env.step',()=>env.step(u));
  return 'r = '+fmt(env.reward)+'   ∑ = '+fmt(env.score);
};

function* lunar(env,c){
  const [x,y,vx,vy,a,w,L,R]=env.state;
  yield at(0,show([x,y,vx,vy,a,w])+'   '+L+' '+R);
  const tilt=clip(c.angle_x_gain*x+c.angle_vx_gain*vx,c.angle_target_limit);
  yield at(1,fmt(tilt));
  let turn=c.angle_control_gain*(tilt-a)-c.angular_velocity_gain*w;
  yield at(2,fmt(turn));
  const goal=c.hover_x_gain*abs(x);
  let lift=c.hover_y_gain*(goal-y)-c.vertical_velocity_gain*vy;
  yield at(3,fmt(lift));
  if(L||R){
    turn=-c.angular_velocity_gain*w;
    lift=-c.contact_descent_gain*vy;
  }
  yield at(4,(L||R?'True':'False')+' · '+show([turn,lift]));
  let u,index=5;
  if(c.structural_contact_landing_mode){
    if(L&&R)u=0;
    else if(L!==R&&abs(a)>.05)u=a<0?3:1;
    if(u!==undefined)env.pending=u;
    yield at(index++,u===undefined?'—':'u = '+u);
    if(u===undefined){
      const near=y<c.low_altitude_y&&abs(vx)<.08&&abs(a)<.1;
      if(near){
        turn*=.55;
        lift+=.04;
      }
      yield at(index,(near?'True':'False')+' · '+show([turn,lift]));
    }
    index++;
  }
  if(u===undefined){
    const d=c.engine_deadband;
    u=lift>abs(turn)&&lift>d?2:turn< -d?3:turn>d?1:0;
    env.pending=u;
    yield at(index,'u = '+u);
  }
  yield at(index+1,invoke('advance',()=>advance(env,u)));
}

function* rhythm(env,c){
  const [a,w]=env.state;
  yield at(0,show([a,w]));
  const n=max(2,c.gait_period);
  const s=invoke('sin',()=>sin(2*PI*(env.steps%n)/n));
  yield at(1,fmt(s));
  const h=-c.hull_angle_gain*a-c.hull_velocity_gain*w;
  yield at(2,fmt(h));
  const hips=[-c.hip_amplitude*s+h,c.hip_amplitude*s+h];
  yield at(3,show(hips));
  const knees=s>0?[c.knee_drive,c.stance_knee]:[c.stance_knee,c.knee_drive];
  yield at(4,show(knees));
  const u=Float32Array.from([hips[0],knees[0],hips[1],knees[1]],v=>clip(v));
  yield at(5,show(u));
  yield at(6,invoke('advance',()=>advance(env,u)));
}

function* gait(env,c){
  const g=env.gait,m=g.moving,s=1-m,M=4+5*m,S=4+5*s;
  const H=[null,null],K=[null,null];
  if(!env.steps)g.knee=c.walker_support_knee_angle;
  yield at(0,'phase = '+g.phase+'   m = '+m+'   s = '+s);
  const obs=env.state,[a,w,v,vy]=obs;
  yield at(1,show([a,w,v,vy])+'   '+obs[M+4]+' '+obs[S+4]);

  // Separate tests are intentional. A single observation can trigger
  // more than one transition before the motor commands are assembled.
  if(g.phase===1){
    H[m]=c.walker_moving_hip_target;
    K[m]=c.walker_moving_knee_target;
    g.knee+=c.walker_support_increment;
    if(v>c.walker_speed)g.knee+=c.walker_support_increment;
    K[s]=g.knee=min(g.knee,c.walker_support_knee_angle);
    yield at(2,show([H[m],K[m],K[s]]));
    if(obs[S]<c.walker_support_behind_threshold)g.phase=2;
    yield at(3,'hip = '+fmt(obs[S])+'   phase = '+g.phase);
  }
  if(g.phase===2){
    H[m]=c.walker_put_down_hip_target;
    K[m]=c.walker_support_knee_angle;
    K[s]=g.knee;
    yield at(4,show([H[m],K[m],K[s]]));
    if(obs[M+4]>.5){
      g.phase=3;
      g.knee=min(obs[M+2],c.walker_support_knee_angle);
    }
    yield at(5,'contact = '+obs[M+4]+'   phase = '+g.phase);
  }
  if(g.phase===3){
    K[m]=g.knee;
    K[s]=c.walker_push_off_knee_target;
    yield at(6,show([K[m],K[s]]));
    if(obs[S+2]>c.walker_push_off_knee_switch||v>c.walker_overspeed_switch*c.walker_speed){
      g.phase=1;
      g.moving=s;
    }
    yield at(7,'phase = '+g.phase+'   m = '+g.moving);
  }
  const hip=H.map((target,i)=>target==null?0:c.walker_hip_gain*(target-obs[4+5*i])-c.walker_hip_damping*obs[5+5*i]);
  yield at(8,show(hip));
  const knee=K.map((target,i)=>target==null?0:c.walker_knee_gain*(target-obs[6+5*i])-c.walker_knee_damping*obs[7+5*i]);
  yield at(9,show(knee));
  const balance=c.walker_hull_angle_gain*(0-a)-c.walker_hull_angular_velocity_gain*w;
  for(let i=0;i<2;i++){
    hip[i]-=balance;
    knee[i]-=c.walker_vertical_damping*vy;
  }
  yield at(10,show([...hip,...knee]));
  const u=Float32Array.from([hip[0],knee[0],hip[1],knee[1]],z=>clip(c.walker_action_scale*z));
  yield at(11,show(u));
  yield at(12,invoke('advance',()=>advance(env,u)));
}
export function* tickBox(env,id){
  const c=trials[env.key][id].config;
  if(env.key==='lunar')yield* nested('lunar',lunar(env,c));
  else if(c.structural_state_machine_walker)yield* nested('gait',gait(env,c));
  else yield* nested('rhythm',rhythm(env,c));
  return env.done;
}
