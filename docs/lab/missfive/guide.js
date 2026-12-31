// Explain the exact source spans reported by the running Python interpreter.
// These descriptions never select a branch or supply a controller value.
function explain(s,t){
  if(s==='H=n.pi/2')return t('H is a quarter turn in radians.','H 表示四分之一圈的弧度。');
  if(s.startsWith('R='))return t('R(a) rotates an XY offset by a radians in the complex plane.','R(a) 在复平面中将 XY 偏移旋转 a 弧度。');
  if(s.startsWith('move('))return t('Go converts millimetres to metres. Arm 0 comes from above and arm 1 from behind. The four displayed distances are X, Y, Z and the full jaw opening.','go 把毫米换成米。0 号夹爪从上方接近，1 号从后方接近。显示的四个距离依次为 X、Y、Z 和夹爪开度。');
  if(s.includes('see()'))return t('Request a fresh 1040 × 768 RGB image from the overhead camera. Click the inset to see the pixels Python received. There is no task label, depth channel or pose input.',
    '重新拍摄一张 1040 × 768 的俯视 RGB 图。点击小窗查看 Python 收到的像素。程序没有任务标签、深度或位姿输入。');
  if(s.startsWith('if m['))return t('Saturated pixels in the upper right can signal an obstruction. Only then does the wrist park before another photograph.','检查右上方是否有高饱和度像素。如果有，先把手腕移开，再拍一张。');
  if(s==='park()'||s.startsWith('go(-230')||s.startsWith('go(-245'))return t('Move the upper gripper clear of the parts for the next photograph.','将上夹爪移出物体所在区域，准备拍下一张图。');
  if(s.startsWith('m='))return t('Threshold the HSV image to isolate saturated strokes and surfaces. The paint order changes with the scene.','在 HSV 空间筛选高饱和度笔画和表面。物体颜色会随场景打乱。');
  if(s.startsWith('F='))return t('Find outer contours above the area cutoff. The release first closes small gaps with a 7 × 7 kernel.','提取超过面积阈值的外轮廓。发布版首次检测前用 7 × 7 核做闭运算，填上小缝隙。');
  if(s==='if not F:')return t('Without a large saturated region the program checks for pale earbuds and dark wells.','没有大块高饱和度区域时，程序查找浅色耳机和深色插槽。');
  if(s.startsWith('dark,white')||s.includes('wells'))return t('Use image brightness and contour area to find the two wells. Their centres define the case axis.','利用图像亮度和轮廓面积寻找两个插槽，槽心连线确定盒子的方向。');
  if(s.startsWith('loose=')||s.includes('not loose'))return t('Look for a bright earbud outside the case. Seated buds are excluded by distance.','寻找盒外的浅色耳机，按距离排除已入盒的耳机。');
  if(s.includes('fillPoly'))return t('Fill the selected silhouette. A light or dark disk inside the outline now contributes the same pixels.',
    '填满选中的外轮廓。声孔在轮廓内部，无论是白是黑，都会被同样填满。');
  if(s==='d=(xy(X,Y)-p)/R(a)')return t('Put each filled pixel in a frame centered on the earbud and aligned with its long axis.',
    '把填充区域中的每个像素移到以耳机为中心、沿长轴对齐的坐标系。');
  if(s==='if d.imag.mean()<0:'||s==='d=-d')return t('More pixels sit at the wide end. Orient that end toward positive Y.',
    '较宽的一端像素更多。把这一端转向局部坐标的正 Y 方向。');
  if(s.startsWith('s=n.sign(d['))return t('Find which side the stem leans toward, using pixels more than 4 mm below the center. Its sign picks the left or right well.',
    '取中心下方超过 4 毫米的像素，判断耳柄偏向哪一侧。符号决定放进左槽还是右槽。');
  if(s.startsWith('b=min('))return t('V2 takes the nearest dark contour as the speaker port. With a white disk this can select a distant charging well.',
    '第二版把离耳机最近的深色轮廓当成声孔。若声孔是白色，可能选中远处的充电槽。');
  if(s.startsWith('d=d['))return t('Select a narrow strip along the estimated stem. A wrong center can leave the strip empty, so its mean is undefined.',
    '沿估计的耳柄取一条狭窄的像素带。中心找错时，像素带可能为空，均值无定义。');
  if(s.startsWith('L=im')||s.includes('L.mean'))return t('Read the dark alignment line below the letters before they cover it.',
    '在字母挡住基准线前，取下方的暗色线段。');
  if(s.startsWith('o,t=')||s.startsWith('if len(x)>200'))return t('Start with nominal camera alignment. The image must contain over 200 line pixels spanning more than 540 columns to refine it.',
    '从标称相机位置开始。线段像素超过 200 个且横跨超过 540 列时才校准。');
  if(s.startsWith('t=.5*n.angle'))return t('Squaring the offsets makes the two ends of the line agree. Halve the resulting angle to recover the camera tilt.',
    '偏移量平方后，直线两端指向一致。把所得角度减半就能恢复相机倾角。');
  if(s==='p=pose(p)'||s.startsWith('a=(a-t'))return t('Remove the offset and yaw measured from the visible line.',
    '扣除根据基准线测到的偏移和旋转。');
  if(s.startsWith('choices')||s.startsWith('near=')||s.includes('min(choices'))return t('Rank unoccupied destinations first. Among equal cases, take the shorter transfer and look again after placing the piece.',
    '优先选目标附近没有其他字母的动作，再比较移动距离。放好一块后重新观察。');
  if(s.startsWith('peak=')||s.startsWith('band=')||s==='F+=parts(v*band,2400)'||s==='v[band]=0')return t('Touching letters can merge into one contour. Separate the most common hue, keep its large parts and remove that hue before the next pass.',
    '相邻字母可能粘成一个轮廓。分离当前占比最高的色相，保留大块区域，再删去这个色段并继续。');
  if(s.startsWith('Y,X=')||s.includes('b-p')||s.startsWith('s=n.sign'))return t('Locate the acoustic port relative to the bright stem to distinguish left from right.','根据深色出音孔与浅色耳柄的相对位置区分左右耳。');
  if(s.startsWith('d=')||s.includes('arcsin'))return t('Project white pixels into the earbud frame. A narrow band along the stem refines the angle.','将白色像素转入耳机坐标系，用耳柄上的窄条像素修正角度。');
  if(s.startsWith('dock(')||s.startsWith('go((x+y)'))return t('Express the waypoint relative to the two wells. The last four moves sweep the hinged lid shut.','以两个插槽为基准计算目标点，最后四步让夹爪推合有铰链的盒盖。');
  if(s.includes('>190'))return t('An elongated contour longer than 190 pixels selects the marker routine.','轮廓长边超过 190 像素时，进入笔入杯分支。');
  if(s.includes('cup')||s.includes('pens')||s.includes('dx'))return t('The largest colored part is the cup. Use the two lateral offsets to leave space for the next marker.','最大彩色区域是笔杯，两个横向偏移为另一支笔留出空间。');
  if(s.startsWith('if len(F)'))return t('Select the cube turn using the number of colored components. The historical programs group colors differently.','根据彩色区域数量进入方块分支。历史版的颜色分组合并方式不同。');
  if(s.startsWith('base(')||s.startsWith('go(p,19'))return t('Arm 1 braces the lower cube while the upper fingers turn the cap, then releases it.','后夹爪固定方块底座，上夹爪转动顶层，随后后夹爪松开。');
  if(s==='a0=a+H')return t('Add a quarter turn to the observed orientation. The judge checks how much rotation actually occurred in contact.','给观测到的角度加上四分之一圈。评分程序会检查真实接触时产生的转角。');
  if(s.includes('hit(')||s.startsWith('k='))return t('Probe strokes at offsets in the oriented bounding box. Index 0, 1, 2 or 3 corresponds to J, E, P or A. Only requested probes run.','在有向包围框内按偏移采样笔画，索引 0、1、2、3 依次对应 J、E、P、A。短路逻辑会跳过不需要的采样。');
  if(s.includes('abs(p-q)')||s==='continue')return t('Skip a letter within 3 mm and 0.06 rad of its target. The independent judge also requires a valid lift and release.','距目标小于 3 毫米且偏航小于 0.06 弧度时跳过。独立判定还要求有效夹起并松开。');
  if(s.startsWith('q=k'))return t('Map the glyph index to one of four centres 74 mm apart, 70 mm below the camera centre.','将字母索引映射到四个目标中心，相邻间距 74 毫米，位于相机中心下方 70 毫米。');
  if(s.includes('box('))return t('Fit a minimum-area rectangle to the chosen contour. Each millimetre covers two pixels. The real and imaginary components encode X and Y.','对轮廓拟合最小面积矩形。每毫米对应两个像素，复数的实部和虚部表示 X 和 Y。');
  if(s.startsWith('u=H')||s.startsWith('x=0')||s.startsWith('q+='))return t('Offset the pinch point from the centre of the glyph. Apply the corresponding offset when placing it.','夹取点可能偏离字母中心，放置时应用相应的偏移。');
  if(s.startsWith('grab('))return t('Pass the measured pose and selected heights to a four-move pickup. Contact and friction determine whether the part stays between the pads.','将图像测得的位姿和选定高度传给四步夹取程序。物体能否留在两指之间由接触和摩擦决定。');
  if(s.startsWith('go('))return t('Set X + iY, height, yaw, gap and duration. Optional roll and arm follow. The simulator checks contacts every 2 ms and the judge observes every 10 ms.',
    '依次给出 X + iY、高度、偏航、开度和时长，可附加滚转角及夹爪编号。每 2 毫秒检查接触，每 10 毫秒调用一次判定。');
  if(s.startsWith('for '))return t('Begin this iteration with the actual loop variable. Returning or breaking skips all later iterations.','用本次循环变量开始计算。返回或跳出会跳过余下迭代。');
  if(s==='return')return t('Finish the program. Both servos hold their last targets during the final settling interval.','程序返回，两个夹爪在最后的静置阶段保持末次目标。');
  if(s==='break')return t('Leave the inner loop now and continue at the statement after it.','现在退出内层循环，转到循环后的语句。');
  if(s.startsWith('fixed')||s.includes('not fixed'))return t('Count corrections in this image. No further correction means this version can stop.','统计这张图上的纠正次数。不再需要纠正时，该版本可以结束。');
  return t('Use the current geometry in the image plane. Distances are in millimetres and angles in radians.','在当前图像平面上计算几何量，距离用毫米，角度用弧度。');
}

