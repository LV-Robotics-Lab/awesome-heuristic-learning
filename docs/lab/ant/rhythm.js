import {invoke} from '../calls.js';
// Reconstructed from the first twelve evaluation records. The released
// controller is a later revision with different phase and attitude handling.
import {gaits} from './parameters.js';
import {normalize} from './mpc.js?v=paths';

const order=[6,7,0,1,2,3,4,5],offsets=[0,Math.PI,0,Math.PI];
const hipSign=[-1,1,1,-1],ankleSign=[1,1,-1,-1],headingAxis=[1,1,-1,-1];
const archive='https://github.com/Trinkle23897/learning-beyond-gradients/blob/7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15/mujoco/ant/heuristic_ant_trials.jsonl';

function yaw(q,math){
  invoke('normalize',()=>normalize(q,0));
  const [w,x,y,z]=q;
  return invoke('atan2',()=>math.atan2(2*(w*z+x*y),1-2*(y*y+z*z)));
}

export function rhythm(data,id,zh=false){
  const t=(en,cn)=>zh?cn:en;
  const trial=Object.hasOwn(gaits,id)?Number(id):10;
  const {name,params:p}=gaits[trial];
  const n=p.hip_h3_amp!==undefined?3:p.hip_h2_amp!==undefined?2:1;
  const steering=!!p.yaw_gain,rate=!!p.yaw_rate_gain;
  const lines=[
    rate?'q, yaw, wz = observe(d)':steering?'q, yaw = observe(d)':'q = joint_angles(d)',
    'a = phase + LEG_PHASE',
    'hip = wave(a, sin, HIP)',
    'ankle = wave(a, cos, ANKLE)',
    rate?'steer = ky * yaw + kw * wz':steering?'steer = ky * yaw':'steer = 0',
    'goal = joint_targets(hip, ankle, steer)',
    'd.ctrl = clip(kp * (goal - q), -1, 1)',
    'phase += dphi',
    'mj_step(m, d, nstep=5)'
  ];
  function wave(angles,fn,key){
    const trig=key==='hip'?'sin':'cos';
    return angles.map(a=>{
      // Accumulate in log order. Keeping an unwrapped phase matters at
      // foot contact even when wrapped angles are equivalent on paper.
      let target=p[key+'_bias']+p[key+'_amp']*invoke(trig,()=>fn(a));
      for(let h=2;h<=n;h++){
        const prefix=key+'_h'+h+'_';
        target+=p[prefix+'amp']*invoke(trig,()=>fn(h*a+p[prefix+'phase']));
      }
      return target;
    });
  }
  let phase=0;
  function* run(){
    const q=order.map(j=>data.qpos[7+j]);
    const direction=steering?invoke('yaw',()=>yaw(data.qpos.slice(3,7),data.math)):0;
    const wz=rate?data.qvel[5]:0;
    yield {line:0,value:steering?'yaw '+direction.toFixed(3)+' rad':'q[0] '+q[0].toFixed(3)+' rad'};
    const a=offsets.map(x=>phase+x);
    yield {line:1,value:'a[0] '+a[0].toFixed(3)+' rad'};
    const hip=invoke('wave',()=>wave(a,data.math.sin,'hip'));
    yield {line:2,value:'hip[0] '+hip[0].toFixed(3)};
    const ankle=invoke('wave',()=>wave(a,data.math.cos,'ankle'));
    yield {line:3,value:'ankle[0] '+ankle[0].toFixed(3)};
    const steer=(p.yaw_gain??0)*direction+(p.yaw_rate_gain??0)*wz;
    yield {line:4,value:steer.toFixed(4)+' rad'};
    const goal=new Float64Array(8);
    for(let l=0;l<4;l++){
      goal[2*l]=hipSign[l]*hip[l]+headingAxis[l]*steer;
      goal[2*l+1]=ankleSign[l]*ankle[l];
    }
    yield {line:5,value:'goal[0] '+goal[0].toFixed(3)};
    for(let j=0;j<8;j++)data.ctrl[j]=Math.max(-1,Math.min(1,p.kp*(goal[j]-q[j])));
    yield {line:6,value:'ctrl[0] '+data.ctrl[0].toFixed(4)};
    phase+=p.dphi;
    yield {line:7,value:phase.toFixed(3)+' rad'};
    return data.ctrl;
  }
  function formula(key,fn){
    let text=p[key+'_bias'].toFixed(4)+' + '+p[key+'_amp'].toFixed(4)+' '+fn+'(a)';
    for(let h=2;h<=n;h++){
      const k=key+'_h'+h+'_';
      text+=' + ('+p[k+'amp'].toFixed(4)+') '+fn+'('+h+'a + ('+p[k+'phase'].toFixed(4)+'))';
    }
    return text+' rad';
  }
  const guide={
    title:t('How does this gait steer?','这版步态怎样调整方向？'),
    summary:t('This reconstruction uses the '+Object.keys(p).length+' parameters from trial '+trial+'. Every 50 ms it compares eight joint angles with moving targets. Open Parameters for the full-precision values.',
      '本次根据第 '+trial+' 条记录的 '+Object.keys(p).length+' 个参数重建。每 50 毫秒比较一次八个关节的角度与目标。公式中的常数显示四位小数，「参数」中可看完整精度。'),
    notes:[
      t('q holds eight measured joint angles in motor order.','q 是按电机顺序读取的八个关节角。')+
        (steering?t(' yaw is the torso heading in radians.','yaw 是躯干航向角，单位为弧度。'):'')+
        (rate?t(' wz is its turn rate about the vertical axis.','wz 是绕竖直轴的角速度。'):''),
      t('The four phases are offset by 0, π, 0 and π. Diagonal pairs move together.','四条腿分别加上 0、π、0、π，沿对角线的两条腿同相。'),
      t('Hip targets before steering, rounded for display. ','转向修正前的髋角目标，近似为 ')+formula('hip','sin'),
      t('Ankle targets before mirroring, rounded for display. ','镜像前的踝角目标，近似为 ')+formula('ankle','cos'),
      steering?t('ky = '+p.yaw_gain.toFixed(4)+' multiplies heading.','ky = '+p.yaw_gain.toFixed(4)+'，乘以航向角。')+
        (rate?t(' kw = '+p.yaw_rate_gain.toFixed(4)+' multiplies turn rate.','kw = '+p.yaw_rate_gain.toFixed(4)+'，乘以转向角速度。'):''):
        t('The first gait follows the joint targets even when it drifts off course. It has no heading correction.','第一版即使偏航也继续跟踪关节目标，没有转向修正。'),
      t('Mirror the target angles to match the mounting direction of each leg. Steering adds to the first two hips and subtracts from the other two.','按每条腿的安装方向给目标角加上符号。前两个髋角加上转向修正，后两个减去。'),
      t('kp = '+p.kp.toFixed(4)+' scales the error. Every output stays between −1 and 1. The logged derivative gain is zero.','kp = '+p.kp.toFixed(4)+'，用来放大角度误差。每个输出都限制在 −1 到 1，记录中的微分增益为零。'),
      t('The clock advances by '+p.dphi.toFixed(5)+' radians every action.','每次动作，时钟相位增加 '+p.dphi.toFixed(5)+' 弧度。'),
      t('Apply the commands for five 10 ms physics steps, then measure the body again.','同一组指令持续五个 10 毫秒的物理步，然后重新测量。')
    ]
  };
  return {run,lines,guide,reset(){phase=0},source:archive+'#L'+trial,raw:JSON.stringify({trial_name:name,params:p},null,2)};
}
