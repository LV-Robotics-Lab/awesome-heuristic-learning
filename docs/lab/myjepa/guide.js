// A task-specific reading guide. The execution site determines which
// operations actually run and records the value at each occurrence.
export function guide(task,t,explain){
  const lines=[],notes=[],ids=new Map();
  const row=(...args)=>explain?explain(put,...args):put(...args);
  function put(key,statement,en,zh){ids.set(key,lines.length);lines.push(statement);notes.push(t(en,zh))}
  const rowTask=['push','jepa'].includes(task);
  const title={
    jepa:t('Place the letters in order','按顺序摆好字母'),
    push:t('Can the arm recover after two pushes?','两次推走 J 后，机械臂能找回来吗？'),
    cube:t('Turn the upper face by a quarter turn','双臂配合把顶面转过 90°'),
    marker:t('Place the marker in the socket','把标记笔插入底座'),
    buds:t('Seat both earbuds and close the lid','放好两只耳机并合上盒盖')
  }[task];
  row('request','image = yield camera_name',
    'The policy asks for an image. The previous tool command stays active until the next camera sample every four motor updates.',
    '程序请求图像。环境每四次电机更新采一次图，等待时保持上一条末端指令。');
  row('image','rgb = camera.observe(scene)',
    'The CPU sensor uses the current geometry. The overhead image has 2,048 × 1,152 pixels. Each wrist view has 192 × 144 pixels.',
    'CPU 相机根据当前几何生成图像。俯视图有 2048 × 1152 像素，腕部图有 192 × 144 像素。');
  row('coarse','crop = find_colour(rgb[::5, ::5])',
    'Test every fifth pixel along each axis. At least three matches are needed for a region to inspect.',
    '沿两个方向每隔五个像素取样。至少三处符合颜色阈值，才能确定检查区域。');
  row('project','points = project(crop, height)',
    'Rescan the crop at full resolution. Intersect camera rays with the known plane of this painted feature, in millimetres.',
    '以原分辨率重扫局部区域。用相机射线与已知标记平面求交，得到毫米坐标。');
  if(task==='cube'){
    row('cube','centre, angle = square_pose(points)',
      'Fourfold symmetry makes the fourth moment useful for estimating the orientation of the square face.',
      '方块顶面具有四重对称性，程序用四阶矩估计朝向。');
    row('turn','base, start, end = face_angles(angle)',
      'The left fork lifts the cube. The right gripper closes on the raised face and turns it by 90°.',
      '左侧叉爪举起方块。右侧夹爪夹住升起的顶面，再旋转 90°。');
  }else{
    row('rail','goal = locate_pink_stripe(points)',
      'The pink stripe gives the destination axis and centre. Correct the known offset of the stripe to locate the target.',
      '粉色标记给出目标方向和中心。减去标记相对目标的已知偏移，得到放置位置。');
    if(rowTask)row('letter','position, angle = letter(rgb, j)',
      'The second moment gives an axis. The third resolves its sign. The final flag says whether the orientation needed a half turn.',
      '二阶矩确定轴向，三阶矩判别正反。最后的布尔值表示是否需要调转 180°。');
    else{
      row('cap','near = yellow[distance < 15]',
        'Look for yellow pixels within 15 mm of the coloured half of each cap.',
        '寻找离端部彩色标记不超过 15 毫米的黄色像素。');
      row('item','centre, angle = fit_cap(near, mark)',
        'Use the midpoint of the two colour centres and the direction from the first colour to yellow.',
        '取两个颜色中心的中点，再用指向黄色的方向确定朝向。');
    }
    row('assign','arm, slot = assign(item, goal)',
      rowTask?'Use the left arm for the two leftmost pieces. The desired order remains J, E, P, A.':'The object index determines the arm and the socket. The target is computed from the stripe.',
      rowTask?'左侧两块交给左臂。目标顺序始终是 J、E、P、A。':'物体编号决定手臂和插槽，目标由标记条算出。');
    row('angles','pick, place = choose_angles(item, slot)',
      'Compare equivalent approach angles in half-turn increments. The chosen pair limits wrist rotation while keeping the grasp direction consistent.',
      '比较相差半圈的等效角度。选择兼顾腕部转角和夹持方向的一对角度。');
    if(rowTask){
      row('wait','repeat_last_command(7)',
        'Hold for seven tool commands at 29 mm above the final grip height, then request the active wrist view.',
        '在最终夹持高度上方 29 毫米保持七条指令，再请求当前手臂的腕部图像。');
      row('votes','visible = present(wrist_rgb, j)',
        'Test the expected colour at 17 rows of four pixels. At least 58 of 68 votes must agree before the arm descends and closes.',
        '在 17 行、每行 4 个位置检查目标颜色。68 票中至少 58 票通过，手臂才继续下降并合爪。');
      row('retry','if not visible: retreat_and_rescan()',
        'On a miss, retreat to the home pose, request a fresh overhead view, and re-estimate this letter. Stop after five unsuccessful approaches.',
        '目标偏离时，退回初始姿态，请求新的俯视图，再定位这个字母。连续五次未找到便停止。');
    }
    row('carry','close_lift_place_release(arm, slot)',
      'Lower to the grasp, close, lift, transfer, open and withdraw. The reported gap is the slide target per finger in millimetres.',
      '下降到夹持位置，合爪、抬升、搬运、张开并撤离。间隙值表示单根手指的目标滑动量，单位为毫米。');
    if(task==='buds')row('lid','sweep_lid(right_arm, goal)',
      'The right gripper sweeps the lid shut after both insertions. The evaluator checks finger contact and the final hinge angle.',
      '两只耳机放入后，右爪扫过盒盖。评测检查手指接触和最终铰链角。');
  }
  row('waypoint','n = waypoint_duration(start, end)',
    'Select a command count from distance, rotation and the requested minimum. Four additional stationary commands follow each move.',
    '根据距离、转角和规定下限选取指令数。每次移动后保持四条指令。');
  row('blend','u[arm] = cosine_blend(start, end, k/n)',
    'The cosine interpolation supplies tool position, angle and finger opening. The other arm keeps its command.',
    '余弦插值给出末端位置、角度和手指开度。另一只手臂保持当前指令。');
  row('hold','yield last_pair',
    'Repeat the final tool commands for four cycles so the position servo can settle.',
    '重复四次最终末端指令，让位置伺服稳定。');
  row('ik','q, count = bounded_ik(u)',
    'Solve both six-joint chains analytically. Subdivide any change larger than 0.045 rad in one joint, preserving every waypoint.',
    '解析求解两条六关节运动链。单关节变化超过 0.045 弧度时细分指令，保留所有路径点。');
  if(task==='push')row('push','if near_J: apply_force(4)',
    'The environment applies force for four motor updates when an arm is low and near J. The image program receives no push signal.',
    '手臂靠近 J 且高度足够低时，环境连续四次电机更新施力。图像程序收不到推力通知。');
  row('step','servo_step(q, substeps=5)',
    'Each 10 ms motor update advances MuJoCo five times. The evaluator checks forbidden contacts between observations.',
    '每次 10 毫秒的电机更新让 MuJoCo 推进五步。两次观测之间也会检查禁止的接触。');
  row('contact','update_grasps_and_events()',
    'A lift needs both pads on the same object at least 50 mm above its target height. Count the hands that actually lifted a piece.',
    '抬升时，两侧指垫须同时接触同一物体，物体比目标高度高出 50 毫米以上。记录真正举起过物体的手臂。');
  row('reject','if errors: stop_commands()',
    'The motion loop can stop on a reach, joint, contact or timeout error. The evaluator still checks the terminal state.',
    '不可达、关节越界、碰撞或超时都会中止动作。评测器仍检查末态。');
  row('settle','hold_final_command(40)',
    'Hold the last bounded motor reference for forty updates while contacts and velocities settle.',
    '保持最后一条满足约束的电机指令四十次，让接触和速度稳定。');
  row('grade','grade_pose_and_motion()',
    'Over the final twenty updates, record the worst 3D position and orientation errors, remaining speed, withdrawal and any hinge error.',
    '在最后二十次更新中，记录最差三维位置误差、朝向误差、残余速度、撤离情况和铰链误差。');
  row('result','return verdict(errors, contacts)',
    'Combine the trajectory and terminal checks. A terminal placement cannot erase an earlier collision or a missing lift.',
    '合并轨迹和末态检查。即使最终位置正确，中途碰撞或未真正抬升仍会判失败。');
  return {lines,guide:{title,notes,summary:t(
    'The controller receives RGB only. The motion and score rows belong to the experiment. Original loads the three upstream Python files.',
    '控制器只接收 RGB 图像。运动和判分行属于实验环境。原始代码页从作者仓库读取三个 Python 文件。')},
    mark(key,value,boundary,final){
      const line=ids.get(key);
      if(line==null)throw Error('Unmapped operation '+key);
      return {line,value,boundary,final};
    }};
}