export function listing({raw,rows,meta},t){
  const original=raw.split('\n'),lines=[],notes=[],ids={};
  for(const [n,[a,b]] of rows){
    const text=original[n-1].slice(a,b);
    lines.push(text);
    notes.push('L'+n+' · '+explain(text,t));
  }
  function append(key,text,en,cn){
    ids[key]=lines.length;
    lines.push(text);notes.push(t(en,cn));
  }
  append('error','except Exception as error:',
    'A failed command ends the program. The judge still observes the settling period.',
    '指令出错时程序结束。判定程序仍会观察静置阶段。');
  append('settle','sim.settle(0.6)',
    'After play returns, integrate another 0.6 s under the last servo targets. There are no more camera requests.',
    'play 返回后，保持末次伺服目标再模拟 0.6 秒，不再请求图像。');
  append('score','score = adapter.score()',
    'Combine the task judge with the global checks for contacts between arms or with the table, numerical warnings and maximum penetration of 2 mm.',
    '结合任务判据和全局约束，检查两臂互碰、机械臂碰桌、数值警告及不超过 2 毫米的穿透深度。');
  return {lines,ids,guide:{
    title:t('A camera and two grippers','一台相机，两个夹爪'),
    summary:t('The '+meta.size+'-byte program only receives RGB. Each highlighted call stays active while its gripper moves. The last three rows belong to the host. Open Original to follow the exact source.',
      meta.size+' 字节的程序只接收 RGB。夹爪运动时，正在执行的调用保持高亮。最后三行是环境操作，原始代码页会跟随实际源码。'),
    notes}};
}
