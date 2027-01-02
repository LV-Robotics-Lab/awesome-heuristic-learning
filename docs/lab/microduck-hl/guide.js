export const engine='experiment01/engine.c',control='policies/night01_main/controller.c',score='experiment01/score.py';
export function guide(t){
  return [
    [engine,116,t('Sense motion','读取传感器'),
      t('A rotated IMU measures body rates and gravity. The 14 joint channels include servo backlash. The observation adds bias and noise before the configured delays. Gyro X is shown here.',
        'IMU 在自身坐标系中测角速度和重力。14 路关节含舵机回差，加入偏置和噪声后按设定延迟读取。此处显示 X 轴角速度。')],
    [engine,120,t('Request forward speed','给定前进速度'),
      t('obs[48] is the requested velocity. Short walks start after one second and brake at five. The 10 m trials use a stop command when the simulator detects the finish. The robot receives the command, without the world position.',
        'obs[48] 是目标速度。短程在第 1 秒起步、第 5 秒刹车。长程由仿真器检测 10 米终点，再下达停止指令。机器人只收到指令，不读取世界位置。')],
    [control,43,t('Select a local regulator','选择局部控制器'),
      t('When linear runs, nearest compares 52 scaled features to stored centers. The zero-based row selects a 52 × 14 coefficient block. Both standing and walking can use it. The Calls list shows the branch that actually ran.',
        '调用 linear 时，nearest 将 52 个缩放后的特征与存储的中心比较。行号从零开始，选出 52 × 14 系数块。站立和行走都能使用，调用列表显示实际分支。')],
    [engine,122,t('Return 14 actions','返回 14 个动作'),
      t('The compiled control function updates its private state and returns 14 raw values. Walking feedback was fitted from ONNX demonstrations. The runtime uses C and a 29.28 MiB table of doubles. This value is the raw left knee action.',
        '编译后的 control 更新内部状态，输出 14 个原始动作。行走反馈曾使用 ONNX 示范拟合，运行时用 C 和 29.28 MiB 双精度参数。本行显示左膝原始动作。')],
    [engine,130,t('Filter and limit targets','滤波并限制目标'),
      t('Actions are scaled around the home pose and clipped to calibrated limits. The strips below the scene show all 14 requested angles in joint order. This line reports the largest clipping correction.',
        '动作以初始姿势为基准缩放，然后按标定范围限幅。场景下的 14 条标记依关节顺序显示目标角。本行显示限幅造成的最大改变量。')],
    [engine,138,t('Set friction under each foot','设定左右脚摩擦'),
      t('The engine selects a friction pair and compliance for each lane segment, before 3 m, from 3 to 7 m, then beyond 7 m. The two displayed values are the coefficients under the left and right soles.',
        '引擎按左右脚各自位置选取摩擦和柔顺参数，分界点为 3 米与 7 米。此处的两个数分别对应左右脚底。')],
    [engine,147,t('Drive the servos','驱动舵机'),
      t('Every 20 ms, four 5 ms motor steps consume delayed targets. The BAM dynamics update current, voltage drop and joint losses before each MuJoCo step. A push, if selected, lasts 100 ms starting at 2.5 s.',
        '每 20 毫秒执行四个 5 毫秒子步，取出延迟目标。BAM 在每次 MuJoCo 步进前更新电机驱动、电压降和关节摩擦。可选推力从 2.5 秒开始，持续 100 毫秒。')],
    [engine,151,t('Measure floor contact','测量地面接触'),
      t('Sum normal forces on each sole. The two rings and the readings below the robot use these forces. A loaded non-foot contact, excessive tilt or a low torso can stop a trial.',
        '分别汇总每只脚的法向力。脚下的两圈和读数都来自这些力。非足部接触受力、倾斜过大或躯干过低均可终止实验。')],
    [score,158,t('Grade the full walk','整段评分'),
      t('The browser evaluates the recorded rows with the straight-walk rules, including braking, slip and alternating support. Long walks use revision 01 with 50 cm lateral clearance. The author’s archived verdict is a comparison only.',
        '浏览器按直线行走规则检查本轮全部记录，包含制动、滑移和交替支撑。长程采用第 01 版修订，允许横向偏移 50 厘米。作者档案仅供对照。')]
  ];
}
