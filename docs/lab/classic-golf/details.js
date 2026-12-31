import {golfBytes} from './menu.js';
import {pin} from './runtime.js';
const root='https://github.com/tantansir/policy-golf/blob/'+pin+'/';
export const link=path=>path.startsWith('gymnasium/')?
  'https://github.com/Farama-Foundation/Gymnasium/blob/v1.4.0/'+path:
  root+(path==='common.py'||path.includes('/')?path:'tasks/'+path);
export const brief=(n,d=4)=>!Number.isFinite(n)?'—':n===0?'0':
  Math.abs(n)>9999||Math.abs(n)<10**(-d)?n.toExponential(2):String(+n.toFixed(d));
export const sign=(v,d=3)=>(v>0?'+':'')+brief(v,d);
const vector=a=>a.map(n=>brief(n,5)).join(' · ');
export const metric=(k,s)=>k==='cart'?s[2]*180/Math.PI:k==='acro'?-Math.cos(s[0])-Math.cos(s[0]+s[1]):
   k==='pendulum'?Math.cos(s[0]):s[0];
export const metricName=(k,t)=>k==='cart'?'θ°':k==='acro'?t('tip h','末端 h'):k==='pendulum'?'cos θ':'x';
export const torque=(k,a)=>a==null?null:k==='acro'||k==='mountain'?a-1:k==='cart'?a?10:-10:a;
export function applied(k,a,t){
  if(a==null)return '—';
  const val=torque(k,a),u=sign(val,4);
  if(k==='cart')return (val>0?'→ ':'← ')+u+' N';
  if(k==='acro'||k==='pendulum')return (val>0?'↶ ':val<0?'↷ ':'')+u+' N·m';
  return val===0?t('Coast','滑行'):(val<0?'← ':'→ ')+u;
}
export function description(k,t){
  const car=k==='mountain'||k==='continuous';

  const data={
    cart:{
      keys:['x','ẋ','θ','ω'],keysUsed:[0,1,2,3],
      limit:t('Return ≥ 475','回报 ≥ 475'),rate:20,
      goal:t('Keep the pole within ±12° and the cart within ±2.4 m. Each step earns one point, including the fall. A 500-step run scores 500.',
             '保持杆角在 ±12° 内、车身在 ±2.4 m 内。每步 1 分，倒下的那步也计分，满程 500 步。'),
      read:t('The vector holds position, cart speed, tilt in radians and angular speed. The rule adds all four and compares that sum to position. In exact arithmetic the position cancels.',
             '向量依次记录位置、车速、倾角（弧度）和角速度。程序把四个数相加，再与位置比较。精确算术下，位置项抵消。'),
      act:t('True becomes action 1, a 10 N push to the right. False becomes action 0, a 10 N push to the left. Gymnasium integrates the accelerations with a 20 ms Euler step.',
            '真值转成动作 1，向右推 10 N。假值转成动作 0，向左推 10 N。Gymnasium 用 20 毫秒的欧拉步长积分。'),
      demo:t('At 300172 the first observed discrepancy with native Python occurs on step 179. Enter 417 and press Go. Native Python pushed right and Chrome pushed left in this check. Both finished upright.',
             '种子 300172 的网页与原生 Python 在第 179 步首次出现观测差异，输入 417 点「前往」看首次动作分歧。此次比对中原生向右、Chrome 向左，两端最后都保持直立。')
    },
    acro:{
      keys:['cos θ₁','sin θ₁','cos θ₂','sin θ₂','ω₁','ω₂'],keysUsed:[4],
      limit:t('Return ≥ −100','回报 ≥ −100'),rate:8,
      goal:t('The tip must rise strictly above h = 1. Each step below the goal costs one point. The crossing earns zero, so step 101 still passes and step 102 is late.',
             '末端必须严格高于 h = 1。到达前每步扣 1 分，越线那一步记 0 分。因此第 101 步仍可达标，第 102 步就晚了。'),
      read:t('Only the first angular velocity, o[4], drives the policy. The two unit links hang down at zero angles. The second joint is measured relative to the first link.',
             '策略只读取第一个关节的角速度 o[4]。两根杆都长 1，角度为零时朝下。第二关节的角度是相对第一根杆的转角。'),
      act:t('Divide by seven, then take the Python remainder modulo three. A small negative velocity wraps near three. Truncation gives 2, so the elbow gets +1 N·m. Four derivative calls integrate each 0.2 s step.',
            '先除以 7，再按 Python 规则对 3 取余。很小的负数取余后接近 3，截断为整数 2，肘部就施加 +1 N·m。每个 0.2 秒的积分步实际求四次导数。'),
      demo:t('Try 300130 and 300145 on either side of the cutoff. Published examples include 300013. Additional misses 300465 and 300487 are from the separate 500-run check.',
             '用 300130 和 300145 对比刚好赶上与迟一步。作者的示例含 300013，另外两个未达标开局 300465、300487 来自独立的 500 局复测。')
    },
    mountain:{
      keys:['x','v'],keysUsed:[0,1],limit:t('Return ≥ −110','回报 ≥ −110'),rate:24,
      goal:t('Cross x = 0.5 at nonnegative speed by step 110. Each step costs one point. The time limit is 200.',
             '在第 110 步以内以非负速度到达 x = 0.5。每步扣 1 分，环境最多运行 200 步。'),
      read:t('Compare 45 times speed to a threshold. It is zero at x ≤ −0.4 and one on the right of that point. The dotted line marks the change.',
             '将速度的 45 倍与阈值比较。在 x ≤ −0.4 时阈值为 0，右侧则为 1。图中虚线标出切换位置。'),
      act:t('The policy doubles the comparison result. Actions 0 and 2 apply left and right thrust. Action 1 coasts. This program never selects it.',
            '把比较结果乘 2，得到向左的动作 0 或向右的动作 2。动作 1 表示滑行，这个程序不会选择它。'),
      demo:t('Start 300011 is a longer climb. Try coasting near the turn and compare the next 24 steps.',
             '300011 的爬坡较久。试试在回转处滑行一步，比较后续 24 步。')
    },
    continuous:{
      keys:['x','v'],keysUsed:[1],limit:t('Return ≥ 90','回报 ≥ 90'),rate:24,
      goal:t('Reach x ≥ 0.45 at nonnegative speed for 100 points, minus 0.1 × action² on every step. The time limit is 999.',
             '在 x ≥ 0.45 处达到非负速度得 100 分，每步另扣 0.1 × 动作平方。环境最多运行 999 步。'),
      read:t('Only the sign of the speed is read. The boolean becomes a one-element float32 array. The continuous action space accepts any value from −1 to +1.',
             '只读速度的正负。布尔值会转成仅含一个 float32 数的数组。连续动作空间可以接收 −1 到 +1 的任意数。'),
      act:t('At rest and moving left, the car coasts with zero power. Moving right, it uses full positive thrust. Gravity starts the motion from rest.',
            '静止或向左时不加动力，向右时满功率推进。开局静止时，重力先让车动起来。'),
      demo:t('Compare with discrete MountainCar on the same start. The goal position and motor power differ, as does the reward. NumPy 1.26.4 matches every tested native state here.',
             '可和离散版小车同种子比较。两者的终点位置、电机功率和奖励各有不同。对这项任务，NumPy 1.26.4 与原生测试中的每个状态都一致。')
    },
    pendulum:{
      keys:['cos θ','sin θ','ω'],keysUsed:[0,1,2],limit:'cos θ > .99 · |ω| < 1',rate:20,
      goal:t('Only step 200 is judged. The final cosine must exceed 0.99 and absolute angular speed must be below 1 rad/s. The running return is informative.',
             '只看第 200 步。最终角度余弦必须大于 0.99，角速度绝对值小于 1 rad/s。累计回报仅作参考。'),
      read:t('The observation is cos θ, sin θ and angular speed. The green sector marks the cosine condition. The speed condition is checked separately.',
             '观测是 cos θ、sin θ 和角速度。绿色区域标出满足余弦条件的角度，速度条件另行核对。'),
      act:t('The dot product is 8 sin θ + 2ω. Dividing by −cos θ can demand a large torque near horizontal. The evaluator clips it to ±2 N·m. The simulator limits speed to ±8 rad/s.',
            '点积等于 8 sin θ + 2ω。再除以 −cos θ，接近水平时可能得到很大的力矩请求。评估器将其限制到 ±2 N·m，环境另将角速度限制到 ±8 rad/s。'),
      demo:t('Start 300496 illustrates numerical drift. The unbounded output can differ near horizontal while the saturated motor command remains the same.',
             '可查看 300496 的数值偏差。接近水平时，两个环境算出的原始值可能不同，限幅后却仍给出相同力矩。')
    }
  }[k];
  return {...data,car,bytes:golfBytes[k],horizon:k==='acro'?12:24,
    choices:k==='cart'?[0,1]:k==='pendulum'?[-2,0,2]:k==='continuous'?[-1,0,1]:[0,1,2]};
}

