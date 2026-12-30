import {notes} from './notes.js';

export function script(scene,t){
  const {task}=scene;
  const rules={
    letters:t('Each tile needs a lift under grip, then a flat landing within 8.5 mm and 0.103 rad of the printed target.',
      '每片字牌都必须在夹持中抬起，平放后位置偏差不超过 8.5 毫米、朝向偏差不超过 0.103 弧度。'),
    push:t('A force moves the first tile after the scan. It must shift over 4 mm. Each tile must rise under grip and land flat within 8.5 mm and 0.103 rad.',
      '首次扫描后对第一片字牌施力，它应移动超过 4 毫米。各字牌都要夹起、平放，位置偏差不超过 8.5 毫米、朝向偏差不超过 0.103 弧度。'),
    cube:t('Turn the top layer −90° within 0.08 rad. Keep the base upright within 12 mm. Both grippers must carry load for eight commands during the turn.',
      '顶层转动 −90°，偏差小于 0.08 弧度。主体保持直立，位置偏差小于 12 毫米。转动时双爪同时受力至少八条指令。'),
    bud:t('Both earbuds must rise under grip and stand within 6 mm of their sockets. A pad must touch the lid and close it to at least −0.08 rad.',
      '两只耳机都须夹起并直立放入槽内，偏差小于 6 毫米。夹指必须触碰盒盖并将角度推至至少 −0.08 弧度。'),
    marker:t('The code makes one insertion. Lift the left marker above 90 mm under grip and leave both ends in the cup. The right marker stays in the scene.',
      '程序只执行一次插笔。左笔须在夹持中升至 90 毫米以上，最后两端都在杯中。右笔保留在场景中。')
  };
  const shared=notes(scene,t);
  const reuse=name=>[name,shared.lines[shared.keys[name]],shared.guide.notes[shared.keys[name]]];
  const rows=[
    ['begin','job = play(C,m,Z,G,A,n,p)',t('Create one resumable instance. The only code transformation inserts a yield around each external callback. Cheng’s expressions and scikit-learn DBSCAN run in CPython.',
      '创建一个可恢复的程序实例。只在五种外部回调处插入 yield。Cheng 的表达式和 scikit-learn DBSCAN 都在 CPython 执行。')],
    ['resume','request = resume(play)',t('Run the published Python until its next callback or return. The interpreter reports source lines and calls. A pause marks the exact waiting expression throughout the helper.',
      '执行公开 Python 到下个回调或返回为止。解释器报告源码行和真实调用。辅助函数执行期间，暂停标记指向等待中的精确表达式。')],
    ['surface','shapes = geometry(qpos)',t('Only on C(). Compute live contact shapes in a scratch MuJoCo state. Exclude the table, grippers and decorative meshes.',
      '仅在 C() 调用时，用独立的 MuJoCo 状态读取当前碰撞几何。剔除桌面、夹爪和装饰网格。')],
    ['scan','cloud = scan(shapes)',t('Each 1 mm square samples the highest visible surface. Height is rounded to millimeters. The guide has color index 28. All other contact shapes use 1. C(230) and C() use this same view.',
      '每个 1 毫米方格取最高可见表面，高度取整到毫米。目标垫颜色编号为 28，其余碰撞体为 1。C(230) 和 C() 使用同一视角。')],
    ['plan','move = plan(request)',t('Interpret m as pose, Z as height, G as half-opening and A as first-gripper yaw. Lengths are millimeters. A second Z argument requests a relative move. Unspecified coordinates hold.',
      'm 指定位姿，Z 指定高度，G 指定半开度，A 指定第一只夹爪的偏航。长度单位为毫米。Z 的第二参数表示相对移动。省略的坐标保持不变。')],
    ['sample','hands = sample(move, j)',t('Advance only our motion helper by one 20 ms command using cubic interpolation. Python waits at the indicated call. The policy does not read fresh data here.',
      '本地动作辅助函数通过三次插值推进一条 20 毫秒指令。原程序停在标记的调用处，此时不读取新观测。')],
    ['hold','hands = hold(last)',t('After play returns, leave the servos at the last command for 40 control periods and check the resting state.',
      'play 返回后，保持最后的舵机目标 40 个控制周期，检查落稳状态。')],
    ['target','ctrl[:] = servos(L, R)',t('Send XYZ, yaw, roll and half the opening to the actuators. The unused gripper stays outside the work area.',
      '向执行器发送 XYZ、偏航、滚转和半开度。未用的夹爪停在工作台外。')],
    reuse('force'),reuse('advance'),reuse('loads'),reuse('clear'),
    ['check','placed = inspect(scene)',rules[task]],
    ['score','result = local_check()',t('All goals must hold for the last five commands with no pad load. This is a local contact test. It does not measure the author’s benchmark score.',
      '最后五条指令均须满足目标且无夹指受力。此判据仅适用于本站接触实验，无法验证作者原始基准成绩。')]
  ];
  const keys=Object.fromEntries(rows.map(([key],i)=>[key,i]));
  return {keys,lines:rows.map(row=>row[1]),guide:{
    title:t('999 bytes with live point clouds','999 字节程序与实时点云'),
    summary:t('Cheng’s program senses only at C(). While a move runs, the original Python waits. We reconstructed the sensor, motion helpers, grippers and checks. ',
      'Cheng 的程序仅在 C() 调用时感知。移动时，原程序等待动作完成。传感器、动作辅助函数、夹爪和判据由本站重建。')+rules[task],
    notes:rows.map(row=>row[2])}};
}
