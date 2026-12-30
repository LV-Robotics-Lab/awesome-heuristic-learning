export function describe(raw,{candidate,full},t){
  const rows=[];
  const add=(n,line,en,zh)=>rows.push([n,line,t(en,zh)]);
  add(-31,'for i, p in enumerate(points):',
    'Read this frame’s wrist and four landmarks per finger in millimetres. At 30 Hz a gesture takes three seconds. Every clip starts with 22 zero angles.',
    '读取腕点和每指 4 个标记点，单位毫米。每段动作 30 赫兹、共 3 秒。开始时上帧角度初始化为 22 个零。');
  const src=raw.trimEnd().split('\n');
  const policy=(n,en,zh)=>add(n,src[n-1].slice(1),en,zh);
  if(candidate==='static'){
    add(1,src[0],'Always return the neutral pose. It does not depend on this frame’s keypoints.',
      '始终返回零位，输出不随关键点变化。');
  }else{
    policy(3,'Discard the wrist and subtract adjacent landmarks. The live values show the first bone of the index finger.',
      '去掉腕点，计算相邻点之差。实时读数是食指第一段指骨的三维向量。');
    policy(4,'Measure the direction of each bone in the YZ plane. Unwrap along the three bones of one digit, within this frame.',
      '计算每段指骨在 YZ 平面内的方向角。仅沿本帧每指的三段指骨展开角度。');
    const fullModel=candidate==='solution',j=fullModel?7:5;
    if(fullModel){
      policy(5,'Thumb-tip X estimates how far the thumb has crossed the palm.','用拇指尖的 X 坐标估算对掌程度。');
      policy(6,'Square that estimate to curve the thumb correction.','计算平方项，弯曲较大时修正拇指角度。');
    }
    policy(j,fullModel?'Map the linear and quadratic terms to the five thumb angles.':'Use the same five thumb angles on every frame.',
      fullModel?'用一次项和二次项求拇指的五个角度。':'每一帧都给拇指同一组角度。');
    policy(j+1,'Visit index, middle, ring and little fingers in order.','依次处理食指、中指、无名指和小指。');
    policy(j+2,'Only the little finger gets an additional base joint set to zero.','只有小指多出一个基部关节，设为零。');
    if(fullModel)policy(10,'Use lateral displacement and a per-finger offset to estimate spread.','用横向位移和每指偏置估算侧摆角。');
    policy(src.length-1,'Append flexion, spread and two bend angles. The first little-finger hinge turns in the opposite direction.',
      '追加屈伸、侧摆和两个弯曲角。小指的第一个屈伸关节方向相反。');
    policy(src.length,'Return all 22 angles. These published predictors ignore the previous angle vector.',
      '返回全部 22 个角度。这些公开程序都没有使用上帧角度。');
  }
  add(-35,'prev = np.clip(q, lo, hi)','Clamp predictions to the XML joint limits. Select a joint under the hand to follow its applied angle.',
    '按 XML 中的关节范围限幅。可在手掌下方切换关节查看实际应用的角度。');
  add(-37,'mj.mj_forward(model, sim)','Assign every angle, then evaluate MuJoCo forward kinematics in palm coordinates. No motor dynamics or contact trial.',
    '写入全部角度后，调用 MuJoCo 正向运动学，求掌坐标系中的姿态。这里不模拟电机动态或接触。');
  add(-38,'robot[i] = sim.site_xpos[sites] * 1000',
    'Read 20 sites, omitting the second site on each digit. The live fingertip error is the mean distance for this frame’s five tips.',
    '每指略过第二个参考点，共读取 20 个点。实时指尖误差为本帧五个指尖与目标的平均距离。');
  add(-42,'np.linalg.norm(x, axis=-1).mean()',
    'The evaluator applies this expression to four arrays at the end of each clip. It measures five tips (T), 15 other joints (J), four vectors relative to the thumb (O) and tip displacement errors between adjacent frames (M).',
    '每段结束时计算指尖 T、其余 15 个关节点 J、四指相对拇指的向量 O，以及帧间指尖位移 M 的误差。');
  add(-45,'metrics = np.mean(list(means.values()), axis=0)',
    'Average subjects within each gesture, then give each gesture equal weight. No motion term crosses a clip boundary.',
    '每个动作先对手型取平均，再让不同动作等权平均。帧间误差不跨片段。');
  add(-47,'reward = 100 / (1 + metrics @ weights / 20)',
    'Combine the four errors with weights 0.5, 0.2, 0.3 and 1. The displayed score covers only the selected clips.',
    '四个误差的权重依次为 0.5、0.2、0.3 和 1。得分仅覆盖所选片段。');
  const title=t('21 synthetic points → 22 joints','21 个合成关键点 → 22 个关节');
  const summary=t('The generator varies hand shape, movement and measurement noise. Teal shows the current target. Orange segments connect the five robot fingertips to their targets.',
    '生成器改变手型、动作和测量噪声。青绿色为当前目标，橙线连接五个机器指尖与目标。')+' '+
    (full?t('All subjects and gestures in this split contribute to the final reward.',
      '最终得分覆盖所选数据集的全部手型和动作。'):t('This selection gives a subset score. Choose all hands and moves for the full split.',
      '当前为子集得分。选择全部手型和动作即可运行完整数据集。'));
  return {lines:rows.map(r=>r[1]),guide:{title,summary,notes:rows.map(r=>r[2])},
    index:Object.fromEntries(rows.map((r,i)=>[r[0],i]))};
}
