// Each displayed row names an executed operation. Python line highlighting
// is tracked separately against the untouched policy and evaluation files.
export function guide(task,t){
  const lines=[],notes=[],keys=new Map();
  const add=(k,statement,en,cn)=>{
    keys.set(k,lines.length);lines.push(statement);notes.push(t(en,cn));
  };
  const letters=task==='letters'||task==='recovery';
  const titles={
    recovery:t('Read J again after contact','受推后重新定位 J'),
    letters:t('From colored strokes to JEPA','从彩色笔画到 JEPA'),
    cube:t('Turn one layer between two grippers','双爪配合转动一层'),
    markers:t('Lift both pens into the cup','把两支笔竖直放入杯中'),
    pod:t('Which side does the earbud fit?','这只耳机应放进哪边？')
  };
  const tests={
    recovery:t('J must move over 50 mm on each push. The audit requires contact, a fresh image and another elevated pinch.','每次推移 J 须超过 50 毫米。还须测到接触、看到新图，并再次夹起 J。'),
    letters:t('All four letters must settle within 6 mm and 5° of their targets.','四块字母落稳后，位置误差须小于 6 毫米，转角误差须小于 5°。'),
    cube:t('The base must return within 8 mm. The layer must turn through over 84° in a two-handed grip and finish within 3° of 90°.','底座复位误差须小于 8 毫米。双手夹持期间转过 84° 以上，最终角度与 90° 的误差须小于 3°。'),
    markers:t('Both tips must land within 18.5 mm of the cup center. The shafts must settle within 12° of vertical.','两支笔尖离杯心须小于 18.5 毫米，笔身偏离竖直方向须小于 12°。'),
    pod:t('The offset stem must reach the matching socket within 3 mm horizontally and 2 mm vertically.','偏置的耳机柄应插入对应槽口，水平误差小于 3 毫米，高度误差小于 2 毫米。')
  };
  add('setup','m, d, … = world.setup(task, wide, seed)',
    'The harness draws a layout with the full 63-bit seed. Only the harness receives the task and seed.',
    '环境按完整 63 位种子生成开局。只有环境读取任务名和种子。');
  add('settle',"tick('SETTLE')",
    'Hold the home references for 40 ticks while gravity settles the objects.',
    '初始指令保持 40 拍，让物体在重力下落稳。');
  add('rgb','im = cam.rgb(d)',
    'The controller requests a 1320 × 960 RGB image. The top view includes the hands. Click RGB to inspect the last image.',
    '策略请求一张 1320 × 960 的 RGB 俯视图，夹爪也会遮挡画面。点击 RGB 查看最近一帧。');
  add('mask','p = cv2.findNonZero(cv2.inRange(…))',
    'Count pixels within ±13 of each RGB component. The mask order determines which branch runs.',
    '每个通道在目标值 ±13 内的像素会被保留。按顺序检测颜色，决定执行哪段代码。');
  add('angle','a = angle(z)',
    'Halve the phase of the second complex moment to estimate the long axis in the table plane.',
    '取二阶复矩辐角的一半，估计桌面上的长轴方向。');
  if(letters){
    add('glyph','x, a = glyph(j, z)',
      'Correct the stroke centroid by a letter-specific offset, rotated into the measured frame.',
      '按字母的笔画特点修正质心，偏移量随测得的角度一起旋转。');
    add('placed','if abs(x-y)<5 and abs(a)<.06: continue',
      'Skip this letter only if the image puts it within 5 mm and 0.06 rad of the target.',
      '只有当图像估计的位置误差小于 5 毫米、转角小于 0.06 弧度时，才跳过这个字母。');
    add('retry','im = yield',
      'A previously placed letter appears displaced. Hold at home for 18 ticks and request a new view, at most four times.',
      '已放好的字母看起来发生了偏移。回到原位保持 18 拍，再请求新图，最多重试四次。');
    add('revisit','x, a = glyph(j, new)',
      'Once two mask centers agree within 0.4 mm, estimate the displaced pose again before replanning.',
      '相邻两帧的色块中心相差小于 0.4 毫米后，重新估计位置与角度，再次规划抓取。');
  }else if(task==='pod'){
    add('side','side = np.sign(…imag.mean())',
      'Infer the earbud side from the stem offset in its own measured frame. The controller never receives the template id.',
      '利用耳机自身坐标系中的柄部偏移辨别左右。策略只能看到图像。');
  }
  add('pick','yield from pick(i, x, a, h, g, l)',
    'Compute the grip target in millimeters. The gantry descends, closes both fingers and lifts.',
    '计算夹取目标，单位为毫米。龙门机械臂下降、合拢双指，然后抬升。');
  add('put','yield from put(i, x, a, b, h, l, g)',
    'Move toward the measured destination, lower the object, release and return home.',
    '移向放置点，降低物体，松开手指并返回初始位置。');
  add('command',task==='markers'?'for _, cmd in zip(…): yield cmd':'yield cmd',
    task==='markers'?'The two generators update a shared pose. The second vector contains both arms. Each displayed gap is one jaw’s reference.':
    'Cubic interpolation and the 100 mm tool offset give 16 references. The values show the moving wrist’s X, Y and one jaw target.',
    task==='markers'?'两路生成器更新同一组姿态，第二个向量包含双臂的指令。这里显示两侧各一根手指的目标位移。':
    '三次插值加上 100 毫米的工具偏移，生成 16 个控制目标。显示活动手腕的 X、Y 与一根手指的目标位移。');
  add('step',"tick('CONTROL')",
    task==='recovery'?'A separate paddle can move J. Advance MuJoCo five times at 2 ms and record all contacts. The controller cannot read the paddle or forces.':
    'Integrate five 2 ms substeps. Record the weaker fingertip force for each gripper and object, independently of the policy.',
    task==='recovery'?'独立推杆可以推动 J。MuJoCo 每次前进 5 个 2 毫秒子步并记录每次接触，策略看不到推杆信号和接触力。':
    '每拍进行 5 个 2 毫秒子步。独立记录每对夹指与物体的接触力，取较弱一指的力。');
  add('rest',"tick('REST')",
    'Keep the final command fixed for at least another second. The verifier checks support and drift during the final 40 ticks.',
    '末条指令再保持至少一秒。判分器检查最后 40 拍的支撑和漂移。');
  add('result','return dict(…, **result)',tests[task]+
    ' The original judge also checks loads, lifted holds, release, drift, joint limits and collisions.',
    tests[task]+'原版判分器还检查受力、抬升持续时间、松爪、漂移、关节限位和碰撞。');
  return {lines,keys,guide:{notes,title:titles[task],summary:t(
    'One 4,057-byte Python generator controls both gantries from RGB alone. It requests another view between letter placements. Each planned reach runs without new observations.',
    '同一个 4,057 字节的 Python 生成器只靠 RGB 控制双臂。每放好一个字母就请求新图，单次规划的动作中途不再读取图像。')}};
}
