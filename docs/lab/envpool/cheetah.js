import {invoke,nested} from '../calls.js';
// Copyright 2026 Garena Online Private Limited. Apache-2.0.
// Scalar port of EnvPool 1.4.0 HalfCheetah.
const {cos,sin,PI,max,min,abs}=Math,clip=(x,lo=-1,hi=1)=>max(lo,min(hi,x));
const tau=2*PI;
function rint(v){const i=Math.floor(v);return v-i===.5&&i%2===0?i:Math.round(v)}
const f=Math.fround;
const log=(line,value)=>({line,value});
const vector=a=>Array.from(a,x=>x.toFixed(3)).join(', ');

export function* gallop(d,step,math){
  const sin=math?.phase_sin??(v=>invoke('Math.sin',()=>Math.sin(v)));
  let [,z,pitch,rh,rk,rf,fh,fk]=d.qpos;
  const [vx,vz,omega,drh,drk,drf,dfh,dfk,dff]=d.qvel;
  yield log(0,vector([z,pitch,vx,vz,omega]));
  pitch-=tau*invoke('rint',()=>rint(pitch/tau));
  const spin=omega+.074*(drh+dfh)+.043*(drk+dfk);
  const lean=pitch+.03*spin,height=z+.08+.0288*vz;
  yield log(1,vector([lean,height]));
  const rear=max(0,-height-.516*lean),front=max(0,-height+.516*lean);
  yield log(2,vector([rear,front]));
  const phase=step%6;
  yield log(3,phase);
  const slow=15-vx,fast=invoke('clip',()=>clip((vx-7)/9,0,1)),u=[];
  if(phase===0){
    u[0] = 3.235 - 0.09454 * drk;
    u[1] = 1.731;
    u[2] = 0.156 * slow - 8.776 * height - 1.809 * vz - 0.08855 * dfh;
    u[3] = -2.216 + 0.2147 * slow - 0.5394 * spin - 2.037 * fh;
    u[3] += 1.228 * fk + 1.82 * fast;
    u[4] = -2.601 + 1.741 * fk - 0.1622 * dfk;
    u[5] = -0.6791 - 0.4969 * spin;
  }
  else if(phase===1){
    u[0] = 1.283 + 14.69 * lean + 3.644 * rh - 0.03625 * drk;
    u[0] += 0.141 * dfh;
    u[1] = -1.523 + 18.9 * height + 15.72 * lean + 1.442 * vz;
    u[1] += 4.697 * rh;
    u[2] = -7.678 * lean - 1.289 * vz + 2.953 * rh + 1.917 * fk;
    u[2] += 0.07172 * drk - 14.46 * rear;
    u[3] = 0.06444 * slow - 0.04291 * dfh + 0.5417 * fast;
    u[4] = -0.0371 * slow + 15.92 * height + 5.35 * lean + 2.514 * rh;
    u[4] -= 0.008464 * drf + 0.08238 * dfh + 0.1204 * dfk;
    u[4] -= 0.07659 * dff + 15.47 * front + 1.474 * fast;
    u[5] = -0.2247 * slow - 0.5563 * vz - 0.05852 * dfh - 0.1526 * dff;
    u[5] -= 20.72 * front;
  }
  else if(phase===2){
    u[0] = -3.189 + 9.55 * height + 0.8561 * fast;
    u[1] = -9.662 * height - 1.206 * vz + 1.308 * rh - 0.09982 * drh;
    u[1] -= 0.07033 * drk;
    u[2] = -17 * height - 2.641 * spin - 0.2209 * drh;
    u[3] = 0.1695 * slow - 19.55 * height - 2.222 * rk - 3.643 * fh;
    u[3] -= 0.1346 * dfh - 3.281 * fast;
    u[4] = 1.565 + 9.01 * height - 0.1015 * dff;
    u[5] = -0.08846 * slow + 1.071 * fh + 0.2262 * fk + 0.05974 * drh;
    u[5] += 0.06801 * drf;
  }
  else if(phase===3){
    u[0] = -0.2133 * slow + 5.325 * lean - 0.09568 * dfh;
    u[0] -= 0.06141 * dfk;
    u[1] = 0.09606 * slow - 18.7 * height - 0.5151 * spin;
    u[1] -= 0.1266 * drk - 0.03823 * dff;
    u[2] = -2.295 + 0.6633 * vz + 0.338 * spin - 0.06714 * dfh;
    u[2] += 14.23 * rear;
    u[3] = 2.835 - 0.1481 * slow - 9.835 * height + 4.936 * lean;
    u[3] -= 0.1711 * dfh + 0.03095 * dfk;
    u[4] = 1.111 - 0.05404 * slow + 20.81 * height - 11.49 * lean;
    u[4] += 0.5741 * spin - 0.08108 * dfk + 32.58 * rear + 20.66 * front;
    u[5] = 7.96 * lean + 0.412 * spin + 0.04751 * drh + 0.09868 * dfh;
    u[5] += 16.62 * rear - 10.7 * front - 2.956 * fast;
  }
  else if(phase===4){
    u[0] = 2.064 + 9.349 * height - 0.4639 * vz;
    u[1] = -2.806 + 0.3058 * slow - 18.72 * height + 1.07 * vz;
    u[1] -= 0.5021 * spin - 0.08624 * dfh + 8.45 * front - 3.579 * fast;
    u[2] = -0.1839 * slow + 28.52 * height + 0.4866 * vz;
    u[2] += 0.4052 * spin + 1.372 * fh - 0.1937 * drh + 17.07 * rear;
    u[3] = 1.142 - 37.01 * height + 17.15 * lean - 5.932 * fh;
    u[3] -= 0.5855 * fk - 4.124 * rear;
    u[4] = -0.123 * slow - 0.1491 * dfk + 6.299 * rear;
    u[5] = 0.06974 - 0.02544 * dfk + 11.7 * rear - 10.58 * front;
  }
  else{
    u[0] = 5.484 + 17.47 * lean - 0.8835 * vz + 2.907 * rk - 2.188 * rf;
    u[0] -= 0.1691 * drh + 0.1445 * drk - 9.288 * rear;
    u[1] = -16.05 * height - 6.144 * lean - 1.885 * rk - 1.658 * fh;
    u[1] -= 0.01697 * drh + 0.09005 * drk - 2.342 * fast;
    u[2] = 0.0915 * slow + 24.72 * height + 5.791 * lean - 1.755 * vz;
    u[2] -= 3.1 * rf;
    u[3] = -13.29 * height + 6.436 * lean - 2.809 * fh;
    u[4] = -5.084 + 0.1945 * slow + 19.5 * height - 4.108 * lean;
    u[4] += 0.6037 * vz - 0.5706 * spin - 0.109 * dfk;
    u[5] = -1.793 + 2.075 * height + 0.09102 * drh;
  }
  yield log(4,vector(u));
  u[0] -= fast * (5.276 * lean - 1.046 * vz);
  u[1] -= 0.2205 * vz * fast;
  u[2] += 1.118 * vz * fast;
  u[5] += fast * (0.8901 * vz + 0.4213 * spin);
  const tilt=pitch+.05*spin;
  u[0]+=3.986*(tilt-invoke('clip',()=>clip(tilt,-.2,.2)));
  yield log(5,vector(u));
  let a=u.map(math?.sat??(v=>invoke('Math.tanh',()=>Math.tanh(v))));
  if(z<-.29&&vx<1.8)a=[-1,-1,-1,.4,.7,-.8].map(x=>step%4===0?x:-x);
  if(abs(pitch)>2.06)a=[-.34,-1.61,.37,-1,-1,-.62].map(x=>clip(5*sin(step*1.255-.115*omega+x)));
  yield log(6,vector(a));
  return a;
}

