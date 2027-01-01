// A source span is supplied only for statements that actually ran. The
// evaluator and inspection helpers have their own unnumbered trace rows.
export function describe(cfg,program,t){
  const {originals}=program,lines=[],keys={},spans=[],notes=[];
  const edit=cfg.hour?'hour_compare.py':cfg.base?'dynamics.py':'seven.py';
  const primary=cfg.seven?edit:cfg.base?cfg.file:cfg.noe;
  function add(key,code,en,zh,file=null,start=0,end=start){
    keys[key]=lines.length;
    const text=code||originals[file].split('\n').slice(start-1,end).join('\n').trim();
    lines.push(text);
    spans.push(file?[file,start,end]:null);
    notes.push(t(en,zh));
  }
  const at=(n,en,zh)=>add(n,'',en,zh,edit,n);
  add('eye','eye = observe(data, noise)',
    'The evaluator measures the center and axis once in palm coordinates. The programs get the noisy reading. The seed, true drop pose and all later contacts stay with the evaluator.',
    '评测器只在释放时测量一次笔心和笔轴，得到手掌坐标系下的带噪读数。种子、真实位姿和之后的接触都不会传给程序。');
  if(cfg.seven)add('library','play, loops, keys = library(ROOT)',
    'The author calls play on a constant test vector once to build 48 rotations of the same table. This calibration reads nothing from the live pen.',
    '作者先用常量测试向量调用一次 play，将同一张表滚动成 48 个起点。校准不读取本局的笔。',
    'phase48.py',24,34);
  add('play','intro, orig = play(eye)',
    'The original 365-byte Python expression decodes 176 characters into eight 22-joint poses. It returns 48 successive targets. The trace includes all ord and int calls.',
    '365 字节的 Python 原表达式把 176 个字符解成八组 22 关节目标，返回连续 48 拍。调用记录包括实际执行的 ord 和 int。',
    cfg.file,1);
  add('offset','phase_value = read_offset(eye)',
    'For inspection only, Python re-evaluates the exact expression inside play just before adding the tick. Wrapped into [0,48), its integer part chooses the first tick. The returned targets are unchanged.',
    '为展示取整边界，Python 从原作语法树中取出加拍数前的子表达式再次求值。结果折入 [0,48) 后取整得到首拍，已返回的动作保持原样。');
  if(cfg.seven){
    add('key','k = keys[digest(orig)]',
      'The published SHA-256 lookup identifies the same start from the 48 × 22 returned angles. The comparison uses one release and preserves its start.',
      '按原作对 48 × 22 个角度求 SHA-256，查到相同起拍。所有改动沿用同一开局与起拍。',
      'phase48.py',21,22);
    if(cfg.hour){
      at(37,'Take the original 48-tick sequence.','取出原始 48 拍序列。');
      at(38,'Find the first complete start of P8 at or after ten seconds. The source numbers poses 0–7. Here P8 means index 7.',
        '找到第十秒或之后首次完整进入 P8 的时刻。原作从 0 编号，P8 对应下标 7。');
      at(39,'Both schedules now start their second segment on P8.','两种方案的后段都对准 P8 开始。');
      if(!cfg.base)at(42,'Copy P7 into all six P8 ticks. Keep the 0.96 s period.','用 P7 覆盖 P8 的六拍，保留 0.96 秒周期。');
      at(45,'Keep every command before the common cut.','保留公共切换点之前的每一条命令。');
    }else if(cfg.base){
      at(29,'The unedited one-minute planner splits at the first complete pose at or after 10 s. We compare both hands at the subsequent P8 boundary.',
        '原作一分钟基准在第十秒或之后的第一个完整手势处分段。界面对照时两边都停在不早于第十秒的 P8 起点。');
      at(30,'Select the eight original poses in their actual order.','按实际顺序选出原来的八个手势。');
      at(32,'The planner also reads the preceding angle row for its other modes.','规划器也会读取上一拍的角度，供其他分支使用。');
      at(43,'The normal branch holds each pose for six ticks.','基准分支每个手势持续六拍。');
      at(44,'Repeat the rows. The resulting commands are identical to uninterrupted playback of play’s output.',
        '重复这八行，得到的命令与连续循环 play 的输出完全相同。');
    }else{
      at(18,'Index 7 is P8. The negative control targets index 2, P3.','下标 7 是 P8。负对照选择下标 2，即 P3。');
      at(19,'The early variant edits from release. The other variants wait for the next full target pose at or after 500 ticks.',
        '早换版从释放即启用改动。另两版等到第 500 拍或之后目标手势完整出现时再改。');
      at(20,'Roll the sequence so the next loop starts where the first segment ends.',
        '滚动序列，让后段循环从前段结束处衔接。');
      at(21,'Select six rows at the chosen pose. The white marker below tracks the row currently applied.',
        '找出目标手势所占的六行。下方的白色标记跟随正在施加的目标。');
      at(22,'Replace those six commands with the preceding pose. Seven distinct poses fill the same 48 ticks.',
        '把这六拍全部替换为前一个手势。七种不同手势仍占满原来 48 拍。');
    }
    add('join','targets = np.concatenate((left, right))',
      'This joins a finite prefix to one loop. The evaluator repeats just the latter from here on. There are no new sensor readings.',
      '把有限的前段和一轮循环拼接起来。之后评测器只重复后段，控制程序不会获得新读数。');
  }else{
    add('parse','module = parse_noe(source)',
      'The original Rust parser reads six inputs and decodes the Base85 payload into 176 unsigned bytes. The same eight poses are stored by row here and by joint in Python.',
      'Rust 原解析器读取六维输入声明，将 Base85 内容解成 176 个无符号字节。同一组手势在这里按行存储，在 Python 里按关节交织。',
      cfg.noe,1,2);
    add('pack','decode_binary(encode_binary(module)) == module',
      'The VM encodes the module and decodes it back. The .noe file occupies 324 bytes with its newline. The serialized bytes do not include the interpreter.',
      '对模块做一次二进制编码再解码核对。.noe 连同末尾换行占 324 字节。序列化大小不含解释器。');
    add('patch','copy.patch_cell(0, thick_weights, None, None)',
      'The upstream test changes only the 176 weights on a copy of the 16 mm module. The copy must now equal the 17.6 mm program exactly. Your selected module stays untouched.',
      '按上游测试，只在 16 毫米模块的副本上换入 176 个参数。副本须和 17.6 毫米版完全相同。当前选中的模块保持不变。');
    add('bind','r6 = −15.278875·atan2(r4,r3) + (−139.94·r2 + 18.299)',
      'This is the actual Rust register at the end of the binding. A few millionths can matter near an integer. Compare with the complex power result on the same eye.',
      '这里读取 Rust 绑定结束时的实际寄存器。贴近整数时，微小差别就可能改变起拍。可与同一眼观测下 Python 的复幂结果比较。',
      cfg.noe,3);
    add('emit','@ G 48 L ~0 F / M + r6 i0 48 6',
      'Generate 48 commands. Each lookup chooses the row floor(((r6 + i) mod 48)/6). The row trace and the generated angles are checked independently. The selected program alone supplies the actual controls.',
      '生成 48 拍。每拍查询 floor(((r6 + i) mod 48)/6) 对应行，逐一核对真实查表记录和输出角度。只有选中程序的角度会写入手。',
      cfg.noe,4);
  }
  add('index','i = tick if tick < cut else cut + (tick-cut)%48',
    'Select one of the returned 22-angle rows every 20 ms. This operation belongs to the evaluator.',
    '评测器每 20 毫秒从已经返回的角度中选一行，每行 22 个目标。');
  add('write','d.ctrl[::2] = targets[i]',
    'Send all angles together. The colored source marker points to the data behind the active command. The current joint positions can lag behind their targets.',
    '同时写入所有角度。彩色标记追溯当前命令的数据来源，关节实际角度可能落后于目标。');
  add('advance','update_friction_and_step()',
    'Use each joint velocity to refresh the original friction loss. MuJoCo then advances the actual hand and pen by 5 ms. Four physics steps make one command.',
    '按关节速度更新原摩擦损失。MuJoCo 随即将手和笔推进 5 毫秒。四个物理步对应一拍。');
  add('measure','measure_contact_floor_and_turns()',
    'Check contact and the lowest point. Sum the signed z component of the cross product of consecutive shaft directions. A floor hit stops credit. Reverse motion cancels forward motion.',
    '检测接触与笔的最低点。累加相邻笔轴向量叉积的竖直分量。首次触地停止计分，逆转会抵消正转。');
  if(cfg.seven){
    if(cfg.mode==='normal'||cfg.mode==='replace7_late')add('check','a, b = windows(prefix_axes)',
      'The separate catch check uses the first and last 5 s of the common prefix. Each must score at least two net turns with no floor contact. It never changes the next command.',
      '独立接笔检查取公共前段最早和最后各五秒，要求不触地且两段各至少两圈净转量。这个检查不会改变下一条命令。',
      'catch_check.py',14,15);
    add('last','last10 = net(axes[-2001:])',
      'If the pen survives to 60 s, the separate maintenance test asks for at least one absolute net turn over the last ten seconds.',
      '若笔到 60 秒仍未触地，再独立检查末十秒的净转量绝对值是否达到一圈。',
      'phase48.py',49,51);
    if(cfg.hour){
      add('extend','limit = minute if floor else cut + one_hour',
        'Stop at 60 s for an early floor hit. Otherwise simulate the entire hour after the common switch, even if the pen falls later. This decision uses the live run.',
        '若到第 60 秒已触地则停止。否则完整模拟切换后的一小时，即使中途掉笔也继续。这里依据本次实跑决定。');
      add('block','z = net(block[0:2001])',
        'Measure another nonoverlapping ten-second interval after the cut. The adjoining intervals share only their endpoint.',
        '切换后每十秒量一次相互独立的区间。相邻区间仅共享一个端点。','phase48.py',49,51);
      add('clock','last10 = net(axes[718000:720001])',
        'Also measure the last ten seconds at 3,600 s from release. The main hour check counts from the later cut.',
        '另在从释放计时的 3,600 秒处测末十秒。主检查从较晚的切换点开始计时。','phase48.py',49,51);
    }
  }
  add('judge','passed = touched and not floor and turns >= 10',
    'The original score requires hand contact, no floor hit, at least ten effective net turns and no solver warning.',
    '原判要求手接触、没有触地、至少十个有效净圈且无求解器警告。');
  if(cfg.hour)add('hour','active = not floor and min(abs(net10)) >= 1',
    'The additional result requires all 360 post-switch blocks to reach one net turn each. A slow interval can fail this test even when the total passes.',
    '追加判定要求切换后的 360 段各至少一圈净转量。即便总分通过，任一段过慢也会失败。');
  const title=cfg.seven?t('Can one pose be held twice as long?','一个手势多停六拍，笔还会转吗？'):
    t('Which row does each program choose?','两个程序各会选哪一行？');
  const summary=cfg.seven?t('Eight sets of angles, six ticks each. Compare the catch, the replacement and the last ten seconds on one release.',
    '八组手势，每组六拍。用同一开局观察接笔、换手势和末十秒。'):
    t('Both programs run on one reading. Compare the starting values, 48 lookups and physical result from the selected program.',
    '两套程序读取同一眼数据。对照起始数值、48 次查表和所选程序的物理结果。');
  return {lines,keys,spans,primary,guide:{title,summary,notes,originals,primary,version:program.version,
    pyodide:program.pyodide,numpy:program.numpy}};
}
