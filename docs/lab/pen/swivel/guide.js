export function describe(base,t){
  const lines=[],keys={},notes=[];
  const add=(key,code,en,zh)=>{keys[key]=lines.length;lines.push(code);notes.push(t(en,zh))};
  add('eye','e = camera_at_release()',
    'Read six noisy numbers once. The first three encode position in the palm frame. The last three give the shaft direction. There is no image or later correction.',
    '只在松笔时读取一次带噪声的六维观测。前三项编码手掌坐标系中的位置，后三项表示笔轴方向。不输入图像，之后也不再校正。');
  if(base){
    add('table','x = decode_poses(packed)',
      'Unpack the literal in Original. Each pose has 22 angles. Four columns receive an extra offset before scaling to radians.',
      '解压原始代码中的字符串，每个手势存 22 个角度。其中四列加上偏移，再换算到弧度。');
    add('catch','i, h = opening(-u / (v + .1763*w + 1e-30))',
      'A direction ratio picks the first pose i. h lists the hold times. One branch estimates the fall time from height.',
      '笔轴方向分量之比决定起手编号 i。h 保存各段时长，其中一条分支用高度估算下落时间。');
  }else{
    add('pose','x, y, h = position(e[:3], R)',
      'Invert the tanh encoding, rotate to the world frame and shift X to the palm center. Read lateral offsets in mm and height in m.',
      '反解 tanh，旋转到世界坐标系，再将 X 原点移到掌心。横向偏移用毫米，高度用米。');
    add('angles','d, t = shaft_angles(e[3:], R)',
      'Read yaw and signed elevation in degrees. A half turn swaps the ends and reverses the elevation sign.',
      '显示水平偏航和带符号的仰角。笔轴方向翻转半圈时，两端调换，仰角符号也翻转。');
    add('catch','i = choose_opening(d, x, y, t)',
      'The branches on lines 13–18 choose one of twelve catches using yaw, tilt and lateral position. The readout is zero-based.',
      '原始代码第 13–18 行按偏航、倾角和横向位置选择十二个接笔动作之一。编号从零开始。');
    add('table','r = zlib.decompress(base64.b85decode(packed))',
      'Original shows the full Base85 literal. The first 288 decoded bytes store 12 × 6 float coefficients. The rest hold angle differences, poses and durations.',
      '原始代码保留完整 Base85 字符串。解压后前 288 字节是 12 × 6 个单精度系数，剩下的是角度差、手势和持续拍数。');
    add('pull','z = weights[i] @ features\nk = searchsorted([-112, -106.5, -99], z)',
      'The linear model for opening i predicts where the pen will land along its axis. Three thresholds choose one of four pulls. This happens before contact.',
      '第 i 个线性模型估计落笔时的轴向位置。三个阈值把它分成四档，选取回拉动作。这个判断在触笔前完成。');
    add('holds','s = poses[[i, k + 12]]\nm = hold_times(s, b, c)',
      'Read nine catch rows and nine pull rows. Correct the first duration for fall time. Each number is a count of 20 ms ticks. Zero skips a pose.',
      '取九行接笔和九行回拉动作，用下落时间修正第一段。每拍 20 毫秒，零表示跳过这个手势。');
  }
  add('return','return intro, loop',
    'The Python call ends here. It returns an opening and a repeating half turn. Original shows the exact expressions and the packed data.',
    'Python 策略在这里返回起手与循环两段动作。每次循环转半圈。精确表达式和压缩参数见原始代码。');
  add('choose','row = intro[i] if i < n else loop[(i-n) % len(loop)]',
    'The simulator reads the next command. The opening runs once for n ticks. Only the second sequence repeats.',
    '仿真器按顺序读取动作，起手只执行 n 拍，然后重复第二段。');
  add('write','d.ctrl[::2] = row',
    'Write 22 joint targets in radians. The Explain tab compares each target with the current angle.',
    '写入 22 个关节目标角，单位为弧度。讲解页可以逐个对照目标与当前实际角度。');
  add('step','for _ in range(4): step_with_friction()',
    'Every 5 ms, recompute friction from joint speed and advance MuJoCo once. Four physics steps share one command.',
    '每 5 毫秒根据关节速度重算摩擦，推进一次 MuJoCo。每条指令保持四个物理步。');
  add('measure','check_spin(shaft, tips, contacts)',
    'The local comparison requires hand contact, no floor hit or warning, and ten effective turns over a minute. The horizontal check also measures tilt, drift, continuous motion and both tip paths from second two.',
    '作者的本地对照要求接触过手、没有落地或仿真警告，一分钟内至少十个有效圈。水平标准从第二秒起还要检查倾角、漂移、转动连续性与两端轨迹。');
  return {keys,lines,guide:{notes,title:t('A half turn that repeats','重复半圈，接着转'),
    summary:t('The hand gets one reading at release. A groove steadies the pen. The fingertips squeeze it as the ends exchange places. The trace groups operations from the actual Python call, then follows the simulator.',
      '手在松笔时只接收一次观测。掌心凹槽稳住笔杆，指尖在两端换位时夹紧。逐行展示先归纳实际 Python 调用，再跟踪仿真器执行。')}};
}
