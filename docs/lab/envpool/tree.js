import {invoke} from '../calls.js';
// Staged two-step tree search in HalfCheetah. The rollout world is private.
// No action, score or trajectory is read from the original evaluations.
import {bestEight} from './rank.js';
import {noise} from '../ant/normal.js?v=tree';

const {PI,exp,fround}=Math;
const tau=2*PI;
const deltas=[-.1,.1,-.25,.25,-.5,.5,-.75,.75,-1,1];
const blocks=[[.15,64],[.35,128],[.7,192]];
const corners=Array.from({length:64},(_,i)=>[1,0,2,3,4,5].map(b=>(i>>b&1)?1:-1));
const clip=v=>Math.max(-1,Math.min(1,v));
const vector=a=>Array.from(a,x=>x.toFixed(3)).join(', ');

function scaled(raw,amplitude,bias) {
  const out=raw.slice();
  out[0]-=1.8;out[1]-=1.1;
  for(let i=8;i<32;i++)out[i]*=amplitude;
  out[6]+=bias;out[7]+=bias;
  return out;
}

// All the plans for this decision have the same gait and oscillator phase.
// Their predicted joint angles differ, so feedback is recomputed in each one.
function oscillator(raw,start,math,dot) {
  const {sin,cos}=math;
  const f=raw.slice(0,2).map(v=>.5+4.5*(1/(1+exp(-v))));
  let p=start,next;
  const targets=[];
  for(let i=0;i<15;i++){
    for(let k=0;k<10;k++)p=(p+tau*f[sin(p)>0?1:0]*.005)%tau;
    if(!i)next=p;
    const waves=[1,sin(p),cos(p),sin(2*p),cos(2*p)];
    targets.push(Array.from({length:6},(_,j)=>waves.reduce((s,x,k)=>dot(x,raw[2+6*k+j],s),0)));
  }
  return {next,targets};
}
function baseline(qpos,target,single){
  return target.map((x,j)=>{
    const u=clip(8*(x-qpos[3+j]));
    return single?fround(u):u;
  });
}

function proposals(base,normal) {
  const list=[base];
  for(let j=0;j<6;j++)for(const delta of deltas){
    const u=base.slice();
    u[j]=clip(u[j]+delta);
    list.push(u);
  }
  if(normal)for(const [sigma,n] of blocks)
    for(let i=0;i<n;i++)list.push(base.map(x=>clip(x+sigma*normal())));
  return list.concat(corners);
}

const observed=d=>({pos:d.qpos.slice(),vel:d.qvel.slice(),time:d.time});

function simulate(d) {
  function advance(u) {
    const x=d.qpos[0];
    d.ctrl.set(u);
    d.imagine(d.time);
    let cost=0;
    for(let j=0;j<6;j++)cost+=u[j]*u[j];
    return (d.qpos[0]-x)/.05-.1*cost;
  }

  const action=new Float64Array(6);
  function score(state,u,targets,offset) {
    d.qpos.set(state.pos);d.qvel.set(state.vel);
    d.ctrl.set(u);
    d.imagine(state.time);
    let cost=0;
    for(let j=0;j<6;j++)cost+=u[j]*u[j];
    let reward=(d.qpos[0]-state.pos[0])/.05-.1*cost;
    const after=offset===0?{state:observed(d),reward}:null;
    for(let k=1;k<14;k++){
      const target=targets[k+offset];
      for(let j=0;j<6;j++)action[j]=fround(clip(8*(target[j]-d.qpos[3+j])));
      reward+=advance(action);
    }
    return {first:after,value:reward+.5*d.qvel[0]};
  }
  return score;
}

export function tree(d,starts,rng,scratch,inspect) {
  const slow=scaled(starts.raw,1.15,.15),fast=scaled(starts.raw,1.18,.2);
  const simulateOne=simulate(scratch);
  let normal,phase,step,total,reward,seed;
  function reset(start) {
    seed=Number.isInteger(start)&&start>=100&&start<=104?start:100;
    const initial=starts.resets[seed-100];
    d.reset();d.qpos.set(initial.slice(0,9));d.qvel.set(initial.slice(9));d.forward();
    phase=step=total=reward=0;normal=noise(...rng[seed-100]);
  }
  function* tick() {
    const raw=step>=300&&step<900?fast:slow;
    yield {line:0,value:(step+1)+' / 1000 · '+(raw===fast?'1.18':'1.15')+'×'};
    const {next,targets}=invoke('oscillator',()=>oscillator(raw,phase,d.math,scratch.math.fma));
    const base=invoke('baseline',()=>baseline(d.qpos,targets[0],false));
    yield {line:1,value:vector(base)};
    const choices=invoke('proposals',()=>proposals(base,normal));
    yield {line:2,value:choices.length.toString()};
    const state=invoke('observed',()=>observed(d));
    // Clipping may produce identical actions. Reuse their rollout, retaining
    // every index and its multiplicity in the original eight-way selection.
    const unique=new Map();
    const candidates=choices.map((u,i)=>{
      const key=u.join();
      if(!unique.has(key))unique.set(key,invoke('simulateOne',()=>simulateOne(state,u,targets,0)));
      return {i,u,result:unique.get(key)};
    });
    const root=candidates.map(c=>c.result.value);
    yield {line:3,value:Math.max(...root).toFixed(5)};
    const top=invoke('bestEight',()=>bestEight(root)).map(i=>candidates[i]);
    yield {line:4,value:top.map(x=>x.i).join(', ')};
    const children=top.map(({result:{first}})=>{
      const nextBase=invoke('baseline',()=>baseline(first.state.pos,targets[1],true));
      return invoke('proposals',()=>proposals(nextBase));
    });
    yield {line:5,value:children.length+' × '+children[0].length};
    let winner,which,best=-Infinity;
    const branches=new Map(),values=[];
    for(let i=0;i<8;i++){
      const {first}=top[i].result;
      if(!branches.has(first)){
        const seen=new Map();
        branches.set(first,children[i].map(u=>{
          const key=u.join();
          if(!seen.has(key))seen.set(key,first.reward+invoke('simulateOne',()=>simulateOne(first.state,u,targets,1)).value);
          return seen.get(key);
        }));
      }
      const scores=branches.get(first);
      for(let j=0;j<scores.length;j++){
        if(scores[j]>best){best=scores[j];winner=top[i];which=i*125+j}
        if(inspect)values.push(scores[j]);
      }
    }
    if(inspect)inspect({choices,top:top.map(c=>c.i),root,values,which});
    yield {line:6,value:best.toFixed(5)};
    const u=winner.u.map(fround);
    yield {line:7,value:vector(u)};
    const previous=d.qpos[0];
    invoke('d.ctrl.set',()=>d.ctrl.set(u));invoke('d.step',()=>d.step(5));invoke('d.post',()=>d.post());
    phase=next;step++;
    const velocity=(d.qpos[0]-previous)/.05;
    yield {line:8,value:velocity.toFixed(4)+' m/s'};
    const cost=fround(fround(.1)*u.reduce((s,v)=>fround(s+fround(v*v)),0));
    reward=velocity-cost;total+=reward;
    yield {line:9,value:reward.toFixed(6)};
    return step===1000;
  }
  const metrics=()=>({seed,moves:step,score:total,reward,phase,over:step===1000});
  return {data:d,dt:.05,reset,tick,limitAdvance:true,metrics,detail:()=>({pool:metrics()})};
}

