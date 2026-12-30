// Readable statements describe operations. Execution events come from policy.js and world.js.
export function trace({task,guard,samples:n,rev},t){
  const first=rev==='first';
  const lines=[],notes=[];
  const add=(code,en,zh)=>{lines.push(code);notes.push(zh?t(en,zh):en)};
  const burst=t(`Each see() averages ${n} noisy estimates of position and yaw. Each reading takes 4 ms. The input is a pose estimate, not a photograph. `,
    `每次 see() 平均 ${n} 次带噪声的位置和朝向估计，单次读取用时 4 毫秒。这里的输入是位姿估计，不是摄像头图片。`);
  const lift=t('The gripper checks again before closing. A shift over 3 mm can trigger a retry. It gets up to four attempts.',
    '夹紧前再次观测。目标偏移超过 3 毫米就可能重试，最多尝试四次。');
  const park=t('After release, lift the gripper out of the scoring area.','放开物体后把夹爪移出判分区域。');
  let title,summary,check;
  if(task==='pods'){
    title=t('Why move an earbud away from the case?','为什么先把耳机推远？');
    summary=t('A nearby earbud can put the palm in the path of the lid. On layout 376298603 the first program misses the right socket. The revision doubles the samples per reading and slides an earbud outward if it is within 91 mm of the case center.',
      '耳机太靠近盒子时，手掌可能撞到盒盖。在布局 376298603 上，首版没有把右耳机放进槽里。改版将每次测量的采样数从 6 次增加到 12 次，耳机距盒中心小于 91 毫米时还会先往外推。');
    add(`p, _, a = see("case", n=${n})`,'p is the case center in millimeters. a is its yaw in radians. The sockets sit 15 mm to either side of p.','p 表示盒子中心，单位毫米。a 是平面朝向角，单位弧度。左右插槽各距中心 15 毫米。');
    if(guard){
      add('    x = see(k).xy  # L, R','Look up each earbud k and its lateral socket offset s. Measure the distance from the case before trying a grasp.','k 是左右耳机，s 是槽位的左右偏移。抓之前测量耳机到盒子的距离。');
      add('    if dist(x, p) < 91: slide(k, 24)','Close the jaws, come down beside the earbud and push it 24 mm radially away from p. The rest of the policy measures its new pose.','夹爪合拢，降到耳机旁边，沿远离盒子的方向侧推 24 毫米。后续抓取会重新观测耳机。');
    }
    add(guard?'    q, yaw = lift(k)':'for k, s in sockets: lift(k)',lift);
    add('    turn_upright_and_align(p + rot(a, s))','Rotate the wrist by 90° and line up with the socket in the case frame.','将手腕旋转 90°，让耳机对准盒子坐标系中的插槽。');
    add('    recenter_and_release(k, drop=40.5)','Read k after the turn. Offset the wrist to compensate for slip, lower it, then open the jaws.','竖起耳机后再读取一次。补偿夹爪内的滑动，下降、松爪。');
    add('    verify_seat(k, height=34, tol=2)','The controller stops if the center is over 4 mm off target or the height differs by more than 2 mm. The final score checks the actual tip separately.','中心偏差大于 4 毫米或高度误差大于 2 毫米就停止。最终判分另看实际的尖端。');
    add('push_lid_then_press(p, a)','Five wrist targets move behind the open lid, push forward and press down.','依次执行五个手腕目标，从后方推动盒盖，再下压。');
    check=t('Both tips must be within 3.6 mm laterally and 1.6 mm in depth, with tilt at most 8°. Both buds must have cleared 85 mm and the lid must close to within 3°.',
      '两个尖端的水平误差要在 3.6 毫米内，深度误差在 1.6 毫米内，倾斜不超过 8°。两只耳机都要抬到至少 85 毫米，盒盖开角不超过 3°。');
  }else if(task==='cube'){
    title=t('Turn the top layer without moving the base','只转顶层，底座保持原位');
    summary=t('The two wrists act in sequence. One holds the cube up while the other turns the top. Compare the grip estimate and release sequence across revisions.','两个手腕依次动作。一个托住方块，另一个旋转顶层。可以比较两个版本的定位与松爪方式。');
    add(`p, _, a = see("base", n=${n})`,'Estimate center p and yaw a of the lower two layers.','估计下两层的中心 p 和朝向 a。');
    add('lower_gripper.lift(p, a)','The side gripper approaches, closes and lifts.','侧面夹爪接近、夹紧并抬起方块。');
    add(first?'p, z, a = see("base")':'p, z, a = fuse(p, a, see("base"))','After lifting, abort if z is below 45 mm. The revised version averages position and heading before and after the lift.','抬起后高度 z 低于 45 毫米就停止。改版会平均抬起前后的平面位置和朝向。');
    add('upper_gripper.grasp(p, z + 31.7, a)','The other gripper closes on the top layer.','上方夹爪夹住顶层。');
    add('b = turn_to(a + pi / 2)','Command a quarter turn. b is the commanded wrist yaw.','手腕转四分之一圈。b 是手腕的目标角度。');
    add('twist = yaw("top") - yaw("base")','Measure relative rotation after contact. The whole cube can move a little.','接触后测量上下层的相对角度，整块方块也可能跟着转了一点。');
    add('correct(b + .92 * (pi / 2 - twist))','Compensate for 92% of the observed angular error.','用剩余角度误差的 92% 修正手腕目标。');
    add(first?'open_to(39)':'open_in_stages(31, 31.6, 39)','Each number is the half gap in millimeters. The revision opens gradually to reduce the impulse.','数值为半个夹爪开度，单位毫米。改版分步释放以减小冲击。');
    add('lower_and_park()','Return the cube to the table, then move both wrists away.','放回桌面后移开两个手腕。');
    check=t('Both grippers need simultaneous contact. The top must turn 90° ± 3°. The base must stay within 4 mm and 4° of its start, with tilt at most 3°.','两个夹爪必须同时夹住方块，顶层旋转 90° ± 3°。底座偏移不超过 4 毫米，朝向变化不超过 4°，倾斜不超过 3°。');
  }else if(task==='marker'){
    title=t('Stand a marker in a cup','把笔竖放进杯子');
    summary=t('The grasp is deliberately off center. The long end points down after a quarter turn. A new reading over the cup lets the wrist correct for slip.',
      '抓取点有意偏离笔的中心。旋转四分之一圈后，较长的一端朝下。在杯口再次测量，补偿笔在手里的滑动。');
    add('g = see("cup").xy','g is the center of the circular opening.','g 是圆形杯口的中心。');
    add('q = approach("pen", offset=34)','Find the point 34 mm along the pen from its center.','沿笔身方向从中心偏移 34 毫米，找到抓取点。');
    add('recheck_then_lower(q, z=9)',lift,'');
    add('if stable(): close_jaws()','A large shift or change of angle restarts the approach.','位置或角度变化过大就重新靠近。');
    add('raise_and_check(z=214)','A new height reading verifies that the pen came up with the gripper.','测量高度来判断笔是否随夹爪一起抬起。');
    add('roll(pi / 2)','Turn the pen upright by rolling the wrist.','手腕滚转，让笔竖起来。');
    add('move_over(g)','Carry the pen over the opening before descending.','先移到杯口上方再下降。');
    add('lower(g + (g - see("pen").xy), z=114)','Counter the observed offset using the opposite displacement.','向偏差的反方向移动，实现位置补偿。');
    add('release_and_retract()','Open the jaws and retreat vertically to avoid tipping the pen.','松爪后垂直撤离，避免碰倒笔。');
    check=t('Lift above 160 mm. The tip must land within 11 mm of the center and 3 mm of the bottom. Tilt must stay within 8°.','笔需抬至至少 160 毫米，笔尖距杯底中心水平不超过 11 毫米、高度差不超过 3 毫米，倾斜不超过 8°。');
  }else{
    title=t('Spell JEPA with loose letters','把散落的字母摆成 JEPA');
    summary=task==='disturb'?t('Two physical pushes arrive during the run. The policy knows neither their timing nor their direction. It scans all four targets again after each placement.',
      '仿真中有两次真实施力。程序不知道外力的时刻和方向，每摆完一个字母就从头检查四个目标。'):t('After each placement the same loop inspects the letters from J through A again. Compare this with the layout that adds two pushes.','每放完一个字母都会重新从 J 检查到 A。可以切换到加入两次外力的场景比较。');
    add('g = see("goal" + k).xy','For each letter k, read its target g above the matching colored line.','依次读取字母 k 对应彩色横线上的目标位置 g。');
    add('k = first_off_target(tol=3, yaw=.045)','Select the first letter more than 3 mm or 0.045 radians away from its target.','找到首个距离超过 3 毫米或角度误差超过 0.045 弧度的字母。');
    add('q = approach(k, grips[k])','A small table gives one grasp point, approach angle and half-width per letter. Rotate the point into world coordinates.','表中给出每个字母的抓取点、接近角度和半宽。按实测朝向把点转到世界坐标系。');
    add('recheck_and_lift(k, q)',lift,'');
    add('carry(g + offset[k])','Move to the slot, allowing for the off-center grasp.','将字母移到目标上方，考虑抓取点偏移。');
    add('align(g - see(k).xy, -yaw(k))','Measure the remaining position and orientation error at the target, then correct both.','接近目标后重新测量水平位置和朝向，补偿两种误差。');
    add('release_and_rescan()','The loop can make up to twelve placements, including repairs after an unexpected push.','最多放置十二次，包括被推走后重新摆放。');
    check=t('Each letter must clear 45 mm once and finish within 4 mm and 4° of the target, 3° of vertical and 1 mm of resting height. In the disturbed task both pushes must displace a letter at least 12 mm.',
      '每个字母都要抬至至少 45 毫米，最终水平误差不超过 4 毫米、朝向误差不超过 4°、倾斜不超过 3°、高度差不超过 1 毫米。扰动任务还要求两次各推开至少 12 毫米。');
  }
  if(task!=='cube'){lines.push('park()');notes.push(park)}
  lines.push('result = judge_after_settling()');
  notes.push(check+' '+t('The tool must clear 55 mm.','夹爪离台高度须达到 55 毫米。'));
  return {lines,guide:{title,summary:burst+' '+summary,notes}};
}