// Jiayi Weng's asymmetric PD–CPG controller. The two raw frequency controls
// and all thirty target coefficients are exported directly by the Python run.
function* pattern(d,state,raw){
  const rate=raw.slice(0,2).map(v=>.5+4.5*(1/(1+invoke('Math.exp',()=>Math.exp(-v)))));
  yield log(0,vector(rate)+' Hz');
  let p=state.phase;
  for(let i=0;i<10;i++)p=(p+tau*rate[invoke('sin',()=>sin(p))>0?1:0]*.005)%tau;
  state.phase=p;
  yield log(1,p.toFixed(6)+' rad');
  const v=[1,invoke('sin',()=>sin(p)),invoke('cos',()=>cos(p)),invoke('sin',()=>sin(2*p)),invoke('cos',()=>cos(2*p))];
  yield log(2,vector(v));
  const goals=Array.from({length:6},(_,j)=>v.reduce((s,x,i)=>s+x*raw[2+i*6+j],0));
  yield log(3,vector(goals));
  const errors=goals.map((x,j)=>x-d.qpos[j+3]);
  yield log(4,vector(errors));
  const u=errors.map((x,j)=>x-.02*d.qvel[j+3]);
  yield log(5,vector(u));
  const command=u.map(x=>invoke('clip',()=>clip(x)));
  yield log(6,vector(command));
  return command;
}

