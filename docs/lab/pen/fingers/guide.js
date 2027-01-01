// Keep the original Python separate from the JS evaluator. Only instructions
// visited by the current call will light up in the live view.
export function describe(raw,cfg,lengths,t){
  const src=raw.trimEnd().split('\n'),stock=cfg.mode==='s';
  const lines=[],notes=[],at=[],keys={},locations={};
  function add(key,n,code,en,cn){
    keys[key]=lines.length;
    if(n)locations[n]=key;
    at.push(n);lines.push(code);notes.push(t(en,cn));
  }
  const packed=stock?raw.split("for c in'")[1].split("'[int")[0]:
    src.find(s=>s.startsWith('_SRC = ')).split("'")[1];
  if([...packed].length!==176)throw Error('Wrong finger table length');
  if(!stock){
    const pos=src.findIndex(s=>s==='_POSES = _build()');
    if(pos<0)throw Error('Missing hand table setup');
    add('init',pos+1,src[pos],
      'At program load, _build decodes 176 characters and applies joint, finger and pose gains. The result holds 64 sets of eight 22-joint poses. Inspect the selected values in Explain.',
      '程序载入时，_build 解出 176 个字符，乘上关节、手指和姿势的增益，生成 64 组数据。每组有 8 个姿势，每个姿势含 22 个关节角。「讲解」里可查看当前组。');
  }
  if(cfg.mode==='a'){
    add('remove',0,"_FINE_PHASE.clear()",
      'Comparison only. Clear the fine offsets in a fresh copy of the tuned program. Every other parameter and the time per pose stay the same. Original shows the unchanged file.',
      '对照实验。在适配程序的新副本中清空细分偏移，其余参数和手势保持时间不变。原始代码页仍展示未改的上游文件。');
  }
  add('release',0,'e = drop(model, data, seed)',
    'One noisy sample at release gives three encoded coordinates of the pen center and three components of its axis in the palm frame. Only height and two direction components affect the chosen motion.',
    '松笔时只观测一次。前三个数编码笔心在手掌坐标系中的位置，后三个数是笔轴方向。控制器只用其中的高度和两个方向分量。');
  if(stock){
    add('lambda',1,'intro, loop = play(e)',
      'The compact lambda selects the first pose from height and heading, then reads a 22-angle column every six ticks. The 48 rows here come from the actual Python return value.',
      '原版根据高度和方位选起点，每六拍换一列，每列 22 个目标角。这里直接读取原始 Python 返回的 48 行动作。');
  }else{
    const why={
      base:['The tiny complex power encodes the pen heading in its imaginary part. Height shifts the start to account for the fall time.',
        '复数的极小次幂把方位压进虚部。再用高度修正起始拍，补偿笔落到手里的时间。'],
      q:['Wrap the result into the 48 ticks of the original motion.','将结果绕回原来 48 拍的周期。'],
      b:['The integer part chooses one of the eight original starting poses.','每六拍为一组，整数部分选出八个起姿之一。'],
      r:['Keep the time already spent within the first six-tick pose.','保留在当前六拍手势中已经走过的拍数。'],
      e2:['Read the height after the simulator’s bounded transform. This number is not the physical height in meters.',
        '取出相机经过有界变换后的高度读数，它与实际米数有区别。'],
      hb:['Three thresholds place the height in one of four bands.','按三个阈值把高度分到四档。'],
      sub:['Eight starting poses, two directions and four height bands give 64 indices.','八个起姿、两个方向、四档高度，对应 64 组动作。'],
      coarse:['Try the offset assigned to this group. Groups with no entry start at zero extra ticks.','查这组的相位偏移。字典中没有记录时，额外偏移为零。'],
      poses:['The selected table has eight poses in cyclic order, already scaled for this hand and release.','取出适配这只手和这组开局的八个姿势，已按起始姿势调整顺序。'],
      fine:['An empty correction table skips the next three lines. A nonempty one allows a more specific phase offset.',
        '修正表为空时直接跳过下面三行，表中有数据时才细查起拍偏移。'],
      _hb:['Quantize the height to 128 bins. Values outside the interval use the nearest end bin.','把高度细分为 128 格，超出区间时取最近的端点。'],
      _fi:['Combine the starting pose, the signs of the two axis components and the finer height. This is a key into the offset table.',
        '把起姿、笔轴两个分量的符号和细分高度拼成偏移表的索引。'],
      offset:['Use the fine offset if present. Otherwise keep the coarse offset. A rare bin can match a familiar release very closely.',
        '细分表命中时覆盖粗偏移，否则沿用。分得很细时，一格可能只对应某个熟悉的开局。'],
      _bh:['This version sets a different hold time for each of the eight starting poses. One tick lasts 20 ms.',
        '这版给八个起姿分别设置保持时间，每拍 20 毫秒。'],
      loop:['Return the whole loop once. The hand repeats it at 50 Hz. A change of pose every seven ticks, for example, means 140 ms per pose.',
        '一次生成整段循环，机械手按 50 Hz 反复执行。比如每七拍换一次手势，就会保持 140 毫秒。']
    };
    let inside=false;
    src.forEach((s,i)=>{
      const row=s.trim();
      if(row==='def play(e):'){inside=true;return}
      if(!inside||!row||row.startsWith('#'))return;
      let field=row.startsWith('if _FINE_PHASE')?'fine':row.startsWith('return [],')?'loop':row.split(' = ')[0];
      if(field==='off')field=row.includes('_FINE_PHASE')?'offset':'coarse';
      if(!Object.hasOwn(why,field))return;
      add(field,i+1,s.slice(4),...why[field]);
    });
    if(keys.base==null||keys.loop==null)throw Error('Unexpected play structure');
  }
  add('slot',0,'i = tick % len(loop)',
    'Read the next command from the loop. No new camera sample is taken.','循环读取动作序列。松笔后不再读取相机。');
  add('write',0,'data.ctrl[::2] = loop[i]',
    'Write 22 joint targets to the even actuator indices. Local actuator dynamics determine the measured angles.',
    '向偶数编号的执行器写入 22 个关节目标角，实际角度由仿真中的执行器动力学决定。');
  add('loss',0,'update_friction(model, data.qvel)',
    'Before each 5 ms physics step the simulator updates joint friction from joint speed. This velocity stays in the simulator.',
    '每个 5 毫秒物理步前，仿真器根据关节速度更新摩擦。这个速度只供仿真器使用。');
  add('step',0,'mj_step(model, data)',
    'One 20 ms target spans four physics steps. Single-step inspects each one.','一拍保持 20 毫秒，分成四个物理步。逐行执行可查看每一步。');
  add('measure',0,'record_contact_and_turns(data)',
    'A pen and hand contact counts at nonpositive separation. The turn sum stops at the first floor crossing. Reversing direction subtracts from the sum.',
    '笔和手指间距降至零时记为接触。笔首次碰地后停止计圈，反转会抵消之前的旋转。');
  add('judge',0,'passed = touched and clear and turns >= 10',
    'To pass, touch the pen, keep it off the floor for 60 seconds and accumulate ten net turns. A floor crossing ends this trial early.',
    '通过条件是手碰到笔、60 秒不落地且净转至少十圈。触地后立即结束该局。');
  const title=t('Can the same hand motion survive a change in finger length?','手指长短变了，同一套动作还能转笔吗？');
  const summary=t('H0 is the original hand. H1–H5 change only the offsets between joints. The + grip adjusts the eight poses for the thicker pen. The meshes, masses, joint axes and limits stay fixed. L numbers point to the selected Python file. Other lines describe the simulator.',
    'H0 是原手型，H1–H5 只改变关节间距。+ 表示按粗笔调整过抓握角度。网格、质量、关节轴及限位保持原样。L 后的数字是当前 Python 文件的行号，其他步骤来自仿真器。');
  return {lines,keys,at,locations,guide:{title,summary,notes,packed,lengths,
    factors:cfg.factors,names:cfg.names,bytes:cfg.bytes,file:cfg.file,at}};
}