export function replayTrace({feedback,clean,tape},t){
  const times=feedback.events.map(([s,k])=>k+' @ '+s.toFixed(3)+' s').join(' · ');
  const wait=tape.filter(e=>e===null).length;
  const lines=[
    'for args in tape:',
    '    if args is None: c.step(2)',
    '    else: c.move(*args)',
    'for _ in range(120): c.step(2)',
    'result = judge(c)'
  ];
  const notes=[
    t(`Run B produced ${clean.moves} commands and ${wait} sample delays on this layout. No pose or joint trajectory was recorded.`,`B 组在此布局实时生成了 ${clean.moves} 条指令和 ${wait} 次采样延时。没有记录物体或关节轨迹。`),
    t('Two physics steps use the same 4 ms as a sensor reading. No measurement reaches the controller.','仿真前进两步，用掉与一次观测相同的 4 毫秒。控制器不读取观测值。'),
    t('Send the recorded wrist target. The gripper and letters still respond to contact and the pushes.','按 B 组的腕部指令驱动夹爪。接触和推力会实时改变夹爪与字母的位置。'),
    t('Each visit advances two 2 ms steps. The full 120 visits cover 480 ms of settling.','每次执行两步，每步 2 毫秒。共执行 120 次，等待字母静置 480 毫秒。'),
    t('Use the same lift, position and angle tests as run A. Both pushes must displace their target by at least 12 mm.','用 A 组相同的标准检查抬升、位置和角度。两次外力都必须让目标字母移动至少 12 毫米。')
  ];
  return {lines,guide:{
    title:t('Can the same commands recover after two pushes?','原样执行指令，能应对两次推力吗？'),
    summary:t(`Run A sets the push times. Run B disables the forces and records commands. Run C applies those commands with both forces back on. ${times}`,`A 组确定推力时刻。B 组关闭推力并记录指令。C 组在相同布局上恢复两次推力，照着 B 组执行。${times}`),
    notes
  }};
}