export function race(data,starts,cpg){
  let moves,score,reward,seed,phase;
  function reset(s){
    seed=Number.isInteger(s)&&s>=100&&s<=104?s:100;
    const q=starts.resets[seed-100];
    data.reset();data.qpos.set(q.slice(0,9));data.qvel.set(q.slice(9));data.forward();
    phase={phase:0};moves=score=reward=0;
  }
  function* tick(){
    const u=cpg?yield* nested('pattern',pattern(data,phase,starts.raw)):yield* nested('gallop',gallop(data,moves));
    // Gym passes float32 actions to the engine and sums their squared norm
    // in float32. Only the displacements and accumulated return use doubles.
    const a=u.map(f),before=data.qpos[0];
    invoke('data.ctrl.set',()=>data.ctrl.set(a));
    yield log(7,vector(a));
    invoke('data.step',()=>data.step(5));invoke('data.post',()=>data.post());
    const vx=(data.qpos[0]-before)/.05;
    yield log(8,vx.toFixed(4)+' m/s');
    const cost=f(f(.1)*a.reduce((s,v)=>f(s+f(v*v)),0));
    reward=vx-cost;score+=reward;moves++;
    yield log(9,reward.toFixed(6));
    return moves===1000;
  }
  const metrics=()=>({seed,moves,score,reward,phase:phase.phase,over:moves===1000});
  return {data,dt:.05,reset,tick,metrics,detail:()=>({pool:metrics()})};
}

export function describe(t,cpg,raw){
  const title=cpg?t('Two rhythms and six joint targets','两种节拍，六个关节目标'):t('How do six phases make a gallop?','六个阶段怎样组成一次奔跑？');
  const summary=cpg?t('A phase oscillator sets the target angles. Feedback from each joint corrects the motion every 50 ms. The two frequencies and the 5 × 6 table are fixed during the run.',
    '振荡器生成目标角度，关节反馈每 50 毫秒修正一次动作。两个频率参数和 5 × 6 的系数表在整局内保持不变。'):
    t('Every 50 ms this program reads the torso and both legs. A stride takes six commands. The same phase can produce different torques when the robot leans or slows down.',
    '每 50 毫秒读取躯干与两腿的状态。一个步态周期有六次动作，即使处于同一个阶段，倾斜、减速也会改变输出。');
  const guide=cpg?[
    ['rate = .5 + 4.5 * sigmoid(raw[:2])',t('The two numbers set the oscillator speeds for stance and swing. Raw values','两个参数控制支撑和摆动时的振荡速度。原值为')+' '+raw.slice(0,2).join(', ')],
    ['p = advance_phase(p, rate, 10)',t('Advance in ten 5 ms increments. Use the swing rate while sin(p) is positive and the stance rate otherwise.','分十次推进相位，每次 5 毫秒。sin(p) 为正时用摆动频率，其他时候用支撑频率。')],
    ['v = [1, sin(p), cos(p), sin(2*p), cos(2*p)]',t('A constant plus two harmonics set the shape of a stride.','一个常量加上两个频率的正弦和余弦决定步态。')],
    ['target = v @ raw[2:].reshape(5, 6)',t('Each column sets one target angle. The first three columns control the rear leg, the rest control the front. Five rows of coefficients','每列计算一个关节的目标角。前三列控制后腿，后三列控制前腿。五行系数如下')+'\n'+Array.from({length:5},(_,i)=>raw.slice(2+6*i,8+6*i).join(', ')).join('\n')],
    ['err = target - obs[2:8]',t('Subtract the six measured joint angles in radians.','减去六个关节的实际角度，单位为弧度。')],
    ['u = err - .02 * obs[11:17]',t('Damp each command using that joint’s angular velocity.','用每个关节自身的角速度抑制过冲。')],
    ['a = clip(u, -1, 1)',t('Limit each command to the actuator range.','把六个指令限制在驱动器允许的范围内。')]
  ]:[
    ['z, pitch, joints, speed = read(obs)',t('The 17 inputs are height offset, pitch, six joint angles and nine velocities. The first readout shows z, pitch, forward speed, vertical speed and pitch rate.','17 个输入包括高度偏移、俯仰角、六个关节角和九个速度。这里依次显示高度偏移、俯仰角、前进速度、垂直速度和俯仰角速度。')],
    ['lean, height = predict_pose(obs)',t('Predict the pitch about 30 ms ahead using the torso rotation and leg speeds. Estimate height from the current height and vertical speed.','用躯干和腿的角速度预测约 30 毫秒后的俯仰角，用高度和竖直速度估计接下来的高度。')],
    ['rear, front = estimate_load(lean, height)',t('Estimate how low each end of the trunk will be. These are load proxies derived from pose, with no foot sensors.','根据倾角和高度估计躯干两端下沉多少。这两个量近似反映负载，程序没有读取脚底传感器。')],
    ['phase = step % 6',t('Six commands form a 300 ms stride. The phase cycles from 0 to 5.','六个指令组成 300 毫秒的周期，阶段编号从 0 到 5。')],
    ['u = drive[phase](obs, rear, front)',t('Each phase has its own formula for six motors. The first three numbers drive the rear thigh, shin and foot. The last three drive the front leg. Open Excerpt for all six branches.','每个阶段分别计算六个驱动值。前三个对应后腿的大腿、小腿与脚，后三个对应前腿。原文节选列出六组计算式。')],
    ['u = correct(u, speed, lean)',t('Adjust for speed and excessive forward or backward lean.','根据前进速度和过大的前后倾角补偿。')],
    ['a = recover_if_needed(tanh(u), obs)',t('Bound the commands with tanh. When the body is too low and slow or has flipped, use a recovery motion.','用 tanh 限制指令。如果躯干过低且速度不足，或已翻转，切换为恢复动作。')]
  ];
  guide.push(
    ['d.ctrl[:] = float32(a)',t('Each controller sends six single-precision commands to the same MuJoCo model.','每套策略都向同一个 MuJoCo 模型发送六个单精度指令。')],
    ['vx = advance_and_measure(d, 5)',t('Simulate five 10 ms physics steps. Divide the change in position by 0.05 s.','仿真五步，每步 10 毫秒。用前进距离除以 0.05 秒得到这段时间的平均速度。')],
    ['reward = vx - .1 * sum(a**2)',t('The return sums 1,000 rewards. Fast forward motion earns points and large commands cost points.','全局累计 1,000 次奖励。向前跑得越快得分越高，驱动指令越大扣分越多。')]
  );
  return {lines:guide.map(v=>v[0]),guide:{title,summary,notes:guide.map(v=>v[1])}};
}

