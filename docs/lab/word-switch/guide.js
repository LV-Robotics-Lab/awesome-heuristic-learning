export const base='https://github.com/Angrycain/heuristic-learning-jepa';
export const ref='756cfabe2702c6898076cedb0f3fb30c3a92b88d';
export const source=base+'/tree/'+ref;
export const programs=['first','refill','angles','policy'];
export function titles(t){
  return [t('Plan once','开局规划'),t('Fill gaps','只补空位'),t('9 angles','九角度'),t('Regrip','原位重夹')];
}
export function conditions(t){
  return {steady:t('Fixed word','固定词'),remove:t('Remove a tile','移走一块'),
    switch:t('New word','中途改词'),cycle:t('Cycle left','左移一格'),
    tilt:t('Tilted tiles','大角度摆牌'),combo:t('Combined','组合压力')};
}
export function phases(t){
  return [t('Approach','移至牌面'),t('Descend','下探'),t('Close','夹紧'),t('Hold','保持'),
    t('Lift','提起'),t('Transfer','搬运'),t('Lower','落下'),t('Hold','保持'),
    t('Release','松开'),t('Retreat','抬爪'),t('Rest','等待')];
}
export function program(t,c){
  const p=c.policy,late=p==='policy',first=p==='first',shared=p==='refill';
  const file=p+'.py',lines=[];
  const add=(path,n,en,zh,reason,explain)=>lines.push([n,t(en,zh),t(reason,explain),path+'.py']);
  const move=(n,en,zh,reason,explain)=>add('physics',n,en,zh,reason,explain);
  const label=titles(t)[programs.indexOf(p)];
  add('bench',23,'Prepare a trial','准备开局',
    'The seed fixes the deck, poses and disturbance. The gantry settles for 40 ticks. No tile has yet passed the lift test.',
    '种子确定字牌、姿态与干扰。夹爪和字牌先在物理引擎内稳定 40 拍。此时还没有牌通过抬升判据。');
  add('scene',75,'Observe RGB','取得 RGB',
    'The program receives a copy of this 520 × 400 synthetic image, at 1 pixel per mm. The goal and tiles share a typeface. The observer view and scoring data stay outside the policy.',
    '程序每次只收到 520 × 400 的合成图，1 像素对应 1 毫米。图卡和字牌共用字体。旁观图与评分真值不传给程序。');
  if(first||shared){
    add('first',17,'Locate bright regions','定位亮区',
      'Group red-channel values above 155. Regions at least 30 pixels across both ways yield 30 × 30 crops. Sort the top row left to right.',
      '将红通道大于 155 的像素按连通域分组。宽高都达到 30 像素的区域取中心 30 × 30 小图。顶部图卡按横坐标排序。');
    add('first',20,'Compare upright patches','正向比对',
      'Each row contains the mean squared error between one card patch and all detected blocks. Refill imports this exact function from first.py.',
      '矩阵每行是一张提示图与各块字牌的均方差。补空版直接调用 first.py 的该函数。');
    if(first){
      add(p,32,'Queue a transfer','加入计划',
        'Take the cheapest remaining tile for this position. Mark its column unavailable before choosing the next one.',
        '为当前位置取误差最小的可用牌，随后将对应列排除，再规划下一格。');
      add(p,34,'Use the queue','取队首动作',
        'Only the opening image is analysed. Later observations arrive but the policy uses the next queued move until none remain.',
        '仅首图参与分析。之后每次仍能收到新图，但程序只取原计划的下一步，队列为空时终止。');
    }else{
      add(p,9,'Keep occupied slots','跳过已有牌的格',
        'A block with both coordinate offsets below 25 mm keeps the slot occupied, even if its letter no longer fits.',
        '若两轴偏差都小于 25 毫米，程序就保留该格的牌，即使目标字母已经改变。');
      add(p,13,'Fill the first gap','填第一个空位',
        'Pick the best candidate with y above −46 mm in numeric coordinates. The search excludes letters already in the row.',
        '从 y 坐标大于 −46 毫米的桌面字牌中选出最相似者。已经放在答案行内的牌不在候选范围内。');
      add(p,14,'No gap left','没有可填空位',
        'The policy stops even when a filled slot holds the wrong letter.',
        '没有需要填的空位就会停止，即使已放好的字牌与新目标不符。');
    }
  }else{
    const n=late?1:0;
    add(p,19+n,'Measure card and tiles','定位图卡与牌',
      'Red-channel values above 155 form regions. Coordinates come from the centres of regions at least 30 pixels wide and tall. Subtract (260,190) for table coordinates.',
      '在红通道中按 155 阈值取连通域。取宽高都达到 30 像素的区域中心，再减 (260,190) 转为桌面坐标。');
    add(p,21+n,'Missing visual evidence','观测不足',
      'Four reference patches and at least four candidate blocks are required.',
      '需要四张参考图与至少四个候选块，观测不足时返回空集合。');
    add(p,26+n,'Rotate the references','旋转参考字形',
      'Use nine angles between −23° and +23°. Each rotated 30 × 30 patch becomes a vector of 900 intensities.',
      '将参考图在 −23° 至 +23° 的九个角度旋转，30 × 30 的小图展平为 900 个强度值。');
    add(p,30+n,'Keep the lowest error','保留最小误差',
      'For each card and candidate pair, keep the lowest mean squared error across rotations.',
      '逐一比对图卡与候选牌，在九个角度中取最小均方误差。');
    add(p,37+n,'Cannot proceed','无法继续',
      'Stop when the detector cannot supply a valid matching problem.',
      '无法形成有效的分配问题时，程序停止取放。');
    add(p,43+n,'Assign distinct tiles','一对一分配',
      'Reduce cost by 0.004 within 22 mm of a slot. Linear assignment chooses four distinct tiles with the lowest total cost.',
      '离槽中心小于 22 毫米时将代价减去 0.004，再做线性分配，选择总成本最低的四块不同字牌。');
    add(p,48+n,'Fill or transfer','补空或挪牌',
      'Prefer an assigned tile already in the answer row. Moving it to its newly assigned slot opens another space.',
      '优先用已放在答案行的匹配牌。把它挪到新格子时，也腾出了一个原有位置。');
    add(p,56+n,'Clear a wrong slot','清出错位字牌',
      'If all slots are full, find a temporary board position with more than 57 mm clearance from detected centres.',
      '四格都满且存在错位时，在桌面找一个离所有检测中心超过 57 毫米的中转位置。');
    if(late)add(p,61,'Square a tilted tile','重夹扶正',
      'A bounding box at least 40 pixels wide triggers another pinch at that slot. The fingers cannot turn their wrist. Repeated attempts share the 12-move budget.',
      '外接框宽度达到 40 像素就再夹一次该格的牌。平行夹爪不能转腕，靠接触扶正。重试也消耗 12 次取放的总预算。');
    add(p,late?62:57,'No further action','停止取放',
      'The policy returns no move. The independent grader can still reject the arrangement.',
      '程序返回空动作。独立评分器仍可能判定摆放不合格。');
  }
  const desc=[
    ['Slide above the selected centre with a 50 mm commanded opening.','以 50 毫米的目标开口移到选中位置上方。'],
    ['Lower the pads to a commanded height of 3 mm.','将指垫的目标高度降至 3 毫米。'],
    ['Command a 30 mm gap around the 36 mm block. Contact forces determine the actual gap.','给 36 毫米宽的牌下达 30 毫米的开口指令。实际开口由接触力决定。'],
    ['Continue contact for 15 physical ticks.','保持当前控制目标，继续积分 15 拍。'],
    ['Raise to a commanded 65 mm. The grader requires a block centre height of at least 49 mm during some move.','目标高度回到 65 毫米。牌心在取放中至少要升到 49 毫米才能通过抬升判据。'],
    ['Move the closed fingers toward the chosen destination. The tile is carried by friction and may slip.','夹紧后移向程序给出的目标坐标。摩擦力带动字牌，途中可能打滑。'],
    ['Lower the gripper to a 4 mm target.','夹爪的目标高度降至 4 毫米。'],
    ['Wait 10 ticks before releasing the grip.','保持 10 拍后再松爪。'],
    ['Open the pads to let go of the block.','两指张开，释放字牌。'],
    ['Withdraw the open gripper to 65 mm above the board.','保持张开，退回桌上方 65 毫米处。'],
    ['Integrate 10 more ticks before the scorer reads actual poses.','继续积分 10 拍，随后评分器读取真实姿态。']
  ];
  const labels=phases(t);
  desc.forEach(([a,b],i)=>move(98+i,labels[i],labels[i],a,b));
  add('scene',88,'Grade positions','按真值验收',
    'A slot needs a lifted tile within 5 mm of its centre, height 9 ± 1 mm and |yaw| ≤ 0.18 rad. An underscore can indicate a tile that is present but misplaced.',
    '牌必须曾被抬起，离槽中心不超过 5 毫米，高度为 9±1 毫米，偏航绝对值不超过 0.18 弧度。下划线也可能表示该格有牌但摆放不合格。');
  if(c.mode==='remove')add('bench',63,'External removal','外部移牌',
    'After move two the benchmark relocates a random occupied tile and clears its lift flag. This is an explicit pose reset.',
    '第 2 步后，评测程序从两块已放好的牌中随机取一块，直接重置其位姿，并清除抬升记录。');
  if(['switch','cycle','combo'].includes(c.mode))add('bench',67,'Update the card','更换图卡',
    'The benchmark changes the visual target after two moves, or cycles the word left after four. The new image reaches the policy at its next call.',
    '评测程序在第 2 步后换词，或在第 4 步后将字母循环左移。新图在下一次调用时才送入程序。');
  add('bench',72,'Let tiles settle','等待稳定',
    'Wait 100 physics steps (0.25 s). Occupied tiles must move by at most 1 mm and remain face up.',
    '静置 100 拍，即 0.25 秒。合格槽中的牌位移不能超过 1 毫米，牌面还要保持朝上。');
  add('bench',83,'Return the verdict','返回成绩',
    'Success requires the exact final word, stability and the requested intervention. Movements stop after 12 transfers or when the policy returns None.',
    '最终拼词、稳定性与要求触发的事件都必须通过。完成 12 次取放或程序返回空动作后停止。');
  const size=({first:'1,200 B',refill:'535 B + look',angles:'2,367 B',policy:'2,619 B'})[p];
  if(lines.length!==new Set(lines.map(a=>a[0])).size)throw Error('Ambiguous source location in '+label);
  return {file,lines,size};
}
