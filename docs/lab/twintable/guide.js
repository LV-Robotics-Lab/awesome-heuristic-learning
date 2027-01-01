// Source text is read only from the verified runtime files.
export function guideFor(options,t,program,sim){
  const rows=[],lookup=new Map();
  const p=program.trimEnd().split('\n'),s=sim.trimEnd().split('\n');
  function line(numbers,en,zh,override=null){
    if(!Array.isArray(numbers))numbers=[numbers];
    for(const n of numbers){
      const src=(n<0?s:p)[Math.abs(n)-1]?.trim();
      if(!src)throw Error('Unexpected statement '+n);
      lookup.set(n,rows.length);
      const label=override||src;
      rows.push([n===-206?label:(n<0?'S':'P')+Math.abs(n)+'  '+label,t(en,zh)]);
    }
  }
  line(-45,'Build the selected layout, then apply 80 real physics steps before the clock starts. The policy never sees the seed or task ID.',
    '创建开局，先由求解器稳定 80 步，再开始计时。策略拿不到种子或任务编号。');
  if(options.revision==='idle'){
    line(3,'The official idle baseline holds the starting commands for 30 control ticks without requesting an image.',
      '作者提供的静止基线持续 30 拍发送起始目标，全程不请求图像。');
  }else{
    line([29,30],'Each row is one gripper’s home command in millimetres and radians. The program remembers its own targets.',
      '每一行存一个夹爪的起始目标，单位为毫米和弧度。程序记住自己发过的目标。');
    line(43,'Yield without a command to ask for the overhead image. Resume the generator with those RGB bytes.',
      '不给动作，挂起生成器以申请俯视图。收到 RGB 像素后继续执行。');
    line(-95,'Rasterise the current MuJoCo geometry at 640 × 480. The evaluator applies the seeded gains independently to each colour channel.',
      '把当前物理几何投影成 640 × 480 图像。评分环境用种子分别调整三个颜色通道的增益。');
    line([5,6],'Read colour planes and compare their ratios. The output reports the current image dimensions or the number of red pixels.',
      '读取颜色通道并比较比例。输出当前图像尺寸或红色像素数。');
    line(7,'Select a colour in RGB to isolate one of seven masks. Counts follow the returned order from blue to orange.',
      '在 RGB 视图点选颜色，可单独查看某组掩码。按返回顺序依次统计蓝、绿、红、黄、品红、青和橙。',p.slice(6,10).map(x=>x.trim()).join(' '));
    line([44,68,84],'Use visible pixels to select a task. Cyan identifies the cube core, magenta the row guide and green the cup. The remaining route handles the case.',
      '用像素数选择任务。青色提示转动方块，品红色提示字母排列，绿色提示笔杯，否则执行耳机入盒。');
    line([13,14],'Collect pixels of the selected colour. One pixel spans one millimetre. Recenter the coordinates and flip the vertical axis.',
      '收集选定颜色的像素。每像素一毫米，移到图像中心为原点，并翻转纵轴。');
    line([15,16],'A centroid suffices for circular targets. A rectangular object needs an orientation estimate.',
      '圆形目标用像素质心定位。矩形物品还须估算方向。');
    line([21,22],'Search 101 orientations for a compact bounding rectangle. Each comparison uses the current trial angle and measured area in mm².',
      '依次尝试 101 个角度，寻找面积小的包围矩形。每次比较的面积单位是平方毫米。');
    line([25,26],'Convert the best rectangle back to tabletop coordinates. Its centre and yaw define a grasp.',
      '把最佳矩形换回桌面坐标。用中心和偏航角确定抓点。');
    line([45,46,47],'Two distinct masks locate the core and the face. Their relative position determines the orientation.',
      '两组不同颜色分别定位主体和活动层，用相对位置推断朝向。');
    line(49,'Compute two simultaneous targets. The opposite hand must keep holding the core during the rotation.',
      '计算两个同步目标。转动活动层时，另一只夹爪必须持续夹住主体。',p.slice(48,50).map(x=>x.trim()).join(' '));
    line([52,54,55,56],'Move both grippers through the coordinated turn, withdrawal, lowering and release.',
      '双爪按计划协调转动，随后撤出、放低并松开。');
    line([69,70,71,72],'Locate the row guide, choose the active hand and compute this letter’s destination.',
      '定位排列标记，选择执行的夹爪，计算本字母放置点。');
    line([73,74,75],'Re-estimate the object. Stop retrying when its centre is less than 4 mm from the requested slot.',
      '重新定位物体。到槽位的距离小于 4 毫米就停止重试。');
    line([77,78,79,80,81],'Place a block, move clear and ask for another picture. This is when a pushed letter can be seen and picked up again.',
      '放下方块、移开指垫，再申请一张图。被推开的字母可在这一刻重新被发现并抓取。');
    line([85,86,87,88],'Find the cup and order the pen grips from left to right. The first pen must settle before inserting the other.',
      '找出杯子，并按左右位置给笔的握持点排序。先让第一支笔落稳，再放第二支。');
    line(90,'Locate the blue ring of the open case. Only one camera frame is requested for this task.',
      '寻找开盖盒内的蓝色圆环。本任务仅申请一次相机图像。');
    line(91,'The last height argument sets the transfer altitude. The raised lid reaches 130 mm. Compare the 120 and 185 mm programs at the same start.',
      '末尾的高度参数决定搬运高度。竖起的盖板高 130 毫米。用同一起点对比 120 和 185 毫米两版。');
    line([92,93,94,95,96],'The left gripper returns home. The right gripper follows a closing arc in twelve increments, then withdraws.',
      '左夹爪回到原位。右夹爪分十二段沿弧线合盖，随后撤离。');
    line([60,61,62],'Read the fitted object pose and choose the grasp height and initial opening for this transfer.',
      '读取拟合位姿，选择本次抓取的高度和初始开度。');
    line([63,64,65,66],'Approach, close and lift. Cross at the selected height, descend, let go and lift clear.',
      '接近、合爪、提起，按选定高度横移。随后下降、松开并抬爪。');
    line([32,33,34],'Make a working copy of the two remembered command rows, set the requested endpoints and compute their deltas.',
      '复制双爪的目标记录，写入下一目标，计算两者差值。');
    line(35,'The largest required translation, rotation or opening change sets the number of 10 ms commands.',
      '位移、转角和开度变化中最费时的一项决定发出多少个 10 毫秒指令。',p.slice(34,36).map(x=>x.trim()).join(' '));
    line([38,39,41],'Blend targets with a cosine ramp and hold the endpoint for eight ticks. The display follows the active 2 × 7 command.',
      '用余弦曲线插值目标，再保持终点八拍。画面同步显示当前两行、每行七个控制量。');
  }
  line(-109,'Check shape, bounds and maximum changes. Convert millimetres to metres and command two jaw pads for each gripper.',
    '检查维度、取值范围与最大变化。把毫米换算成米，为每只夹爪的两片指垫下达目标。');
  line(-110,'Run four 2.5 ms MuJoCo steps. Contact impulses and friction move the objects. The program receives no forces or simulator state.',
    '执行四个 2.5 毫秒的 MuJoCo 物理步。物体由碰撞和摩擦带动。程序没有力或仿真真值输入。');
  if(options.task==='bud')line(-129,'When the right pad engages the lid, check if the earpiece is already upright in its seat. A collision early in transit can be detected here much later.',
    '右指垫推盖时检查耳机是否已竖直入槽。搬运途中的碰撞可能到这一步才判负。');
  if(options.task==='markers')line(-143,'Check that the correct hand lifts the next pen only once the first has been released in the cup.',
    '检查后一支笔是否由指定夹爪提起，并确认前一支已在杯中松开。');
  if(options.task==='disturbed')line([169,159].map(n=>-n),'Apply an external push for four control periods. Measure the displacement 30 ticks after onset. The agent must see the moved block again.',
    '施加持续四拍的外力，起推后第 30 拍测量位移。程序必须再次拍照观察被移动的方块。');
  if(options.task==='cube')line([-147,-152],'Track the live hinge and make sure the turning gripper withdraws while the other still holds the lifted core.',
    '测量铰链角度，转动侧撤出时另一只夹爪仍须提住主体。');
  line(-131,'Count only physical grips on both pads. Bits 1 and 2 denote the left pads, 4 and 8 the right pads. The numbers after the arrow count elevated ticks.',
    '仅双指垫实际夹持时累计提起拍数。左爪两片指垫对应 1 和 2，右爪对应 4 和 8。箭头右侧为累计提起拍数。');
  line(-172,'After the program stops, simulate another 300 ms under the last command before evaluating rest and release.',
    '程序结束后保持末次指令，再仿真 300 毫秒，检查是否释放和静止。');
  line(-206,'The original evaluator returns its result immediately on a failed check. The live Original tab identifies the return line.',
    '原评分程序在检查失败时立即返回。切换到原文可定位本次实际返回的行。',t('Cell.trial → verdict','Cell.trial → 判定'));
  return {lines:rows.map(x=>x[0]),lookup,guide:{title:t('A single controller for five tasks','一套程序处理五个任务'),
    summary:t('P marks policy statements and S marks the evaluator. A new frame exists only when the generator requests one. Cartesian servos move four solid contact pads. Translucent brackets only mark the two grippers.',
      'P 是策略语句，S 是评分环境。只有生成器申请图像时才会拍照。直角坐标伺服机构驱动四片实体指垫，半透明支架只标识夹爪。'),notes:rows.map(x=>x[1])}};
}