export async function cheetah({mj,signal,t,cpg,staged,file}){
  const {engine,planningWorld}=await import('../vendor/mj36/index.js?v=tree');
  const [data,xml,starts,raw,plan]=await Promise.all([engine('cheetah',signal),file('cheetah.xml.txt'),
    file('cheetah.json').then(JSON.parse),cpg||staged?null:file('cheetah.py.txt'),
    staged?Promise.all([import('./tree.js?v=paths'),file('planner.json').then(JSON.parse),planningWorld(signal)]):null]);
  const model=mj.MjModel.from_xml_string(xml); // geometry for display only
  const sim=staged?plan[0].tree(data,starts,plan[1],plan[2]):race(data,starts,cpg);
  const sourceSpec=staged?{repo:'Trinkle23897/learning-beyond-gradients',sha:'7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15',
    path:'mujoco/halfcheetah/heuristic_halfcheetah_v5.py',excerpt:[[38,38],[198,269],[301,315],[374,443],[462,480],[501,586],[611,679],[722,748]],
    file:'lbg_halfcheetah.py.txt',digest:'b46cfd59a7cd0770229e98dd16e37db8fe2a3168dda97b4d83e7a1bfcae29fa5'}:cpg?{repo:'Trinkle23897/beating-neural-nets',sha:'e474aa969ba603e232554e2f2ac97b1f5824fb5d',
    path:'env/lbg_halfcheetah.py',excerpt:[[38,38],[198,234],[257,258],[261,261],[301,315],[374,408]],
    file:'lbg_halfcheetah.py.txt',digest:'b46cfd59a7cd0770229e98dd16e37db8fe2a3168dda97b4d83e7a1bfcae29fa5'}:null;
  const source=sourceSpec?'https://github.com/'+sourceSpec.repo+'/blob/'+sourceSpec.sha+'/'+sourceSpec.path+(staged?'#L611-L679':'#L374-L408'):
    'https://github.com/sail-sg/envpool/blob/3baecd0ce50c0e9b1664b4a9e291ed0c8e68dd74/envpool/mujoco/gym/heuristic.py#L683-L804';
  return {...sim,...(staged?plan[0].explainTree(t):describe(t,cpg,starts.raw)),model,raw,sourceSpec,source,
    camera:{target:[.1,0,.55],eye:[.65,-2.65,.98],fit:1.17,follow:true,scene:'cheetah',planar:true},
    readout:()=>[[t('Position x','水平位置'),data.qpos[0].toFixed(2)+' m'],
      [t('Return','累计奖励'),sim.metrics().score.toFixed(4)]]};
}