export function explainTree(t){
  const rows=[
    ['gait = choose_swing(step, 300, 900)',t('Use a swing amplitude of 1.15× and front-leg bias of 0.15 up to step 299. Use 1.18× and 0.20 for steps 300–899. Switch back at 900.','第 0–299 步用 1.15 倍摆幅和 0.15 的前腿偏置，第 300–899 步改为 1.18 倍和 0.20，第 900 步换回。')],
    ['base, phase = pd_cpg(gait, obs, phase)',t('Read 17 numbers from the torso and legs. The gait generates six targets. Multiply each joint angle error by eight and clip it to the motor range.','读取躯干和腿的 17 个数。节律发生器给出 6 个目标角，每个关节的角度误差乘以 8，再限制到驱动器的范围内。')],
    ['moves = candidates(base, rng)',t('Start from the base action. Add 60 single-joint changes, 384 Gaussian perturbations and all 64 combinations of full forward and reverse motor commands.','从基础动作出发，加入 60 个只改一个关节的动作、384 个高斯扰动和 64 种电机正反向满幅组合。')],
    ['scores = rollout(moves, horizon=14)',t('For each first move, simulate 13 more feedback steps. Score forward speed minus motor effort, plus half the final horizontal speed. Each rollout starts in a separate copy of the current state. The value shows the maximum score.','每个首步动作之后再用反馈策略走 13 步。将前进速度减去驱动代价，逐步累加，再加一半的末速度。试走从当前状态的副本开始。这里显示最高分。')],
    ['top = argsort(scores)[-8:]',t('Keep the eight highest scoring first moves. A number here is an index in the 509 proposals, starting at zero. Clipped proposals can be identical.','保留分数最高的 8 个首步动作。这里的数字是从 0 开始的候选编号，限幅后可能有相同动作。')],
    ['next_moves = second_actions(top)',t('Predict the positions and speeds after each of these eight moves. Build 125 second moves per branch from its new joint angles, without drawing more random noise.','分别预测 8 个首步动作之后的位置和速度。根据新的关节角，各生成 125 个第二步候选，这次不加入随机扰动。')],
    ['tree_scores = score_branches(next_moves)',t('Each branch earns the first reward plus a fresh 14-step rollout and a speed bonus. The value shown is the highest of 1,000 scores.','每个分支得分为首步奖励加上从第二步开始的 14 步试走成绩和速度奖励。这里显示 1,000 个分数中的最大值。')],
    ['a = float32(moves[top[argmax(tree_scores) // 125]])',t('The winning second move identifies a branch. Send only its first action to the robot. On the next reading the planner can choose a different continuation.','获胜的第二步确定所属分支，机器人只执行该分支的第一步。下一次读数后重新规划，可能改选其他动作。')],
    ['vx = advance_and_measure(a, 5)',t('Advance the actual robot by five 10 ms MuJoCo steps. Divide forward displacement by 0.05 seconds.','让当前机器人在 MuJoCo 中前进 5 个 10 毫秒的物理步，用水平位移除以 0.05 秒。')],
    ['reward = vx - .1 * sum(a**2)',t('The episode adds up 1,000 real step rewards. Planning bonuses never enter this total.','每局把实际执行的 1,000 步奖励相加。试走时的速度奖励不计入本局总分。')]
  ];
  return {lines:rows.map(r=>r[0]),guide:{title:t('Which first move leaves a good second move?','哪一步能为下一步留下更好的选择？'),
    summary:t('The robot tests 509 first moves and 1,000 continuations before moving for 50 ms. The browser computes these trials locally, so a run can take several minutes.','每前进 50 毫秒，机器人先试走 509 个首步动作和 1,000 种后续选择。所有试走都在浏览器里计算，完整运行可能需要几分钟。'),notes:rows.map(r=>r[1])}};
}
