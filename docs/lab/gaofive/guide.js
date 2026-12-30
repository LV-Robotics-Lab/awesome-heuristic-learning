// The dictionaries select explanations only. Each event is emitted by the
// running policy, never inferred from a scheduled list of motions.
function listing(t){
  const lines=[],notes=[],ids=new Map();
  return {
    row(key,line,en,zh){ids.set(key,lines.length);lines.push(line);notes.push(t(en,zh))},
    end(title,summary){
      return {lines,guide:{title,summary,notes},mark(key,value,boundary=false,final=false){
        const line=ids.get(key);
        if(line==null)throw Error('Unknown trace event '+key);
        return {line,value,boundary,final};
      }};
    }
  };
}
export function gaoGuide(task,t){
  const {row,end}=listing(t),letters=task==='jepa'||task==='tracking';
  const titles={
    jepa:t('Read the strokes and spell JEPA','按笔画识别并摆好 JEPA'),
    tracking:t('Find J again after four pushes','四次扰动后怎样找回 J？'),
    marker:t('From two flat markers to an upright pair','把平放的两支笔插进杯中'),
    cube:t('Support the base while turning one layer','一只爪握底座，另一只爪转动侧层'),
    airpods:t('Seat the earbud before pressing the lid','先放入耳机，再压下盒盖')
  };
  const tests={
    jepa:t('Every block must rise above 35 mm. At rest all four must be within 5 mm and 5° of their targets, with height error under 1 mm.','四块都要升过 35 毫米。落地后每块的平面误差小于 5 毫米，转角误差小于 5°，高度误差小于 1 毫米。'),
    tracking:t('At each push plus 188 commands, check displacement over 40 mm, lift over 35 mm and all letters within 5 mm, 5° and 1 mm in height.','每次施力后第 188 条指令检查位移超过 40 毫米、抬高超过 35 毫米，以及全部字母的平面、转角和高度误差分别小于 5 毫米、5° 和 1 毫米。'),
    marker:t('Both pens must rise past 120 mm and end inside the cup. Position error and tilt must stay below 8 mm and 8°.','两支笔都应升过 120 毫米，落入杯内且笔尖和笔尾跨过杯沿，平面偏差小于 8 毫米，倾斜小于 8°。'),
    cube:t('Require simultaneous jaw contact with both parts during the turn. The object must return to center within 5 mm, with height error under 1 mm and rotation within 5° of a quarter turn.','转动时双爪要分别接触两部分。落地后离中心不到 5 毫米，高度误差小于 1 毫米，转角距 90° 小于 5°。'),
    airpods:t('Check the right grip, seated upright bud and left contact with the lid in sequence. The bud must remain seated and the hinge must end below 4°.','依次检查右爪抓取、耳机直立入槽和左爪碰到盖子。最终耳机仍须在槽内，盖子开角小于 4°。')
  };
  row('see','raw = see()','Read a flat overhead RGB image. Rotating the viewer never changes the sensor.','读取俯视 RGB 图。旋转演示视角不会影响策略看到的画面。');
  row('calibrate','if first: gain, shift = calibrate(raw)','Use the mat for channel gains and the silver wrist at home for a translation. This runs on the first observation only.','首帧用桌面颜色校正亮度，再用初始银色腕部位置估计图像平移。');
  row('correct','frame = correct(raw, gain, shift)','Translate and color-correct the sensor frame. Click RGB to enlarge the latest input.','把图像移回标称位置并校色。点击 RGB 放大最近读入的图像。');
  row('mask','mask = (S >= 180) & (V >= 150)','Keep vivid pixels in HSV space. The value counts the retained pixels.','转到 HSV 空间，保留高饱和、高亮度的像素，输出保留的像素数。');
  row('blobs',task==='cube'?'parts = [all_nonzero(mask)]':'parts = external_contours(mask)',
    task==='cube'?'Fit all visible colored stickers together.':'Extract outlines of disconnected colored regions.',
    task==='cube'?'合并可见的彩色贴片，一起拟合方块。':'提取每一片独立色块的外轮廓。');
  if(task==='marker')row('stripe','if contour_area(part) < 200: skip','Ignore short fragments near white stripes.','跳过白色条纹附近的小色块。');
  row('box','x, y, angle = min_area_rect(part)','Fit a rotated rectangle in pixels. Reduce its angle modulo 90 degrees.','以像素为单位拟合最小旋转矩形。按 90° 周期归一化角度。');
  if(task==='jepa')row('classify','if stroke_id(mask, box) != k: skip','Test at most three stroke locations. Each branch stops as soon as the letter is known.','最多检查三个笔画位置。能确定是哪一个字母时就停止检查。');
  if(task==='marker')row('side','if (x > 300) != right: skip','Assign the left and right pen by image position.','按图中的左右位置给两只夹爪分配笔。');
  if(task==='tracking'){
    row('row','if x > 210 and y > 244: skip','Ignore the other three letters on the bottom row.','跳过底部一排的另外三个字母。');
    row('clip','if y < 32: center = repair_edge(part)','When the top is clipped, use the visible contour and known block height to correct the center.','上缘被裁掉时，根据可见轮廓和已知尺寸补偿中心。');
  }
  row('point','grip = transform(center, offset)','Convert image coordinates to millimeters, rotate the offset and add it to the center.','把图像坐标换为毫米，再按物体角度旋转抓取偏移量。');
  if(task==='tracking')row('displaced','if y > -70: wait(21), look_again()','If J has left the row, hold for 21 commands and take another photo. Otherwise hold for nine commands before checking again.','J 离开目标行后，先保持 21 条指令再拍照。否则保持 9 条指令后继续查看。');
  if(letters)row('letter','arm = letter_index // 2','The left gripper handles J and E. The right handles P and A.','左爪负责 J 和 E，右爪负责 P 和 A。');
  row('grasp','pick(arm, grip, height, jaw_gap)','Move above the selected point, descend, then close the jaws. Each displayed gap is the half-opening.','移到抓取点上方，下降，再合拢夹爪。显示的开度是两指间距的一半。');
  if(letters||task==='airpods')row('place','place(arm, fixed_target)','Move to the known target and lower the object before releasing and retreating.','移动至固定目标上方，降低物体，松开并收回。');
  row('goal','start, goal = go(arm, duration, changes)','Keep unspecified coordinates unchanged. L and R identify each tool. The vector gives the target XYZ in millimeters.','保留未指定的坐标，L、R 表示左右夹爪，向量为以毫米计的 XYZ 目标。');
  row('blend','q = start + (goal - start) * smooth(u)','Interpolate all seven commanded values with a cubic curve. The live values are XYZ and the half-opening.','用三次曲线插值七个控制量。这里显示 XYZ 和夹爪半开度。');
  row('step','send(q)  # 50 Hz','Each command advances five servo targets. MuJoCo integrates two 2 ms steps per target. The task scorer observes contacts independently.','每条指令分成五个伺服目标，每个目标由 MuJoCo 推进两个 2 毫秒步。判分器独立读取接触。');
  row('settle','hold_last_command()','Keep the final target fixed for 30 more commands so the objects can settle.','保持末条指令 30 次，让物体稳定。');
  row('check','if step % 5 == 0: check_contacts_and_pose()',tests[task],tests[task]);
  row('result','return all(checks) and no_warnings','All six final checks must pass. Small numerical differences across builds can change contacts and lid motion.','六次终检必须全部通过。不同编译环境的微小数值差异会影响接触和盒盖运动。');
  return end(titles[task],task==='tracking'?t('Gao’s gripper observes J between planned moves. Four short pushes disturb it. Each grasp runs without another image.','Gao 的夹爪在规划动作之间反复观察 J。四次短促推力会让它移位，每段抓取期间不再读图。'):
    t('Gao’s controller receives the task name and a single overhead image. The remaining commands use that image and known object dimensions and targets.','Gao 的策略只接收任务名和一张俯视图。后续动作都使用这张图、已知物体尺寸和固定目标。'));
}
export function tangGuide(task,t){
  const {row,end}=listing(t),tracked=task==='tracking';
  row('head','head = render(origin + shift)','The test supplies two synthetic overhead images. B moves the target 10 mm from A. The policy receives pixels, the task and 16 joint values.','测试生成两组俯视图。B 的目标相对 A 平移 10 毫米。策略只接收图像、任务和 16 个关节量。');
  row('mask','points = Z(mask, plane_height)','Back-project the selected pixels onto a plane at the assumed object height.','按已知平面高度将颜色掩码中的像素反投影到桌面坐标。');
  if(task==='jepa'||tracked){
    row('moments','grip = moments(points)','Use fourth moments for the axes and skew to choose the quadrant. The object in this test is a colored proxy.','四阶矩估计轴向，偏度选择象限。测试使用合成色块代替完整物体。');
    if(!tracked)row('order','ids = select_two_leftmost(poses)','Sort by horizontal position, select the two leftmost blocks and process them in letter order.','按水平位置排序，左臂先处理最靠左的两个色块，按字母顺序行动。');
  }
  if(task==='cube')row('cube','pose = combine(blue, red)','The blue region has twice the weight of the red one. Their centers give the approach angle.','蓝色区域权重是红色的两倍，两个中心的方向确定接近角度。');
  if(task==='marker')row('marker','grip, cup = locate_marker(head)','Trim outliers around the dark pen and use the far end for orientation. Only the first approach is checked.','剔除深色笔杆周围的离群点，用远端估计朝向。只检查首次接近。');
  if(task==='airpods')row('bud','case = infer_case_axis(lid, back)','Use the lid axis and the case body to choose the sign. This probe follows the right arm toward the case.','从盖子主轴和盒体位置确定朝向。这里跟踪右臂首次接近盒子的动作。');
  row('ik','q_goal = IK(arm, grip, angle)','Solve the two 285 mm links and the 140 mm tool offset analytically. The 3D links illustrate this kinematic model.','按两段 285 毫米连杆和 140 毫米工具偏移解析求逆解。三维连杆按此运动学模型绘制。');
  row('reach','if fk_error(q_goal) > 0.1: skip','Reject targets whose forward-kinematic check exceeds 0.1 mm.','正运动学复核误差超过 0.1 毫米时跳过该目标。');
  if(task==='cube'||tracked)row('home','q_goal = home[arm]','Restore the joint values saved at the beginning of this approach. The synthetic initial vector is all zeros.','恢复本段开始时保存的关节值。测试提供的初始关节向量全为零。');
  row('queue','commands.extend(cubic(q, q_goal))','Choose a sample count from the joint limits and append a smooth sequence. Values show newly added and total commands.','按关节增量上限计算插值数量，加入一段平滑指令。显示新增条数与队列总长。');
  if(tracked){
    row('window','watch = descent_interval(queue)','The policy watches the wrist camera only during the queued descent.','只在队列进入下降区间时检查腕部图像。');
    row('wrist','lost = distance(blue_center, last) > 31','The test removes the blue patch. Fewer than 1,301 blue pixels gives a zero centroid.','此时测试移除蓝色色块。蓝色像素不足 1,301 个时，质心按零处理。');
    row('cancel','if lost: clear_queue_and_return()','Cancel the remaining descent and return home. A new head frame then shows the shifted blue piece.','取消后续下降并回到初始位。下一张俯视图才出现移位后的蓝色色块。');
  }
  row('next','q = commands.pop(0)','Advance one queued joint command. The probe assumes exact tracking and supplies this vector as the next joint observation.','执行队首的一条关节指令。探针假定关节精确跟随，并将该向量作为下一帧关节观测。');
  row('approach','tip = fk(q)','Read the active gripper tip from the joint vector. Stop at the first command that reaches the tested approach height.','用关节向量算出夹爪末端，到达指定高度的第一条指令即为测试终点。');
  row('point','record_first_approach(tip.xy)','Record the first planar approach location for this input. No contact or insertion is scored.','记录这组输入首次接近的平面位置。测试不涉及接触或插入判分。');
  row('residual','return norm((B - A) - shift) <= 2.5','Subtract the known 10 mm displacement from the change in the two approach positions. A residual up to 2.5 mm counts as tracking.','用两次接近位置之差减去已知的 10 毫米位移，残差不超过 2.5 毫米即计为跟随。');
  return end(t('Does the gripper follow a 10 mm shift?','目标移动 10 毫米，夹爪跟上了吗？'),
    t('YQ’s paired test runs Zenghao Tang’s approach logic twice. Only the first approach is evaluated. The links show forward kinematics with exact joint tracking.','YQ 的配对测试运行两次 Zenghao Tang 的接近逻辑。只评估首次接近。连杆展示精确跟随指令时的正运动学。'));
}
