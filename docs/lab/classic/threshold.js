// Browser translation of treeyeert's six-line Acrobot controller.
// The original is shown separately, even when a counterfactual is selected.
import {invoke,nested} from '../calls.js';
import {observe,height} from './dynamics.js?v=torque';

export const article='https://seventianyu.github.io/content/Six_Lines_of_Python_Beat_a_Neural_Network_Why_52.html';
export const digest='7fad4a54100e74b19f831124c83029e0770cc5aae808b6e6e9a626e6cde16ab0';

function* action(env,obs,t){
  const [,s,d,,u,v]=obs;
  const measure=x=>x.toFixed(3);
  yield {line:1,value:'s '+measure(s)+'   d '+measure(d)+'   u '+measure(u)+'   v '+measure(v)};
  const score=v-u+3*s+(u+v)*d;
  let a=score>0?1:-1;
  yield {line:2,value:measure(score)+' → '+(a>0?'+1':'−1')};
  const k=env.threshold??52;
  const flip=t>=k && a*v<-.75 && d>=-.875;
  yield {line:3,value:k===Infinity?'off':t<k?'t < '+k:'a·v '+measure(a*v)+(a*v<-.75?'   d '+measure(d):'')+' → '+flip};
  if(flip){
    a=-a;
    env.preview=a;
    env.reversed=true;
    ++env.flips;
    yield {line:4,value:'a = '+(a>0?'+1':'−1')};
  }
  env.pending=1+a;
  yield {line:5,value:env.pending+' → '+(a*env.strength).toFixed(1)+' N·m'};
  return env.pending;
}

export function* thresholdTick(env){
  env.reversed=false;
  const obs=invoke('observe',()=>observe('acro',env.state));
  yield {line:0,value:'t = '+env.steps};
  const cmd=yield* nested('action',action(env,obs,env.steps));
  invoke('env.step',()=>env.step(cmd));
  yield {line:6,value:'h = '+invoke('height',()=>height(env.state)).toFixed(4)+' m'};
}

export function thresholdProgram(t,limit,strength){
  const branch=limit===Infinity?'    if False:  # '+t('switch off','关闭修正'):'    if t >= '+limit+' and a*v < -0.75 and d >= -0.875:';
  const intro=t('A signed expression picks a direction. A second rule can reverse it late in the swing. Watch the mint arrow at the elbow when it does.','先用一个式子的正负选择施力方向。摆动后期可以反转这个决定，此时肘部箭头会变成薄荷绿。');
  const result=strength===1?
    t('On 50 starts the 52-step switch needed 70.24 steps on average, compared with 72.14 without it.','在 50 个开局上，第 52 步启用修正平均用 70.24 步，关闭修正用 72.14 步。'):
    t('With 10% more torque, the browser averages 95.46 steps at 52 and 75.10 at 21. One of 50 starts times out at 52. See Verification for the native comparison.','电机增强 10% 后，浏览器里第 52 步开始修正平均用 95.46 步，其中一次超时。在第 21 步开始则平均用 75.10 步。核验栏列出了原生仿真的结果。');
  const why=t('The author tested alternate actions in simulation and searched 1,512 combinations of three cutoffs. Original shows the published cutoff at 52. The selector changes only this comparison.','作者在模拟器中试走其他动作，搜索了三项阈值的 1,512 个组合。原文把时间阈值定在 52，菜单只修改这一项比较。');
  return {
    lines:['def action(obs, t):','    _, s, d, _, u, v = map(float, obs)',
      '    a = 1 if v-u+3*s+(u+v)*d > 0 else -1',branch,'        a = -a','    return 1+a',
      'obs, reward, done, cap, _ = env.step(cmd)'],
    guide:{title:t('When should the elbow reverse?','什么时候应该反向用力？'),
      summary:intro+' '+result,notes:[
        t('The task is to swing the free tip above one meter. Each decision reads six sensors and the number of completed steps, starting at zero.','目标是把自由端甩到一米以上。每次决策读取六项观测和已完成的步数，步数从零开始。'),
        t('s is the sine of the upper angle, d the cosine of the relative elbow angle. u and v are their angular velocities in radians per second.','s 是上臂角的正弦，d 是肘部相对角的余弦。u、v 是这两个角的角速度，单位是弧度每秒。'),
        t('Combine the angles and velocities. The sign of the result gives the proposed torque direction.','把角度与速度组合起来，结果的正负给出初步的施力方向。'),
        why+' '+t('Check the clock first, then whether torque opposes elbow motion strongly enough and the arm is not tightly folded.','先检查步数，再判断力矩是否明显阻碍肘部运动，以及手臂是否还没有完全折叠。'),
        t('Only a true branch reaches this line. Reverse the sign once and add one to the counter.','仅在三个条件都满足时才执行。力矩方向反转，计数加一。'),
        t('Action 0 applies negative torque. Action 2 applies positive torque. The rule never chooses the neutral action 1.','动作 0 输出负力矩，动作 2 输出正力矩，策略不会选择空挡动作 1。'),
        t('The simulator takes the returned command and integrates 0.2 s with four evaluations of the equations. A successful last step costs zero, every other step costs one point.','仿真器使用返回值，计算四次动力学方程并推进 0.2 秒。成功的最后一步不扣分，其余每步扣一分。')
      ]}
  };
}
