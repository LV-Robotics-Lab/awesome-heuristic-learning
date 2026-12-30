// Controller and evaluator adapted from ljding94/backflip-hl (MIT).
import {verified} from '../upstream.js';
import {sources} from './sources.js';
import {hopperWorld} from './world.js';
import {simulate,parsePolicy} from './simulation.js';
const url='https://github.com/ljding94/backflip-hl/blob/'+sources.upstream+'/';

function explain(id,raw,t){
  const {packed,rows}=parsePolicy(id,raw);
  const n=rows?.length??23;
  const random=id==='r00';
  const lines=random?[
    'rng = Random(t)',
    'u = [rng.uniform(-1, 1) for _ in range(3)]'
  ]:[
    'o = observe(d)',
    'k, phase = divmod(t + 230, 320)',
    'if k and phase < '+(5*n)+':',
    '    i = phase // 5',
    packed?'    packed = '+JSON.stringify(packed):'    pulses = '+JSON.stringify(rows),
    packed?'    block = packed[3*i:3*i+3]':'    block = pulses[i]',
    packed?'    u = [(ord(c)-65)/20 for c in block]':'    u = [v / 20 for v in block]',
    'else:\n    tilt = o[1] + k * 6.2831853',
    '    ankle = -tilt - o[5] / 4',
    '    u = [.2, .2, clip(ankle, -1, 1)]'
  ];
  lines.push('d.ctrl[:] = clip(u, -1, 1)','mj_step(m, d, nstep=4)','score_step(floor, d.qpos, t)');
  const notes=random?[
    t('Each action seeds a fresh random generator with the step index. The reset seed only changes the initial pose and velocity.','每个动作都用当前步数重新初始化随机数生成器。环境种子只改变初始姿态和速度。'),
    t('The hip, knee and ankle get independent commands between −1 and 1. The controller ignores the sensor readings.','髋、膝、踝各取一个 −1 到 1 之间的随机值。控制器不读传感器。')
  ]:[
    t('Five coordinates and six velocities. o[1] is the unwrapped torso angle in radians. o[5] is horizontal speed clipped to ±10 m/s.','5 个坐标和 6 个速度。o[1] 是躯干连续转角，单位为弧度。o[5] 是水平速度，限在 ±10 米/秒。'),
    t('t counts 8 ms actions. The time offset leaves 90 actions for balance, then starts a jump at steps 90, 410 and 730.','t 每 8 毫秒加一。先站稳 90 步，然后在第 90、410、730 步起跳。'),
    t('During the jump the controller reads only the clock. The other branch uses feedback to get ready for the next jump.','起跳阶段只看时钟。其余时间通过反馈调整姿态，准备下一跳。'),
    t('One pulse lasts five actions, or 40 ms. i selects its row.','一组指令保持 5 步，即 40 毫秒。i 选择当前组。'),
    packed?t('Each of the 69 characters specifies one motor command. The same 23 triples drive all three jumps.','69 个字符各存一条电机指令。三次跳跃共用这 23 组动作。'):
      t('Each row lists the hip, knee and ankle commands in twentieths.','每一行按髋、膝、踝顺序保存指令，以 1/20 为单位。'),
    t('Read the three commands for this pulse in motor order.','按电机顺序取出这一组的三个指令。'),
    packed?t('Subtract 65 from each character code, then divide by 20. The first three, K-U, give +0.5, −1 and +1.','每个字符的编码先减 65，再除以 20。K、-、U 分别得到 +0.5、−1、+1。'):
      t('Divide by 20 to obtain the three motor inputs.','除以 20 得到三个电机的输入。'),
    t('A completed backward turn lowers the angle by about 2π. Compensate for k planned turns to measure the remaining tilt.','每向后转一圈，角度减少约 2π。加回计划中的 k 圈，得到偏离竖直的角度。'),
    t('Lean and forward motion produce opposing ankle torque.','用方向相反的踝关节力矩抵消倾斜和水平运动。'),
    t('Brace the hip and knee at +0.2 and limit the ankle command.','髋和膝保持 +0.2，踝关节指令限幅。')
  ];
  notes.push(
    t('Write the three commands in the original actuator order. Each motor has gear 200.','按原始电机顺序写入三条指令。三个电机的传动比均为 200。'),
    t('Four 2 ms physics steps. A real MuJoCo control callback checks ground contact at all 16 Runge–Kutta evaluations.','连续推进 4 个 2 毫秒物理步。MuJoCo 的控制回调在 16 个龙格–库塔求值点全部检查地面接触。'),
    t('An airborne inversion must reach 1.35 m. Land on the foot above 0.95 m, within 0.45 rad of upright. Hold for 62 steps or qualify during the next flight. A non-foot impact fails the trial at any time.','腾空翻转须达到 1.35 米。脚着地时躯干高度至少 0.95 米，与竖直方向的偏差不超过 0.45 弧度。稳定 62 步或在下一次合格腾空翻转时计数。身体其他部分一旦碰地，整局失败。')
  );
  const summary=random?t('Three new random motor commands every 8 ms form a repeatable baseline. The simulator runs the full 1,000 actions even after a crash.','每 8 毫秒生成三个随机指令，作为可重复的基线。摔倒后仍会跑完 1,000 步。'):
      t('The '+n+' timed pulses drive the jump. Between pulse sequences, torso tilt and horizontal speed control the ankle. The evaluator requires at least one verified landing and no crash over 8 seconds.','用 '+n+' 组定时指令完成跳跃，其余时间根据躯干转角和水平速度调节踝关节。8 秒内至少一次有效落地且全程无摔倒，才算成功。');
  return {lines,guide:{title:t('When does a backflip count?','怎样才算一次有效后空翻？'),summary,notes}};
}

export async function load({zh=false,signal,options={}}={}){
  const id=options.round??'golf';
  if(!Object.hasOwn(sources.policy,id))throw Error('Unknown Hopper controller');
  const meta=sources.policy[id],t=(en,cn)=>zh?cn:en;
  const r=await fetch(new URL(id+'.py.txt?v='+meta.sha.slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('Hopper policy HTTP '+r.status);
  const raw=new TextDecoder().decode(await verified(new Uint8Array(await r.arrayBuffer()),meta.sha));
  const mj=await hopperWorld(signal,!!options.scalar);
  const sim=simulate(mj,id,raw,options.seed??1000);
  function readout(){
    const m=sim.metrics();
    const side=m.crash_step?[t('Crashed at','摔倒步数'),String(m.crash_step)]:
      m.hold!==null?[t('Landing hold','落地计时'),m.hold+' / 62']:
      [t('Torso height','躯干高度'),m.final_z.toFixed(3)+' m'];
    return [[t('Clean flips','有效翻转'),String(m.clean_flips)],side];
  }
  const camera={target:[0,0,.93],eye:[.65,-3.67,1.45],fit:1.04,planar:true,follow:true,scene:'hopper'};
  return {...sim,...explain(id,raw,t),readout,camera,raw,source:url+meta.path,detail:()=>({backflip:{...sim.metrics(),pulse:sim.pulse()}})};
}
