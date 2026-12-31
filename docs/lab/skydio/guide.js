// The line keys also identify the yielded operations in controller.js.
export function definitions(t){
  return [
    [1,'x, y, z, w, i, j, k = d.qpos',t('Position and attitude','位置和姿态'),
      t('MuJoCo gives the position in metres and the orientation quaternion (w, i, j, k). A level start has w = 1. The program reads simulator state directly.',
        '前三个数是位置，单位为米。后四个数是姿态四元数，水平起飞时 w = 1。程序直接读取仿真状态。')],
    [2,'a, b, c, p, q, r = d.qvel',t('Velocity and spin','速度和角速度'),
      t('a, b, c are world velocities in m/s. The body turns about its own axes at p, q and r radians per second. A positive q tips the nose down.',
        'a、b、c 是世界坐标下的速度，单位为米每秒。p、q、r 是机体绕自身三轴的角速度，单位为弧度每秒。q 为正时机头向下转。')],
    [3,'t = round(100 * d.time) % 300',t('Three-second cycle','三秒周期'),
      t('The timer counts hundredths of a second. In this reproduction each call advances one tick. The first kick starts at 0.40 s and the next at 3.40 s.',
        '时钟以百分之一秒计数。这次复现里每次调用推进一拍。第一次发力从 0.40 秒开始，下一次在 3.40 秒。')],
    [4,'coast = 55 <= t < 80',t('Let inertia turn the body','利用惯性翻转'),
      t('For a quarter of a second, the program suspends the height and pitch corrections. Roll and yaw corrections can still reach the motors.',
        '在这 0.25 秒内，高度和俯仰两项停用。横滚和偏航修正仍然可以传到电机。')],
    [5,'h = 0 if coast else 3.25 + 6*(1-z) - 3*c',t('Collective lift','共同推力'),
      t('The target is one metre. The further the drone is below it, the harder it climbs. Upward velocity lowers the request, damping overshoot. The baseline is 3.25 N per rotor.',
        '目标高度为 1 米。位置越低，共同推力越大。向上速度越快，推力越小，以减少过冲。基准值是每个旋翼 3.25 牛。')],
    [6,'yaw = r + 3*w*k',t('Yaw correction','偏航修正'),
      t('The heading term and the measured yaw rate change the thrust on diagonal pairs. Opposite motor torque signs in the XML turn this into a restoring torque.',
        '用朝向项和当前偏航速度调整两组对角旋翼的推力。XML 里的电机反扭矩符号相反，让机头转回。')],
    [7,'roll = 4*b + 4*y - 30*w*i - 2*p',t('Sideways balance','横向平衡'),
      t('Correct sideways position y, speed b, the quaternion roll term and roll rate p. The symmetric starts keep this correction near zero.',
        '根据横向位置 y、速度 b、四元数中的横滚项和角速度 p 修正左右推力。对称起飞时这一项接近零。')],
    [8,'kick = 40 <= t < 55',t('Start the flip','启动前翻'),
      t('This test depends only on time. The following three alternatives produce one pitch command. Only the branch that actually ran receives a value.',
        '启动只看时钟。下面三条路径中只执行一条，只有实际执行的分支才显示数值。')],
    [9,'if kick: pitch = 9',t('Drive the rear pair','后桨发力'),
      t('For 150 ms, add 9 N at the rear and subtract 9 N at the front. Negative requests give zero actual thrust. This difference starts a forward roll about the pitch axis.',
        '连续 150 毫秒，后桨各加 9 牛，前桨各减 9 牛。负指令对应零推力。前后推力差让机头向下转。')],
    [11,'elif coast: pitch = 0',t('Coast','惯性段'),
      t('The pitch term vanishes along with the collective lift. On the symmetric flight the drone can turn upside down as its momentum carries it forward.',
        '俯仰项和共同推力都归零。在对称起飞的例子里，此时无人机依靠惯性向前翻到倒置。')],
    [13,'else: pitch = -30*w*j - 2*q - 4*a - 4*x',t('Restore level flight','回稳'),
      t('Pitch, angular velocity and forward motion all affect the request. At 0.80 s the front motors brake the rotation. Position feedback draws the drone back over the launch pad.',
        '俯仰姿态、角速度和前向运动都会影响指令。到 0.80 秒，前桨开始制动。位置反馈让无人机回到起飞点上方。')],
    [14,'rear = [h-roll+pitch+yaw, h+roll+pitch-yaw]',t('Rear motors 1 and 2','后桨 1 和 2'),
      t('Both rear motors receive the positive pitch term. The other two corrections have opposite signs across this pair. Values here are requests in newtons.',
        '两个后桨都加上俯仰项，横滚与偏航修正对两桨的符号相反。这里显示的是请求值，单位为牛。')],
    [15,'front = [h+roll-pitch+yaw, h-roll-pitch-yaw]',t('Front motors 3 and 4','前桨 3 和 4'),
      t('Subtract pitch for both front rotors. These are still unsaturated requests. Watch for large positive numbers when recovery begins.',
        '两个前桨都减去俯仰项。这里还没限幅，注意刚开始回稳时的大正数。')],
    [16,'d.ctrl[:] = rear + front',t('Write the request','写入请求'),
      t('Concatenate the two lists and write all four motor requests. The vehicle has not moved yet. The bars still show the previous physical forces.',
        '把前后两组拼成四个电机请求并写入控制数组。此刻机身还没动，柱条显示上一步的实际推力。')],
    [17,'mj_step(model, d)',t('Apply thrust for 10 ms','施力 10 毫秒'),
      t('Our runner calls MuJoCo once. It limits each motor to 0–13 N, applies forces along the body axis, and integrates motion and contacts. The next decision reads that new state.',
        '复现程序调用一次 MuJoCo。仿真器把每个电机限制在 0 到 13 牛，沿机体轴施力，更新运动和接触。下一拍会读到这个新状态。')]
  ];
}
export const number=(x,n=2)=>Math.abs(x)<.5*10**(-n)?(0).toFixed(n):x.toFixed(n);
export function reading({line,values:v},t){
  if(line===3)return number(v[0])+' s → '+v[1];
  if(line===4||line===8)return v[0]?'True':'False';
  if(line===17)return number(v[0])+' s · '+v.slice(1).map(x=>number(x)).join(' ')+' N';
  return v.map(x=>number(x,line<=2?3:2)).join(' ')+(line>4?' N':'');
}