export function explain(row,k,meta,t){
  const {data:d,key}=row,full=v=>typeof v==='boolean'?String(v):brief(v,7);
  switch(key){
    case 'reset':return [vector(d),t('Gymnasium sampled the initial state and returned these sensor values.','Gymnasium 采样出初始状态，返回这组传感器读数。')];
    case 'setup':return ['seed = '+d,t('The evaluator has set the return to zero and checked the action-space type.','评估器将回报置零，并已检查动作空间的类型。')];
    case 'read':return ['o = ['+vector(d)+']',meta.read];
    case 'sum':return ['sum(['+vector(d)+'])',t('CPython calls sum with this observation before comparing to o[0].','CPython 调用 sum 求这组读数的和，再与 o[0] 作比较。')];
    case 'raw':return [d.type+' → '+(d.type.startsWith('bool')?String(!!d.value):full(d.value)),meta.act];
    case 'action':return ['a = '+full(d)+' · '+applied(k,d,t),k==='acro'||k==='cart'||k==='mountain'?
      t('int converts the raw result to an action index. The simulator maps the index to a physical command.','int 将原始值转成动作编号。物理环境会根据编号施加对应的指令。'):
      t('The evaluator converts to float32, reshapes to one element and clips to the action limits.','评估器将动作转为单元素 float32 数组，再按动作范围限幅。')];
    case 'angle':return ['θ = '+full(d),t('The angle is wrapped to [−π, π) to compute the cost.','计算代价时，角度先被映射到 [−π, π) 区间。')];
    case 'integrate':return [Object.entries(d).map(([a,b])=>a+' '+brief(b,5)).join(' · '),
      t('The highlighted operation is about to run with these local values.','进入高亮的计算语句时，局部变量的值如上。')];
    case 'slope':return ['k'+row.k+' = '+vector(d),t('A real derivative evaluation returns two angular velocities and two accelerations.','本次导数求值返回两个角速度和两个角加速度。')];
    case 'rk4':return [vector(d),t('Runge–Kutta combines the four derivative calls. Angle wrapping and speed bounds follow.','龙格–库塔法合并四次导数结果，之后再调整角度范围并限制速度。')];
    case 'terminal':return ['h > 1 → '+String(d),meta.goal];
    case 'state':return ['o′ = ['+vector(d.obs)+']',t('These sensors come from the updated physical state. The time limit is checked next.','这组读数来自更新后的物理状态。接下来检查步数上限。')];
    case 'limit':return [d[0]+' / '+d[1]+' · truncated = '+d[2],t('Gymnasium’s outer wrapper has counted the step and checked the episode limit.','Gymnasium 外层包装器已计入这一步并检查时限。')];
    case 'reward':return ['r = '+full(d[0])+' · return = '+full(d[1]),meta.goal];
    case 'judge':return ['success = '+String(d),meta.goal];
  }
  throw Error('Unknown event '+key);
}
