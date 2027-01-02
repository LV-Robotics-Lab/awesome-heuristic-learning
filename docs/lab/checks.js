// A check covers one explicitly named set of runs. Clicking a control in the
// demo never changes the evidence or implies that a custom input was tested.
const root='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/';
const proofs={
  '62-start':['120,951','131,814','131,719'],
  '62-selected':['106,219','95,537','102,448'],
  '63-start':['100,987','104,497','115,471'],
  '63-selected':['105,412','83,383','84,416']
};
function evidence({id,t,player,pool,grip,fluid,sensor,revision,traffic,force,task,layout,race}){
  // Each result names the quantity checked, its limit, and the underlying files.
  const row=(name,match,limit,method,data,label=t('Test results','逐项结果'))=>({name,match,limit,method,data,label});
  if(id==='star-ferry')return row(t('Star Ferry · 7 lanes','星际摆渡 · 7 条航道'),
    t('On 20,000 test routes the JavaScript policy in Node reproduced all 600,000 Rust proposals and final moves. The safety rule changed 77 proposals. The browser recomputes the decisions on eight selected routes.',
      '在 20,000 条测试路线上，Node 中的 JavaScript 程序与 Rust 的 600,000 次提议和最终决策全部一致。安全规则改了 77 次提议。浏览器实时计算其中八条路线的决策。'),
    t('The 8 bytes encode the search settings. Each observation and neural comparison comes from Rust. The eight examples include rare overrides and cannot estimate their frequency.',
      '8 字节编码搜索参数。每一步的观测和神经网络对照都来自 Rust。八条示例特意包含少见的干预，不能用来估算干预概率。'),
    'star-ferry/README.md','star-ferry/results.json');
  if(id==='drone-race-lab')return row(t('Drone Racing Lab · 190° fisheye','无人机竞速 · 190° 鱼眼'),
    t('At 10 m/s on Alpha the final crossing is at 7.602 s. Blank frames trigger braking at 0.90 s. With braking disabled the fourth rotor strikes gate 4 at 4.101 s. Chrome and Node agreed on all 56 outcomes and on which runs kept 3 cm clearance.',
      'Alpha 赛道设为 10 m/s，第八道门通过时间为 7.602 秒。黑屏时 0.90 秒开始制动，关掉制动则在 4.101 秒由第 4 个旋翼撞上第 4 道门。56 次测试中，浏览器与 Node 的结果和 3 厘米净距判定全部一致。'),
    t('The pilot gets exact motion state, synthetic pixels and noisy waypoints. Across those runs the largest differences were 6 ms in gate times and 1.03 cm in minimum clearance. Sprint and its speed control are two additional runs. The trace left every camera input and recorded pose unchanged across all 58 runs.',
      '飞行器使用精确运动状态、合成图像和带噪航点。过门时刻最多相差 6 毫秒，最小净距最多相差 1.03 厘米。另测了 Sprint 和同速对照。共 58 次运行，加入追踪前后的每帧相机输入和记录姿态均一致。'),
    'drone-race-lab/README.md','drone-race-lab/results.json');
  if(id==='omni')return row(t('Omniglot · One example per class','Omniglot · 每类一个样本'),
    t('The browser fits a classifier from 20 cached examples, each representing a different handwritten character. It computes features from the pixels of each new query. You can try all 20 queries from the first episode.',
      '浏览器使用 20 个已保存的样本特征拟合分类器，每个样本代表一种不同的手写字符。对新图片现场提取特征，可逐一测试第一组中的 20 张图。'),
    t('All 20 choices matched Weng’s weighted ridge classifier on run01. Both got 15/20 right. The largest difference in score was 4.60 × 10⁻⁶. Across all 20 episodes the author reported 256/400 for this version (whole_hard).',
      '第一组的 20 次选择与翁家翌的加权岭回归分类器全部一致，均答对 15/20，分数最大差异为 4.60 × 10⁻⁶。作者的同一版本（whole_hard）在全部 20 组上答对 256/400。'),
    'omni/README.md','omni/check.json');
  if(id==='pure-hl-mnist')return row(t('Pure HL · Noisy digits','Pure HL · 带噪数字'),
    t('Each Python program reads one grayscale image. Switch between the original pixels and four perturbations on the first 20 MNIST test images. The byte counts include all packed weights.',
      '每个 Python 程序读取一张灰度图，字节数包含全部打包权重。可在前 20 张 MNIST 测试图上切换原图与四种扰动。'),
    t('The expanded and compact programs agreed on all 150,000 decisions across three sizes, five conditions and 10,000 images. The 577 B program got 9,650 clean images right and 9,483 with combined noise. At 999 B the counts were 9,752 and 9,562.',
      '三个版本、五种条件、10,000 张图片，展开版与紧凑版共 150,000 次预测全部一致。577 字节版在原图和混合扰动下分别答对 9,650 和 9,483 张，999 字节版分别答对 9,752 和 9,562 张。'),
    'pure-hl-mnist/README.md','pure-hl-mnist/results.json');
  if(id==='strokesum')return row('StrokeSum · Scribble',
    t('Eight stroke IDs fit into 13 bytes. Two checksum constraints complete the ten prototypes. The byte count excludes the decoder and the Scribble interpreter that draws and compares the digits.',
      '13 个字节存下八个笔画编号，两条校验和约束补全十个原型。字节数不包含解码器和用来绘制、比较数字的 Scribble 解释器。'),
    t('The JavaScript port and the reference program made the same choices on all 10,000 MNIST test images, with 9,504 correct. The gallery includes the first 20 images in order.',
      '在 10,000 张 MNIST 测试图上，JavaScript 移植版与原程序选择一致，共答对 9,504 张。这里按原顺序提供前 20 张图片。'),
    'strokesum/README.md','strokesum/test.json');
  if(id==='four-cv')return row('Fashion-MNIST · Jiayi Weng',
    t('The published predictions contain 9,361 correct first choices on 10,000 images (93.61%). The WebAssembly implementation in Node matched the ordered top five on 12 images, including two mistakes.',
      '作者公布的 10,000 张图像有 9,361 张首选正确（93.61%）。在 Node 中复跑 WebAssembly，12 张图的前五名及顺序与原结果一致，含两个错例。'),
    t('The frozen dictionary and three-bit classifier are fitted parameters. The run covers the Fashion-MNIST experiment. The other three transfer tasks use different procedures.',
      '字典和三位分类器使用拟合好的参数。这里只复现 Fashion-MNIST，另外三项迁移任务使用了不同的计算流程。'),
    'four-cv/README.md','four-cv/check.json');
  if(id==='fmnist-hl-reg')return row(t('Fashion-MNIST · Batch dependence','Fashion-MNIST · 批次依赖'),
    t('Across 2,000 held-out images, the JavaScript and Python choices agreed in 8,000 tests. Running images together changed 191 predictions in round 4 and none in round 5. Round 5 returned invalid scores twice on image #1350.',
      '2,000 张锁定测试图一共做了 8,000 次判断，JavaScript 与 Python 一致。放入批次后，第 4 轮有 191 张图的预测改变，第 5 轮为 0。第 5 轮在图 #1350 的两种运行方式下均返回无效分数。'),
    t('This independent fit on 500 examples scored 80.15% and 83.85% in batches. The archive reports 79.30% and 85.70%. The cause of the discrepancy remains open.',
      '这次用 500 张图独立拟合，批量准确率为 80.15% 和 83.85%。原始记录为 79.30% 和 85.70%，尚未确定差异原因。'),
    'fmnist-hl-reg/README.md','fmnist-hl-reg/results.json');
  if(id==='morue')return row('Morue · E0, H1, E2a',
    t('Chrome and native Rust matched on 7,866 searches, including the legal moves, choice, score and nodes visited. At depth three, the king rule changed 59 of 113 endgame replies. The bishop rule changed 49 of 2,000 development openings.',
      '7,866 次搜索中，Chrome 与原生 Rust 的合法着法、选择、分数和节点数一致。三层搜索下，王表在残局的 113 个后续局面中改变了 59 手，双象规则在 2,000 个开发集开局中改变了 49 手。'),
    t('The three evaluators use the same search. The two studies highlight specific rules. Counting changed decisions cannot establish playing strength.',
      '三版评价函数共用同一套搜索。两个专题局面是特意挑来说明规则的。换招次数不能衡量棋力。'),
    'morue/README.md','morue/results.csv');
  if(id==='chess-sense')return row('ChessSense · Stockfish 12',
    t('On 2,000 development openings, Chrome with tracing on and off matched native UCI for all 10,000 searches. The comparisons cover the move, score, score type, depth and node count at depths one through four and a separate 20,000-node budget.',
      '在 2,000 个开发集开局上分别搜索一至四层，再用两万节点预算搜索。共 10,000 次，Chrome 开关追踪均与原生 UCI 的着法、分数、分数类型、深度和节点数一致。'),
    t('This tests the research engine with a fresh search at each turn. The 668,152-byte evaluation table was fitted offline. A search interrupted during a candidate can use the last completed result.',
      '每回合从当前局面重新搜索。研究版使用离线拟合的 668,152 字节表。搜索可能在一手候选尚未计算完时耗尽预算，此时需要区分中断的候选和最终落子。'),
    'morue/sense/README.md','morue/sense/dev/positions.csv');
  if(id==='patch-antenna')return row(t('5 GHz patch antenna · H9 and H10','5 GHz 贴片天线 · H9 与 H10'),
    t('Over 128 boards, mean power RMSE fell from 0.11592 to 0.02490. H9 was below 0.1 on 58/128 and H10 on 127/128. Browser and native Python agreed on all 256 threshold decisions.',
      '128 块板的平均功率 RMSE 从 0.11592 降到 0.02490。低于 0.1 的板数从 H9 的 58/128 增至 H10 的 127/128。浏览器与原生 Python 的 256 次判定全部一致。'),
    t('Original E patch 20 reached 0.11655 with H10. The reference uses one simulation cell through the substrate. Both sets cover the same 16 shape families.',
      '原测试第 20 号 E 形板的 H10 功率 RMSE 仍有 0.11655。参考仿真在基板厚度方向只有一层网格。两组测试采用相同的 16 类形状。'),
    'patch-antenna/README.md','patch-antenna/results.csv');
  if(id==='r1')return row('Heuristic Mimic v0.3 · C++ · MuJoCo 3.16.0',
    t('Chrome finished dances 48, 50, 54 and 81 in 30,504 physics steps. Their mean joint errors of 4.1°, 3.2°, 3.5° and 3.6° match the published precision. On dance 54 Chrome recorded one more 50 Hz sample than our native run.',
      'Chrome 共推进 30,504 个物理步，完成 48、50、54、81 号舞蹈。平均关节误差依次为 4.1°、3.2°、3.5°、3.6°，与作者公布的精度一致。第 54 号比本机原生程序多记了一个 50 Hz 样本。'),
    t('The C++ controller runs in WebAssembly. The browser port uses virtual planner delays. R1 completed 12 of 26 v0.3 hardware trials in the authors’ report, including zero of two for dance 81.',
      'C++ 控制器在 WebAssembly 中运行，浏览器仿真按原版数据设置规划延迟。作者报告 v0.3 真机完成 12/26 次，其中第 81 号两次都失败。'),
    'r1/README.md','r1/results.json');
  if(id==='tiny-return')return row('Tiny Return · 864 B · MuJoCo 3.3.7',
    t('On all 610 shots, Chrome matched the published verdict and the native C++ and Python result. The robot returned 143 of 217 Pro shots and 250 of 393 Elite shots. Both plans, impact times and collision times were checked.',
      '610 球逐一核对，Chrome 的判定与作者记录、原生 C++ 和 Python 结果全部相符。职业组成功回球 143/217，精英组 250/393。另核对了两次规划、击球和碰撞时刻。'),
    t('The browser runs a JavaScript port of the 864-byte variant with a separate MuJoCo contact model. Two real match observations drive each attempt. The intervening path is reconstructed. These are simulated returns.',
      '浏览器运行 864 字节版本的 JavaScript 移植及独立的 MuJoCo 接触模型。每球使用真实比赛中的两次观测，中间球路由物理模型补算。回球成绩来自仿真。'),
    'tt864/README.md','tt864/results.csv');
  if(id==='domino')return row('manifrold · MuJoCo 3.15',
    t('On 1,000 new 14-tile layouts, turning one tile saved 327 and spoiled 12. Completions went from 466 to 781. On 256 longer chains with changed friction they rose from 124 to 198.',
      '1,000 个新开局中每局 14 张牌，转一张救回 327 局，破坏 12 局，成功数从 466 到 781。另在 256 个改变摩擦的 20 张牌开局上从 124 到 198。'),
    t('On both sets and example 50006, Chrome and native agreed on the chosen tile, yaw within 10⁻¹² radians and all 2,514 outcomes. Three turned chains finished 99–198 ms apart. Each board has to tip every tile past 30° and the last past 60° at the final check.',
      '两批加示例 50006，Chrome 与原生的选牌、角度（误差小于 10⁻¹² 弧度）和 2,514 局成败一致。3 局转牌后的结束时间相差 99–198 毫秒。每张牌都要在判定时倒过 30°，结束时末张超过 60°。'),
    'domino/README.md','domino/trials.csv');
  if(id==='loopback')return row('Loopback HL 1.1.0 · Python',
    t('Across four simulators, Chrome and native Python agreed on all 16 audit decisions and 556 action repeats. Across 384 episodes and 13,248 control steps, the largest score difference was 3.06 × 10⁻¹² or less.',
      '在四个模拟器中，Chrome 和原生 Python 的 16 项扰动审核结果及 556 次动作沿用全部一致。共核验 384 局、13,248 个控制步，整局得分最大误差不超过 3.06 × 10⁻¹²。'),
    t('The programs use two rounds of built-in proposals. Separate diagnostics show the first lander update and three rejected proposals. These simulations test fixed controllers without model calls or hardware.',
      '控制器来自两轮内置候选。额外诊断展示着陆器的第一次更新，以及另三项被拒候选。仿真测试使用冻结程序，不调用语言模型，也不涉及实机。'),
    'loopback/README.md','loopback/results.csv');
  if(id==='flight-lab'&&new URLSearchParams(location.search).has('airTask'))return row('Xijie Huang · C++ · 50 Hz / 500 Hz',
    t('All 14 navigation programs ran in Chrome and native C++. Across 82 paired flights, every published simulator frame, scene and map update matched byte for byte after excluding execution time. That includes 276,814 ticks, collisions and timeouts.',
      '14 套导航程序在 Chrome 和原生 C++ 上完成 82 组对照，共 276,814 个周期。排除程序运行耗时后，两端输出的每帧仿真状态、场景和地图更新均逐字节一致，包括碰撞与超时。'),
    t('On the open map with 24 moving columns and seed 40, both LiDAR pilots finished. Both depth pilots collided at 7.570 s. In Rooms with depth, Compact mapped 15.52% before timeout. Perf mapped 95.01% in 156.6 s. These are public simulations and include custom conditions.',
      '空场放 24 根移动柱，种子 40。两套雷达策略都通过，两套深度策略都在 7.570 秒碰撞。用深度相机探索房间时，Compact 超时时覆盖 15.52%，Perf 在 156.6 秒达到 95.01%。这些公开仿真包含自设条件。'),
    'flight-nav/README.md','flight-nav/results.csv');
  if(id==='card-inhand')return row('CARD · InHand · MuJoCo 3.3.2',
    t('The 853-byte JavaScript policy receives the geometry, joint angles and spin at 1 kHz. Tap the hand for a 140 ms disturbance. The original display advances the simulation at 0.82×.',
      '853 字节的 JavaScript 策略每毫秒读取形状、关节角和物体自旋。轻触手部可施加 140 毫秒的扰动。作者展示页以 0.82 倍速推进仿真。'),
    t('Across twelve shapes and three conditions, all 112,176 physics steps matched the original in Chrome 159. The author supplies no pass threshold.',
      '在 Chrome 159 对十二种形状分别测试无扰动、推手腕与推手指。共 112,176 个物理步，数值均与原版一致。作者没有规定成功阈值。'),
    'card-inhand/README.md','card-inhand/verification.json');
  if(id==='card-rocket-chairs')return row('CARD · Rocket Chairs · MuJoCo 3.3.2',
    t('Each rocket reads its own state and a shared pad occupancy signal at 15 Hz. The simulation advances at 60 Hz. After the last pad fills, every rocket must stay safe for the final 30 ticks.',
      '火箭每秒读取 15 次自身状态和各平台的占用信号。物理仿真每秒推进 60 步。最后一个平台满员后，所有火箭都须在最后 30 步保持稳定。'),
    t('In Chrome, all 560 paired runs matched the published JavaScript over 349,468 physics steps. Both versions passed 558 rounds. In each of the other two rounds the same rocket tipped over at the same tick in both versions.',
      '在 Chrome 中与作者的 JavaScript 逐步对照，560 组共 349,468 个物理步全部相符。两版均通过 558 局，另两局翻倒的火箭编号与时刻也完全一致。'),
    'card-rocket/README.md','card-rocket/verification.json');
  if(id==='flight-lab'&&race&&race.wind!==''){
    // Number of finishes on the paired starts in tools/flight-lab/gust.csv.
    // Each triplet gives Chrome feedback, native feedback and fixed (both).
    const compact=race.policy==='compact',pilot=compact?'Compact':'Perf';
    const speed=Number(race.wind);
    const [web,native,fixed]=({
      '0': [[118,118,118],[120,120,120]],
      '2': [[119,119,2],[120,120,4]],
      '-2':[[119,119,1],[120,119,7]],
      '5': [[117,115,0],[120,120,0]],
      '-5':[[111,112,0],[119,119,0]],
      '10':[[100,100,0],[119,119,0]],
      '-10':[[96,96,0],[120,120,0]]
    })[speed][Number(compact)];
    const wind=(speed>0?'+':'')+speed+' m/s';
    const title=pilot+' · '+wind+t(' added wind',' 额外侧风');
    const timing=speed?t('The 0.20 s gust started at 1 s. The first command changed at 1.02 s.',
      '阵风从 1 秒开始，持续 0.20 秒。闭环在 1.02 秒首次修正油门。'):
      t('No added gust. Each recording reproduced every state of its own baseline.',
        '保留原赛道风，不加阵风。两端各自用原指令逐步还原了各自的基准飞行。');
    return row(title,t(
      'Across 120 reference starts, feedback finished '+web+'/120 in Chrome and '+native+'/120 in native C++. Repeating the original commands finished '+fixed+'/120 in each. ',
      '在固定的 120 个开局中，闭环在 Chrome 完赛 '+web+'/120，在原生 C++ 完赛 '+native+'/120。照放原指令两端各完赛 '+fixed+'/120。')+timing,
      t('Both controllers flew six nonzero wind changes on the same starts. Chrome and native C++ disagreed on six feedback outcomes in 1,440 pairs. Nine recordings ran out of commands and count as incomplete. Custom starts are outside this comparison.',
        '两套飞控各试了六种非零风速变化。1,440 组对照中，Chrome 和原生 C++ 有六组闭环结果不同。九次固定回放用完指令，均按未完赛计。自定义开局不计入这组统计。'),
      'flight-lab/README.md','flight-lab/gust.csv');
  }
  if(id==='flight-lab')return row('QuadRace · Xijie Huang · C++ · 100 Hz',
    t('Across 120 paired simulations Compact finished 120/120 in both Chrome and native C++. Perf finished 118/120 on both platforms. Two outcomes changed. On dev seed 620005 only Chrome finished. On the generated slalom with seed 910008 only native C++ finished.',
      '同一批 120 个开局，Compact 在 Chrome 和原生 C++ 中均完赛 120/120。Perf 两端都是 118/120，但有两局结局相反。开发集 620005 只有 Chrome 完赛，生成的蛇形赛道 910008 只有原生版完赛。'),
    t('Both C++ controllers receive 20 values, including two gates. We ran 72 public scenarios and 48 generated ones, separate from the author’s blind test and from Chen Feng’s drone. When we linked the native build with the same single-precision trigonometry as WebAssembly, 30 fields matched byte for byte on all 675,061 steps.',
      '两个 C++ 飞控都能读到 20 个值，其中包含两道门的信息。复测包含 72 个公开场景和 48 个生成场景，独立于作者盲测和冯宸的另一套飞控。原生版换用与 WebAssembly 相同的单精度三角函数后，675,061 步的 30 个导出字段逐字节一致。'),
    'flight-lab/README.md','flight-lab/results.csv');
  if(id==='frontier-program')return row(t('FlightCode-Bench · Frontier exploration','FlightCode-Bench · 室内探索'),
    t('Chrome and native Python matched across 5,952 runs. We checked the map, sensor discoveries, candidate paths, arithmetic, choices and reward. Both engines rejected eight more programs before the first move.',
      'Chrome 和原生 Python 的 5,952 局逐项一致。核对了地图、扫描发现、候选路线、算式、选择和奖励。另外 8 份程序在两端都没通过起步前的校验。'),
    t('Sixteen programs including the starter ran on 12 public, 60 held-out and 300 transfer maps each. The authors released the model drafts. Here the original planner runs on a 2D grid and the drone marks its position. The reward measures coverage over 115 moves.',
      '含起始程序在内的 16 份程序各跑 12 张公开、60 张留出和 300 张迁移地图。草稿由作者公开。原作规划器在二维网格运行，无人机图标标出位置。奖励衡量 115 步中的探索覆盖率。'),
    'frontier-program/README.md','frontier-program/browser.json',t('Trace hashes','轨迹摘要'));
  if(id==='reflex-forge')return row(t('ReflexForge · 2D cargo drone','ReflexForge · 二维无人机吊运'),
    t('Gen 0 delivered 0/8. Both searches took our Lab draft from 3/8 to 8/8 on the same starts. Search A delivered 29/32 and B delivered 32/32 on new seeds. With an overhead wall A delivered 8/8 and B delivered 5/8. With a floor wall A delivered 2/8 and B delivered 0/8.',
      '原版第 0 代送达 0/8。两版搜索都让同一个 Lab 初稿在开发组从 3/8 提升到 8/8。新种子下，A 和 B 分别送达 29/32、32/32。加悬挂墙后分别为 8/8、5/8，加落地墙后为 2/8、0/8。'),
    t('Both engines agreed on all 256 outcomes. Chrome matched both TypeScript scores at every step. Over 101,532 steps the largest absolute difference was below 2.3 × 10⁻¹³. The author reported 4/8 for Gen 4. Its program was unavailable.',
      '两版引擎对 256 局的送达判定一致。Chrome 每步均与两版 TypeScript 原始得分相符。101,532 步中最大绝对差小于 2.3 × 10⁻¹³。作者报告第 4 代为 4/8，未找到该版程序。'),
    'reflex-forge/README.md','reflex-forge/results.csv');
  if(id==='q4flight')return row('Q4 · ZHT1235456 · MuJoCo 4.2.0',
    t('Native MuJoCo and Chrome each passed 3,392/3,392 perturbed starts across eight standalone flights. The circuit passed its own 64/64 starts. In 100 consecutive laps each cleared 1,600 gates and completed 10,100 rolls.',
      '原生 MuJoCo 和 Chrome 在八项独立动作上均通过 3,392/3,392 次扰动开局，环线另通过 64/64 次。两端连续 100 圈各穿过 1,600 道门并横滚 10,100 周。'),
    t('Simulation with full state feedback and no wind. The straight 94 mm slit cleared by 0.401 mm at the closest nominal sample. Narrowing it to 93 mm caused contact at 2.180 s. A 94 mm opening on the rolling circuit also caused contact.',
      '仿真使用完整状态反馈，未加入风。标称直线穿越 94 毫米横缝的采样最小间距为 0.401 毫米，收窄至 93 毫米后在 2.180 秒接触。环线采用 94 毫米开口时也会撞框。'),
    'q4flight/README.md','q4-acro/pairs.csv',t('Eight flights · paired results','八项动作逐次对照'));
  if(id==='skydio')return row('Skydio X2 · MuJoCo 4.2.0',
    t('We ran the eight Python lines in native MuJoCo. All 3,600 four-motor commands matched the browser port exactly. Each launch completed four forward turns without contact.',
      '原帖的 8 行 Python 在原生 MuJoCo 运行。3,600 拍的四路电机指令逐值与网页移植版相同。三次起飞各完成四次前翻，全程无接触。'),
    t('We chose the starts at 10, 30 and 100 cm, a 10 ms step and a 12 s horizon. The author posted one demonstration without a trial protocol. The 236 bytes cover the controller only.',
      '本站设置 10、30、100 厘米三种起飞高度，步长 10 毫秒，时长 12 秒。作者公开了演示，未给测试协议。236 字节只计控制片段。'),
    'skydio','skydio/verified.json');
  if(id==='cbwbt'&&pool?.booster)return row('Booster T2 · MuJoCo 3.11.0',
    t('The dedicated T2 controller completed all 18 simulations in both Chrome and native Python. Six conditions and three seeds cover 9,000 decisions. With the clock off, the plain and traced browser states matched exactly.',
      'T2 专用控制器在 Chrome 和原生 Python 各完成 18 局。六种工况、三个种子共 9,000 次决策。关闭计时后，浏览器开关逐行跟踪的状态记录完全相同。'),
    t('On identical sensor and command histories, 261,000 targets differed by 0.00690 rad RMS and up to 0.811 rad. Final root positions differed by up to 46.73 mm. This 10 s example runs in simulation. Live timing depends on your device.',
      '同一批读数和指令历史下，26.1 万个关节目标的均方根差为 0.00690 弧度，最大差 0.811 弧度。闭环终点躯干位置最大相差 46.73 毫米。10 秒样例是仿真，计时结果受设备影响。'),
    'x2/booster/README.md','x2/booster/results.csv');
  if(id==='cbwbt'&&pool?.cross)return row('CBWBT · MuJoCo 3.11.0',
    t('Six robot models track two squats and a turn. Across two tuning rules, three conditions and three seeds, both Chrome and native Python completed all 108 simulations with the clock off. The traced and plain browser runs matched over 54,000 control cycles.',
      '六种机型跟踪两次下蹲和转身。两种调参方式、三种条件、三个种子，关闭计时后 Chrome 和原生 Python 均完成 108 局。浏览器开关跟踪时的 54,000 个决策周期记录完全相同。'),
    t('With the same sensor and command history, 1,404,000 targets differed by 0.02097 rad RMS and up to 2.940 rad. Final base positions differed by up to 391 mm in closed loop. This checks the six supplied clips in simulation. Live timing depends on the device.',
      '相同传感器和指令历史下，1,404,000 个关节目标的均方根差为 0.02097 弧度，最大差 2.940 弧度。闭环终点基座位置最大相差 391 毫米。这里只测试六段随附仿真动作。实测耗时取决于设备。'),
    'x2/cross/README.md','x2/cross/results.csv');
  if(id==='cbwbt'&&pool?.tracker==='91')return row('AgiBot X2 Ultra · 91,074 B · MuJoCo 3.11.0',
    t('With the clock off, native Python and Chrome each completed 36 of 36 runs across two motions, six conditions and three seeds. Switching the trace on preserved all 18,000 browser states at decision boundaries.',
      '关闭计时后，两个动作、六种工况、三个种子在原生 Python 和 Chrome 各完成 36/36 局。开关逐行追踪时，浏览器的 18,000 帧决策边界状态完全相同。'),
    t('Given identical inputs, 522,000 joint targets differed by 0.01148 rad RMS and up to 1.455 rad. Independent runs ended up to 340 mm apart at the pelvis. Hardware sim adds disturbances in MuJoCo. Live timing depends on the device.',
      '同一批输入下，52.2 万个关节目标的均方根差为 0.01148 弧度，最大差 1.455 弧度。独立闭环的骨盆终点最大相差 340 毫米。硬件扰动仅为仿真，计时结果受设备影响。'),
    'x2/v91/README.md','x2/v91/results.csv');
  if(id==='cbwbt')return row('AgiBot X2 Ultra · MuJoCo 3.11.0',
    t('The two authored clips, five conditions and three seeds cover 15,000 tracking decisions. Native Python and Chrome completed all 30 runs with timing disabled.',
      '两个作者编写的动作、五种条件和三个种子，共 15,000 个跟踪决策。关闭计时后，原生 Python 与 Chrome 都完成了 30 局。'),
    t('On the same sensor packets, 435,000 motor targets differed by 0.01119 rad RMS and up to 0.97693 rad. Live timing uses active browser time. These examples do not measure human motion data or hardware performance.',
      '相同传感器数据下，435,000 个电机目标的均方根差为 0.01119 弧度，最大差为 0.97693 弧度。计时选项采用浏览器执行耗时。示例没有评估真人动作捕捉数据或 X2 实机。'),
    'x2/README.md','x2/results.csv');
  if(id==='kori-locomotion'&&pool.scene==='drone')return row('LSY Level 2 · Crazyflow 0.4.0',
    t('On the first 20 paired starts, racer.py finished 3 laps with Fixed and 20 with Update. Update finished 99 of 100 race starts and 32 of 32 standard starts. Chrome matched the native gate and stopping steps on all 152 published flights.',
      '前 20 个配对起点中，固定路线完赛 3 次，修正路线完赛 20 次。修正版在 100 个竞速起点完赛 99 次，在 32 个标准起点全部完赛。Chrome 的过门和停止步数在全部 152 条公开记录上与原生复跑相同。'),
    t('The browser runs the released Python pilot with a numerical port of the simulator. Another 112 Fixed flights use the same starts as Update and are marked separately. The frozen PPO experiment uses a different controller.',
      '浏览器运行作者的 Python 飞控和移植后的数值模拟器。另外 112 次固定路线复跑与修正版使用相同起点，单独列出。冻结 PPO 实验使用另一套控制器。'),
    'drone/README.md','drone/results.csv');
  if(id==='kori-locomotion'&&pool.scene==='kori-swim')return row('Swimmer-v5 · MuJoCo 4.2',
    t('Chrome ran three policies on 80 starts. Across all 240,000 decisions, native Python on the same observations differed by less than 4 × 10⁻¹⁵ per command. Episode returns agreed within 6 × 10⁻¹⁰.',
      'Chrome 用三个策略各跑了 80 个开局。在相同观测下，240,000 次决策与原生 Python 的单项动作差异小于 4 × 10⁻¹⁵，整局回报差异小于 6 × 10⁻¹⁰。'),
    t('The source reports 160 of these runs. The additional 80 remove feedback on the holdout set. EnvPool uses a separate policy and different starts.',
      '原作者报告了其中 160 局。另 80 局在留出集上去掉了部分或全部反馈。EnvPool 选项使用不同的策略和开局。'),
    'korimove/README.md','korimove/swimmer.csv');
  if(id==='kori-locomotion')return row('Quadruped Run · MuJoCo 4.2',
    t('Continue, Recover and Ease regained speed on 2, 37 and 40 of 40 drops in the study and native runs. Chrome reached 1, 37 and 40. Seven individual outcomes changed.',
      '同一组 40 次抛落，继续、恢复和缓启三种策略在作者记录和原生运行中分别恢复了 2、37 和 40 次。Chrome 为 1、37 和 40 次，有 7 局判定不同。'),
    t('Across 60,000 decisions the Python policies differed by less than 5 × 10⁻¹⁶ per command on identical observations. Contact trajectories can diverge. This view measures the current browser run.',
      '60,000 次决策中，相同观测下的 Python 策略单项动作差异小于 5 × 10⁻¹⁶。接触轨迹可能分开。页面显示本次浏览器实测结果。'),
    'korimove/README.md','korimove/quadruped.csv');
  if(id==='kori-transport')return row('Transport · VMAS 1.5.2',
    t('Native VMAS matched all 1,024 published runs. Chrome reproduced the actions, positions, velocities, rewards and delivery flags through 1,900 steps in each run. On mass 50 the team delivered 384 of 384 boxes and the built-in policy delivered 373.',
      '原生 VMAS 与作者的 1,024 条记录全部一致。Chrome 逐局核对 1,900 步的动作、位置、速度、奖励和送达标志，均与原生运行相符。箱重 50 时团队送达 384/384，内置策略送达 373/384。'),
    t('The browser runs the Python controllers with NumPy and a 2D implementation of this scenario. Scoring stops at first contact with the goal. Swapping mass on the same start is a separate local test. Its 1,024 trajectories also matched native VMAS.',
      '浏览器用 NumPy 运行 Python 策略，按此场景的二维物理方程推进。箱子首次接触目标即停止计分。保持开局不变、交换箱重是额外的本地对照，另 1,024 条轨迹也与原生 VMAS 一致。'),
    'transport/README.md','transport/results.csv');
  if(id==='muse-rover')return row('Muse Rover',
    t('The browser checks five original Go files, compiles them locally and records the simulated trip. The camera supplies 61 obstacle edges and target cues. The 3D room illustrates the geometry.',
      '浏览器校验五个原始 Go 文件，在本机编译并记录仿真行程。相机提供 61 列障碍物边缘和目标线索。三维房间用于展示几何关系。'),
    t('Native and browser runs agreed on success in 1,426 of 1,430 cases. For v62, a +0.05 offset on obstacle rows reduced success from 100/100 to 10/100 on the same starts within ±75°.',
      '原生程序与浏览器在 1,430 组对照中有 1,426 组成功判定一致。v62 在相同的 ±75° 开局下，障碍物底边读数偏移 +0.05 后，成功数从 100/100 降为 10/100。'),
    'rover/README.md','rover/results/summary.md');
  if(id==='mmpga')return row(t('MMPGA · Pick and place headphones','MMPGA · 移放耳机'),
    t('The original Python planner uses exact simulator state. This task uses its first two plans, solved offline. A port of its controller drives the complete MuJoCo 4.2 scene in the browser at 500 Hz. The headset touches the jaws through one 30 g box.',
      '原作 Python 规划器读取精确仿真状态。这里使用原生离线求出的前两份计划，浏览器用移植的控制器在原版 MuJoCo 4.2 场景里以 500 Hz 执行。耳机的碰撞体是一只 30 克的盒子。'),
    t('Both engines reject the first attempt because it senses no support, and accept the second. Chrome finishes 16 and 6 ms earlier. At 149 action boundaries, hand contact agrees at all 149 and the support signal agrees at 141. Both official pre-release checks agree.',
      '原生和浏览器都判第一条路线未感到支撑，第二条通过。Chrome 分别早 16 和 6 毫秒结束。149 个动作边界中，夹爪接触全部一致，支撑信号 141 处一致。两次松手前的正式支撑检查都一致。'),
    'mmpga/README.md','mmpga/browser.json');
  if(id==='nerogolf')return row(t('NERO · 20 B grasp cost','NERO · 20 字节抓取代价'),
    t('A depth image from the wrist helps NERO estimate the gap for each finger. Compare two Python controllers on the same object. The 20 B expression ranks grips within the 7,940 B program.',
      'NERO 用腕部深度图估计每根手指可用的间隙。可以在同一个物体上对照两个 Python 控制器。7,940 字节程序中的 20 字节公式负责给抓取姿势打分。'),
    t('Across 12 selected starts per controller, Chrome and native MuJoCo agreed on delivery and final containment for all 24 runs. First attempts matched in 23/24. The earlier controller differed on the ribbon. These starts cover a subset of the published experiment.',
      '每个控制器选取 12 个开局，Chrome 与原生 MuJoCo 在 24 次仿真中的交付和最终入箱判定全部一致，首次抓取判定有 23/24 一致。差异出现在旧版控制器抓带子时。这些开局只覆盖原实验的一部分。'),
    'nerogolf/README.md','nerogolf/verification.json');
  if(id==='nerone')return row(t('NERO · 24 B grip score','NERO · 24 字节夹取评分'),
    t('The 8,717 B Python controller uses wrist depth, joint readings and calibration. Its ranking formula is 24 B. Object labels and pad forces stay in the evaluator. Rule 2 changes just the ranking line.',
      '8,717 字节的 Python 控制器读取腕部深度、关节与标定数据，其中评分公式为 24 字节。物体标签和指垫压力仅用于评测。规则 2 对照只改评分行。'),
    t('With seed 29, the author and Chrome each delivered 15/15 objects on the first try. Native macOS delivered 14/15. Across 120 separate starts, the author and native run each scored 117 first placements and Chrome scored 118. All three had 118 in the bin. These tests use simulation.',
      '种子 29 的动态桌面上，作者与 Chrome 首次成功 15/15，macOS 原生为 14/15。在 120 个独立开局中，作者与原生首次成功 117 件，Chrome 为 118 件，三组最终均有 118 件入箱。以上均为仿真测试。'),
    'nerone/README.md','nerone/verification.json');
  if(id==='nero')return row('NERO · MuJoCo 4.2.0',
    t('The 14,098 B program sees noisy depth and joint positions. It checks the proposed grip from a second viewpoint and abandons it if the point clouds differ by more than 16 mm. The object names and contact forces belong only to the evaluator.',
      '14,098 字节的程序读取带噪深度和关节位置。抓取前变换视点再测一次，点云偏差超过 16 毫米就撤回。物体名称和接触力只对评测器可见。'),
    t('Across eight fixed starts, native MuJoCo delivered 57 of 57 items and Chrome delivered 56. Both grasped the same objects in the same order. One tray ended 22 mm outside the bin in Chrome. Both runs cancelled a grip when the eraser moved.',
      '八个固定开局中，原生 MuJoCo 成功放入 57 件，Chrome 放入 56 件。两边夹取顺序一致。浏览器里一个小托盘最终越过箱沿 22 毫米。两边都在橡皮被撞开后撤回了一次抓取。'),
    'nero/README.md','nero/verification.json');
  if(id==='microduck-boogie')return row('Microduck · MuJoCo 3.10.0',
    t('A 244-byte Python program picks leg poses from a table. Tilt and angular velocity fine-tune the hips and ankles. The simulator applies servo lag and computes motor torque every 5 ms.',
      '244 字节的 Python 程序从表中选择腿部姿势，再根据倾斜和角速度微调髋关节与脚踝。仿真器每 5 毫秒处理舵机延迟并计算力矩。'),
    t('Out of 400 seeds per setting, the author reports 369 normal finishes, 272 hard and 0 with balance signals off. Native Python finished 363, 269 and 0. Chrome finished 360, 265 and 0. The test scores whether the robot stays upright for 23.04 s. Some targets exceed the joint limits. Simulation only.',
      '每组 400 个种子。按正常、高扰动、关闭平衡信号排序，作者报告分别完成 369、272、0 次。原生 Python 完成 363、269、0 次，Chrome 完成 360、265、0 次。判定只检查能否站满 23.04 秒。部分目标超出关节限位，仅限仿真。'),
    'microduck-boogie/README.md','microduck-boogie/browser.csv');
  if(id==='microduck-repair')return row('Microduck · MuJoCo 4.2.0',
    t('On the tilted IMU, the frozen gait failed all ten seeds and the selected repair passed all ten. At 0.20 m/s on seed 1000, the original toppled at 1.36 s. The repair completed 5 s at 0.1882 m/s.',
      '在 IMU 装歪的仿真中，原步态 10 个种子全失败，锁定版 10 个全通过。种子 1000、目标 0.20 米/秒时，原版在 1.36 秒跌倒，锁定版完成 5 秒，均速 0.1882 米/秒。'),
    t('Each walk seed requires all four tests. Across six faults, walking improved from 0/60 to 18/60. Each fault and skill has its own selected program. Published, native and browser verdicts agreed on 720/720 trials. Native and browser scores differed by up to 1.3064 points.',
      '每个种子须通过四项行走测试。合并六种故障，行走从 0/60 提高到 18/60。每个故障和技能分别选用程序。720 次仿真中公开记录、原生复测和浏览器的通过判定全相同。原生与浏览器最大相差 1.3064 分。'),
    'microduck-repair/README.md','microduck-repair/results.csv');
  if(id==='swiftbox')return row('SwiftBox · NJU-SOARLAB',
    t('The original 37,534-byte WebAssembly detector and its 35,822-byte model ran on two example images at four settings. The trace preserves all 93 returned boxes and 46 view sizes in these eight runs.',
      '两张示例图各运行四档，使用作者 35,822 字节的检测模型。八次运行返回的 93 个框和 46 个视图尺寸均与原版一致。'),
    t('The frames show the calls to the WebAssembly detector and the returned boxes. Scores describe detections on these images. WebP decoding can vary by browser.',
      '逐行执行展示 WebAssembly 检测器的调用与返回框。分数对应这些图中的各项检测结果，不同浏览器解码 WebP 可能存在差异。'),
    'swiftbox/README.md','swiftbox/verified.json');
  if(id==='mnist-shrink160')return row('Shrink 160 · Sai Kham Hein',
    t('We ran the author’s integer WebAssembly function on all 10,000 MNIST test images. It classified 9,912 correctly. Test image 321 is the first error, counting from zero.',
      '作者的整数 WebAssembly 程序在 10,000 张 MNIST 测试图中答对 9,912 张。从零开始编号，第 321 号图是第一处错误。'),
    t('The 5,576 bytes refer to packed classifier data. The program measures ink directions in 24 regions and combines 160 pairs of measurements. The test score covers the original images, before drawing or editing.',
      '5,576 字节指压缩后的分类器数据。程序在 24 个区域计算笔画方向，再组合 160 对测量值。测试成绩基于未改动的原始图像。'),
    'mnist-shrink160/README.md','mnist-shrink160/verified.json');
  if(id==='simon-wbt')return row('SIMON · Runpei Dong · MuJoCo 3.11.0',
    t('The C estimator and planner follow a synthetic reference for 500 steps in the author’s minimal example. The base, height and hands are scored separately.',
      '作者的最小示例中，C 状态估计器和规划器跟随一段公式生成的参考运动，共 500 步。分别评估基座、身高方向和双手误差。'),
    t('Over ten seconds, mean horizontal base, height and hand errors were 0.394, 0.133 and 0.372 cm in Chrome. Native simulation gave 0.432, 0.126 and 0.390 cm.',
      '十秒内，Chrome 测得基座水平、基座高度和双手平均误差依次为 0.394、0.133 和 0.372 厘米。原生仿真对应为 0.432、0.126 和 0.390 厘米。'),
    'simon-wbt/README.md','simon-wbt/checks.json');
  if(id==='lsy-safe4')return row(t('LSY · Crazyflie · Level 2','LSY · Crazyflie · 第 2 关'),
    t('On the same 12 courses, Safe4 and Race6 each finished 11. Safe4 finished 6 when we disabled the search it runs in flight. All 36 outcomes matched native execution.',
      '同样的 12 条赛道，Safe4 与 Race6 各完成 11 条，关掉飞行中搜索的 Safe4 完成 6 条。36 次完赛判断均与原生程序一致。'),
    t('On 30 flights every position component agreed within 11 µm. On the other six, numerical differences changed the search. Deviations reached 4.36 cm on one axis and one control tick at a gate.',
      '其中 30 条轨迹的位置各分量偏差不超过 11 微米。另 6 次的数值差异改变了搜索结果，单轴偏差最大 4.36 厘米，穿门时刻最多差一个控制周期。'),
    'lsy-safe4/README.md','lsy-safe4/checks.json');
  if(id==='latex-ocr')return row(t('LaTeX from a screenshot · Po Tsui','把公式截图转成 LaTeX · Po Tsui'),
    t('On five of the author’s images, the browser matched the native program on grayscale pixels, masks, 100 connected components, 79 top-level symbols and 33 parsing regions.',
      '作者附带的五个样例中，浏览器与原生程序的灰度像素、掩码、100 个连通域、79 个顶层符号和 33 个解析区域一致。'),
    t('All five formula strings and 150 trace checkpoints matched. These are examples from the repository. They do not establish accuracy on unfamiliar fonts or handwritten equations.',
      '五段公式文本和 150 个执行检查点一致。这些样例来自原仓库，不能据此判断陌生字体或手写公式上的准确率。'),
    'latex-ocr/README.md','latex-ocr/verified.json');
  if(id==='acerola-cube')return row(t('Two Wuji hands · 810 B','舞肌双手 · 810 B'),t('On 10,296 shared observations the port matched all 40 finger angles and both wrist transforms within 7 × 10⁻¹⁶. The task supplies three moves, cube pose and six face angles.','给两份控制器输入相同的 10,296 组观测，40 个手指关节角和双腕变换的最大差异低于 7 × 10⁻¹⁶。输入包括指定的三步、魔方位姿和六面转角。'),
    t('The closed loops agreed on 152 of 176 verdicts. With 1 N pushes, 34 of 44 WebAssembly trials passed in Node, 36 in native MuJoCo and 38 in the author’s report.','176 次闭环运行中有 152 次判定一致。施加 1 N 推力时，44 次中 Node 下的 WebAssembly 通过 34 次，原生 MuJoCo 通过 36 次，作者报告 38 次。'),
    'acerola-cube/README.md','acerola-cube/suite.json');
  if(id==='photo-gate')return row(t('Two versions · 240 practice photos','两个版本 · 240 张练习照片'),t('For each photo the browser ran both programs under four lighting and camera settings. All 1,920 labels matched Python and the published practice results.','每张照片都在四种光照或相机条件下运行两个版本。全部 1,920 次分类都与 Python 和作者发布的练习结果一致。'),t('Under clear light v06 corrected 12 errors and introduced 8, raising the total from 178 to 182. The practice set was available during development.','明亮环境中 v06 改对 12 张，同时新增 8 次错误，正确张数从 178 增至 182。作者开发时可查看这组练习数据。'),
    'photo-gate/README.md','photo-gate/verified.json');
  if(id==='monobow')return row(t('One open string · 196 simulated conditions','单根空弦 · 196 种仿真条件'),t('The first bow stroke passed in 185 conditions. Nine took a second stroke and two needed a third. Chrome and native Python agreed on the number of stable windows and the verdict for all 209 attempts.','185 种情况第一弓通过，9 种需要第二弓，2 种需要第三弓。全部 209 弓中，Chrome 与原生 Python 判断的合格窗口数和通过结果均一致。'),t('The listener evaluates a single A4 tone after each stroke. Try test05 and check which feedback changes the second attempt.','监听器每弓结束后评估一个 A4 单音。试试 test05，观察哪些反馈改变了第二弓。'),
    'monobow/README.md','monobow/checks.json');
  if(id==='nativepilot-so101')return row(t('NativePilot · SO-101 in MuJoCo','NativePilot · SO-101 仿真'),t('Chrome and native C++ with floating-point contraction disabled passed 49 of 50 randomized starts. Both missed #25. The default Apple Clang -O3 build also failed #27.','Chrome 与关闭浮点运算收缩的原生 C++ 版在 50 个随机开局中均通过 49 个，均未通过第 25 个。Apple Clang 默认 -O3 构建还在第 27 个开局失败。'),
    t('For the same 5,108 observations, all state transitions matched and the largest joint target difference was below 0.00000024 rad. The policy sees noisy cube coordinates, gripper pose, joints and the position Jacobian.','5,108 组同观测测试的状态转移全部一致，关节目标最大偏差小于 0.00000024 弧度。输入为带噪方块坐标、夹爪位姿、关节读数与位置雅可比矩阵。'),
    'nativepilot-so101/README.md','nativepilot-so101/checks.json');
  if(id==='nano-sign')return row(t('Nano Sign Reader · 6,784 B of learned data','Nano Sign Reader · 6,784 B 学习数据'),t('The original program classified 966 of 1,000 demo images correctly. The instrumented copy returned the same labels and all 43,000 integer scores matched a separate computation.','原程序在 1,000 张演示图片中认对 966 张。记录中间值的版本输出完全相同，独立计算的 43,000 个整数类分也全部一致。'),t('The author reports 96.59% on 12,630 test photos. The browser exercise covers the 1,000 examples in the release.','作者报告 12,630 张测试图片上的准确率为 96.59%。浏览器复测覆盖公开的 1,000 张示例图。'),
    'nano-sign/README.md','nano-sign/verified.json');
  if(id==='kori-digits')return row(t('Two-pixel shifts','两像素平移'),t('Run two classifiers on the same digit, shifted two pixels in each direction. Centering the ink raised the number correct in all four directions from 5,009 to 9,518 for 147 B, and from 5,265 to 9,506 for 154 B.','同一个数字往四个方向平移两像素，再用两段程序识别。居中后，147 B 四向全对从 5,009 升至 9,518，154 B 从 5,265 升至 9,506。'),t('All 160,000 predictions on shifted and recentered images match native NumPy. The original byte programs run with 64-bit integer powers.','160,000 次偏移和居中后的分类结果与原生 NumPy 一致，原程序的整数幂按 64 位计算。'),
    'kori-digits/README.md','kori-digits/verified.json');
  if(id==='kilobyte-libero')return row(t('Where does the book come to rest?', '书最后停在哪里？'),
    t('The original scene runs for 520 control steps. The controller reads a noisy first image and live joint angles. During the final 10 steps the reference point must stay inside the slot and the fingers must stay over 70 mm apart.',
      '原场景运行 520 个控制步。策略读取一张带噪首帧和实时关节角。最后 10 步里，书的参考点须始终位于格内，夹爪开度须持续大于 70 毫米。'),
    t('The browser passed 10/40 upright and 35/40 tilted on the paired layouts. The authors report 7/40 and 35/40. With new targets and noise on the same starting states, both runs of the 990-byte revision passed 33/40.',
     '同一批配对布局上，浏览器直立放书通过 10/40，倾斜放书通过 35/40，作者分别报告 7/40 和 35/40。沿用基础初态，重新抽取目标位置和噪声，浏览器与作者的 990 字节版均通过 33/40。'),
    'kilobyte-libero/README.md','kilobyte-libero/verified.json');
  if(id==='kori-routes')return row(t('How much does a detour cost?', '绕路多花了多少路程？'),
    t('All 525 tours on 27 TSPLIB and 47 CVRPLIB instances matched native C++ on visit order, distance and search counters. Each route also passed independent checks for coverage, capacity and distance.',
    '在 TSPLIB 的 27 个实例和 CVRPLIB 的 47 个实例上，525 次运行的访问顺序、距离和搜索计数均与原生 C++ 一致。逐条复核了客户覆盖、容量和距离。'),
    t('On the same 141 delivery runs, local repair reached the optimum 96 times. Rebuilding routes from scratch reached it 60 times.', '同样的 141 组配送任务中，局部修复法有 96 组达到最优，反复重启有 60 组达到最优。'),
    'kori-routes/README.md','kori-routes/verified.json');
  if(id==='kori-shop')return row(t('Which order frees the last machine first?', '怎样安排工序能最早完工？'),
    t('Across 82 job shops, four search modes and three seeds, the browser matched native C++ on 984 schedules, all 209,232 operation start times and all 56,220 improvements.',
    '82 个车间实例、4 种搜索模式、3 个种子，浏览器与原生 C++ 的 984 个调度结果、209,232 个工序开工时间和 56,220 次改进完全一致。'),
    t('Each run scores 16,384 candidates. Machines follow the selected schedule. The last rule only activates on 17 of the 82 instances.', '每轮搜索评估 16,384 个候选方案，机器按所选方案运转。最后一条规则仅在 82 个实例中的 17 个触发。'),
    'kori-shop/README.md','kori-shop/verified.json');
  if(id==='kori-blocks')return row(t('When a correct pair has to come apart','放对的两块为什么还要拆？'),
    t('A* can underestimate the work if it counts only unfinished blocks. The extra cost counts blockers that have to move before their support does.',
    '只数尚未归位的积木，A* 可能低估了工作量。新估计把支撑块移动前必须搬走的障碍也算进去。'),
    t('At most 2,500 expansions per task. On 88 held-out towers, shortest plans rose from 73 to 88 and total expansions fell from 59,358 to 3,893.', '每题最多展开 2,500 个状态。88 道留出题里，找出最短方案的题数从 73 增至 88，总展开数从 59,358 降至 3,893。'),
    'kori-blocks/README.md','kori-blocks/verified.json');
  if(id==='kori-puzzle15')return row(t('Which tiles get in each other’s way?', '哪些滑块会互相挡路？'),
    t('The same IDA* solver gets a budget of 4,000,000 node expansions on each board. Lookups for groups of tiles tighten the lower bound on moves left.',
    '同一个 IDA* 求解器每盘最多展开 4,000,000 个节点。分组查表能更准确地估计还需移动多少步的下界。'),
    t('The authors report 52, 87 and 100 solutions on the 100 Korf boards. Their generated set yielded 60, 88 and 98. Building the tables costs extra time and memory.', '作者报告三个版本在 100 道 Korf 题中分别解出 52、87、100 道，在随机生成的 100 道题里解出 60、88、98 道。预先建表需要另外的时间和内存。'),
    'kori-puzzle15/README.md','kori-puzzle15/verified.json');
  if(id==='kori-falkenauer')return row(t('Can one more box be emptied?', '还能再省一个箱子吗？'),
    t('All 384 browser layouts passed the original checker. With identical stopping decisions, native C++ matched each box, item and search count. The authors allowed 85 ms of CPU time. The browser uses elapsed time, so counts can vary.',
      '浏览器算出的 384 组装箱方案都通过原校验器。固定停止时机，原生 C++ 逐箱、逐件及搜索次数均一致。作者按 85 毫秒 CPU 时间计时，浏览器按实际经过时间计时，结果会有波动。'),
    t('Repair reached the volume bound on 56/64 uniform and 64/64 triplet cases in Chrome. The authors report 54/64 and 64/64.',
      'Chrome 中修复法在均匀组 56/64 题、三元组 64/64 题达到体积下界。作者记录分别为 54/64 和 64/64。'),
    'kori-falkenauer/README.md','kori-falkenauer/verified.json');
  if(id==='kori-sets')return row(t('What makes a cheaper cover?', '怎样降低覆盖成本？'),
    t('The authors report that screening sets by the cost of each new requirement increased reference hits from 31 to 44 in 66 trials. On 75 cuts, combining parts of solutions reduced the mean gap from 1.319% to 1.219%.',
      '作者报告，按每项新增覆盖的成本筛选集合，66 次中达到参考值的次数从 31 提升至 44。在 75 次图划分中，组合不同解的局部结果将平均差距从 1.319% 缩小到 1.219%。'),
    t('Chrome reached 41 → 48 covers at 60 ms and 1.157% → 1.001% on cuts at 70 ms. Given the same stopping points, native C++ matched every choice and objective across all 564 runs.',
      'Chrome 实测集合覆盖在 60 毫秒内命中 41 → 48 次，最大割在 70 毫秒内差距为 1.157% → 1.001%。固定停止时机，564 次选择顺序及目标值与原生 C++ 一致。'),
    'kori-sets/README.md','kori-sets/verified.json');
  if(id==='kori-graphs')return row(t('Which graphs benefit?', '哪些图能从中受益？'),
    t('The authors report 62 → 71 reference hits on 132 coloring runs. Their 102 clique runs went from 84 to 101 hits. Each comparison uses its own graphs and time budget.',
      '作者报告 132 次着色的参考值命中数从 62 增至 71，102 次最大团搜索从 84 增至 101。两项实验各用一组测试图和对应时间预算。'),
    t('All 804 browser solutions passed feasibility checks. At 150 ms the two coloring methods hit 61 and 72 targets. With 180 ms for cliques, the browser hit 85 and 90. Large spectral decompositions took longer here.',
      '浏览器 804 次运行的解均通过可行性检查。限时 150 毫秒，两种着色法分别命中 61 和 72 次。最大团限时 180 毫秒，分别命中 85 和 90 次。浏览器分解大矩阵耗时较长。'),
    'kori-graphs/README.md','kori-graphs/verified.json');
  if(id==='kori-bandit')return row(t('When is it worth trying an arm again?', '什么时候该回头再试？'),
    t('Four C++ policies face six changing reward schedules across 128 seeds. With a shared stream of random draws, the browser and native C++ agreed on all 61,440,000 choices and rewards. The author’s scores use a separate stream.',
    '4 种 C++ 策略、6 组变化的奖励概率，每组 128 个种子。用相同随机数驱动奖励时，浏览器与原生 C++ 的 61,440,000 次选择及奖励完全一致。作者的原始成绩另列。'),
    t('A2 won 317 of 768 published pairs against global resets. A large gain on P0 drives much of its lower average regret.','原文 768 对实验中 A2 有 317 对胜过全局重置。平均遗憾下降主要来自 P0。'),
    'kori-bandit/README.md','kori-bandit/verified.json');
  if(id==='cruzr-assembly')return row(t('Cruzr S2 · 60 mm pin','Cruzr S2 · 60 毫米导向销'),
    t('The native controller completed flat60 layout 0 in MuJoCo. At each of 2,128 checkpoints, the browser restores the state, computes 20 motor targets and advances one physics substep. Insertion and scoring use logged inputs. Perception and path planning ran offline.',
    '原策略在 MuJoCo 跑完 flat60 布局 0。浏览器逐一还原 2,128 个检查点，重算 20 路伺服目标并各推进一个物理子步，按记录的输入复算入销与评分判定。相机感知和路径规划在线下完成。'),
    t('All 42,560 target values matched native C++. The browser restores each checkpoint independently, so this comparison cannot measure cumulative drift.','42,560 个目标值均与原生 C++ 一致。各检查点独立还原，无法反映误差逐步累积的效果。'),
    'cruzr-assembly/README.md','cruzr-assembly/verified.json');
  if(id==='rust-hl-chess')return row(t('Passed pawns · v5.0-HL','通路兵 · v5.0-HL'),
    t('At depths 1–5 the Rust engine uses 824 classical weights, with NNUE and experience disabled. The browser and native Rust agreed on legal moves, scores, node counts and results across 655 searches and terminal positions. Ten depth-three self-play games ran to completion.','Rust 引擎搜索深度 1–5，保留 824 个古典系数，关闭 NNUE 和经验库。655 次搜索或终局检查中，合法着法、分数、节点数和结果均与原生 Rust 一致。十个局面都完成了深度 3 的全局自弈。'),
    t('These positions test the evaluation rules and search. They do not estimate playing strength.','这些局面检验估值规则和搜索流程，无法据此估计棋力。'),
    'rust-hl-chess/README.md','rust-hl-chess/verified.json');
  if(id==='kori-cache')return row(t('Glimpse · cache2k','Glimpse · cache2k'),t('Compare Decay or Blend with ARC on the same 6,015 block requests. Try 500, 1,000 or 2,000 slots.','让 Decay 或 Blend 和 ARC 处理相同的 6,015 次访问。可选择 500、1,000 或 2,000 个槽位。'),t('The JavaScript matched all C++ hits and evictions across 36,090 paired requests in Node. Chrome matched all six final totals.','在 Node 中逐次核对 36,090 组成对访问，JS 和 C++ 的命中与淘汰对象一致。Chrome 的 6 组终值全部相符。'),
    'kori-cache/README.md','kori-cache/verified.json');
  if(id==='microduck-hl')return row('Microduck HL · DesertsP · MuJoCo 4.2.0',
    t('A 50 Hz C controller drives the robot in a 200 Hz simulation. The developer fitted some feedback gains to demonstrations from an ONNX policy.',
      'C 控制器以 50 Hz 驱动机器人，物理仿真频率为 200 Hz。开发者用 ONNX 策略的示范拟合了部分反馈增益。'),
    t('Chrome passed five of the six example starts. On r004852 the archived run fell at tick 241. The browser walked 4,102 ticks but missed the heading and lateral limits. The original Python scorer agreed on all six browser traces.',
      'Chrome 通过了六个示例中的五个。在 r004852，作者记录第 241 拍摔倒，浏览器走了 4,102 拍，航向和横向偏差超限。六条浏览器轨迹均经原 Python 评分器复核。'),
    'microduck-hl/README.md','microduck-hl/checks.json');
  if(id==='microduck-zero')return row('Microduck Zero · Nickle Lyu · MuJoCo 3.4.0',
    t('The sprint crossed 2 m at 6.94 s and stopped upright. Across 717 simulations, Chrome and native MuJoCo agreed on every pass and fall. All 347,840 control ticks matched the native trajectory at the author’s float32 precision. At full precision, tilt differed by up to 1.12 × 10⁻¹⁶ rad.',
      '冲刺版在 6.94 秒越过 2 米线并站稳。Chrome 与原生 MuJoCo 的 717 次仿真通过与跌倒判定全部一致。按作者的单精度记录，347,840 个控制周期的轨迹全部相同。双精度下倾角最大差值为 1.12 × 10⁻¹⁶ 弧度以内。'),
    t('A backward push at 3.72 s toppled R203 while R251 recovered. At 3.26 s the outcome reversed. R251 passed 56/56 in the main window and 133/168 in the other three. All four windows informed tuning. These are simulation tests.',
      '3.72 秒时向后推，R203 摔倒，R251 恢复。改到 3.26 秒时，结果反转。R251 在主时间窗通过 56/56，其他三组共通过 133/168。四组均参与过调参。全部结果来自仿真。'),
    'microduck-zero/README.md','microduck-zero/results.csv');
  if(id==='microduck-kaiwen')return row('MicroDuck · Yuan Kaiwen · MuJoCo 4.1.0',
    t('Native Python matched all 1,836 published scalar trials. On the 216 paired starts with the corrected floor, removing the hip sine term raised the pass count from 138 to 191 natively and from 134 to 193 in Chrome. The browser agreed on 414 of 432 pass decisions.',
      '原生 Python 复算 1,836 局，与作者结果逐项一致。在修正地面的 216 对开局中，去掉髋正弦项后，短程通过数在原生由 138 升至 191，Chrome 由 134 升至 193。共 432 个判定，双方相同 414 个。'),
    t('A short pass need not clear the edge. Without sine, neither engine finished with both feet only on wood in any of 72 edge starts. We rechecked 698 hardware packets from an earlier, table-based controller. No long trial passed the ten-second test.',
      '短程达标并不保证走出垫子。去正弦版的 72 个垫边开局，两端都没有一次以双脚只接触木板结束。另用早期查表控制器的 698 个实机数据包复核判分，三次长试均未通过十秒目标。'),
    'kwduck/README.md','kwduck/results.csv');
  if(id==='s10piper')return row('S10 + PiPER · MuJoCo 3.16.0',
    t('Run the original Python with two parameter sets on twelve lessons, plus an eight-second descent. In 26 runs the trace and unmodified controller matched on 39,200 ticks in Chrome.',
      '用两套参数跑 12 项任务，并加测 8 秒下楼。Chrome 共 26 局，逐行版与未插桩原程序的 39,200 拍状态和指令一致。'),
    t('Climbing with the selected parameters ends at x = 2.107 m on Linux x86-64. Chrome and macOS trigger protection at tick 2,201. These are simulations. The video shows the authors’ hardware.',
      '发布参数上楼时，Linux x86-64 终点 x 为 2.107 米。Chrome 和 macOS 在第 2,201 拍触发保护。这里运行仿真，视频中是真机。'),
    's10piper/README.md','s10piper/verification.json');
  if(id==='zllm-gait')return row(t('zLLM Gait · Berkeley Humanoid Lite','zLLM 步态 · Berkeley Humanoid Lite'),
    t('The native C controller runs as Wasm. It sees quantized sensors and delayed images. On indoor circuit 112, native and Chrome both cleared four stages in 27,001 ticks, traveling 35.184 m and 35.149 m.',
      '网页用 Wasm 执行 native 路径的 C 控制器，输入为量化传感数据和延迟图像。室内联程 112 中，原生和 Chrome 都用 27,001 拍通过四段，位移分别为 35.184 米和 35.149 米。'),
    t('All commands matched over 480,579 ticks with identical input. With independent sensing and dynamics, 44 of 48 verdicts agreed. On outdoor 2304, the native run completed its roll, while Chrome fell. We tested simulation with a fixed clock. Zephyr on QEMU and physical hardware remain untested.',
      '相同输入下，480,579 拍的指令逐位一致。两端独立感知和仿真时，48 组中有 44 组判定相同。户外 2304 的原生运行完成后滚翻，Chrome 跌倒。核验使用固定时钟仿真，未测 QEMU 上的 Zephyr 或实体硬件。'),
    'zllm-gait/README.md','zllm-gait/results.json',t('Trial data','逐局数据'));
  if(id==='o1')return row(t('O1 · Supervised terrain feedback','O1 · 有监督地形反馈'),
    t('At 0.40 m/s and μ = 0.80, Node, Chrome and native MuJoCo recorded no fall in 15 of 16 test windows. All three fell at 3.74 s over the 22 cm gap. On 8,517 Chrome sensor frames, all 246,993 outputs agreed with NumPy within the author’s tolerance.',
      '速度指令 0.40 m/s、摩擦系数 0.80。Node、Chrome 和原生 MuJoCo 在 16 个测试时窗中均有 15 个未跌倒，22 cm 沟槽均于 3.74 秒跌倒。将 Chrome 的 8,517 帧观测交给 NumPy，246,993 个输出都在作者容差内。'),
    t('Tracing preserved all Chrome trajectories. The native trajectories differ. In an extra reversal test native O1 fell at 4.10 s while Chrome stayed upright through 4.40 s. The published coefficients were fit to labeled actions. Training data is unavailable.',
      '在 Chrome 内开关跟踪，轨迹逐字节一致。跨平台轨迹有差异，另测变速倒走时原生于 4.10 秒跌倒，Chrome 到 4.40 秒仍未跌倒。这里运行用动作标签拟合的公开系数，作者未公开训练数据。'),
    'o1/README.md','o1/results.csv');
  if(id==='walk977')return row(t('977 B · Walking across robot bodies','977 B · 跨机型步行'),
    t('The 977-byte policy reads full simulator state. Its author reports 919 of 1,040 terrain tests and 10 of 18 transfer bodies walking. The public runner supplies five robots on flat ground. Here A1 and Go1 are two additional transfer tests at 0.8 m/s.',
      '977 字节策略读取完整仿真状态。作者报告地形测试 919/1,040，外推机型中 10/18 能行走。公开运行脚本提供五种机型的平地测试。本站另测 A1 和 Go1，要求速度为 0.8 m/s。'),
    t('Over 20 seconds with no push or 0.5 m/s pushes, native MuJoCo and Chrome agree on 14 of 14 fall checks. Only Go1 with pushes fell, at 15.814 s. G1 trajectories diverged. Its final X with pushes was 6.543 m in Python and 6.366 m in Chrome.',
      '20 秒无横推和 0.5 m/s 横推两组共 14 例，原生 MuJoCo 和 Chrome 对跌倒的判断全部相同，仅受推的 Go1 在 15.814 秒跌倒。G1 轨迹有分叉，受推时原生和网页终点 X 为 6.543 米和 6.366 米。'),
    'walk977/README.md','walk977/browser.json');
  if(id==='omok-hl')return row(t('Omok · 15×15 freestyle','五子棋 · 15×15 自由规则'),
    t('The Python player checks immediate threats and searches the resulting positions. A line of five or more wins. Choose a side to play against it.',
      'Python 棋手先检查迫近的威胁，再搜索后续局面。连成五子或更多就获胜。可选执黑或执白与它对弈。'),
    t('At budgets of 128 and 512, browser self-play matched all 40 moves and search counts in two complete native Python games.',
      '分别使用 128 和 512 的搜索预算，两盘完整自弈共 40 手，浏览器与原生 Python 的落点和搜索次数逐手一致。'),
    'omok-hl/README.md','omok-hl/verified.json',t('Game records','对局记录'));
  if(id==='anonymous-cube')return row(t('Anonymous Cube · 997 B','匿名魔方 · 997 B'),
    t('Every press changes the cube. The solver sees only the solved and current sensor strips, plus the readings after each press.',
      '每次按键都实际转动魔方。求解器只能读取目标、当前及按键后的颜色序列。'),
    t('The original example takes 31 probes and 106 turns to restore the cube. Across 11 runs, all 1,565 button presses and their readings match the Python reference.',
      '原例用了 31 次探测和 106 次还原。11 局共 1,565 次按键及其读数与 Python 参考实现一致。'),
    'anonymous-cube/README.md','anonymous-cube/checks.json',t('Button checks','按键核对'));
  if(id==='go2-lidar')return row(t('Go2 · LiDAR navigation','Go2 · 激光雷达避障'),
    t('The planner casts 1,713 rays per scan at 10 Hz, filters out ground returns and scores candidate directions. The gait controller runs at 500 Hz.',
      '规划器每秒扫描十次，每次发射 1,713 条射线，滤掉地面回波后给候选方向打分。步态控制器以 500 Hz 运行。'),
    t('Across 220 starts the WebAssembly and native macOS runs agreed on every pass and failure. Both passed 211/220, as in the published log. Six individual outcomes differed from that log.',
      '在 220 个开局上，WebAssembly 与 macOS 原生版本的逐局成败全部一致。两者和作者记录均通过 211/220，但有 6 局的成败与作者记录不同。'),
    'go2-lidar/README.md','go2-lidar/results.csv',t('Per-course results','逐场景结果'));
  if(id==='rulf-go2')return row(t('Go2 · Two pushes','Go2 · 两次侧推'),
    t('At 3.132 s, the 546 mrad/s cutoff keeps a lift in A and skips it in B. Both pass. A later correction gets C to 681 mm, but its recovery tilt reaches 243 mrad against a limit of 200.',
      '3.132 秒时，546 毫弧度每秒的阈值让 A 抬腿、B 保持，两者均通过。C 在延后纠偏后走了 681 毫米，恢复倾角却达到 243 毫弧度，超过 200 的上限。'),
    t('Chrome and native MuJoCo agreed on all 7,701 simulation verdicts. Three runs differed by 1 mm in travel and three by 1 mm/s in stopping speed. All trajectory hashes differed across platforms.',
      '7,701 次仿真中，Chrome 与原生 MuJoCo 的判定全部一致。三次行程相差 1 毫米，另三次停止速度相差 1 毫米每秒。两个平台的浮点轨迹摘要均有差异。'),
    'rulf-go2/README.md','rulf-go2/browser.json');
  if(id==='go2-hits')return row(t('Go2 · Three hits','Go2 · 三次侧撞'),
    t('The published C++ policy passed 1,998 of 2,000 simulated trials. Chrome matched the native decision and reason on every seed. The two failures exceeded the tilt limit and missed the finish gate.',
      '原版 C++ 在 2,000 局仿真中通过 1,998 局。Chrome 逐局复现原生判定和原因，两次失败分别是倾角超限和偏出终点。'),
    t('Original and instrumented WebAssembly produced identical torques and controller state on 8,419,383 ticks. Native and browser trajectories differ slightly. No physical robot was tested.',
      '原版与跟踪版 WebAssembly 在 8,419,383 轮控制中的力矩和程序状态完全相同。浏览器和原生仿真轨迹有微小差异。未做真机测试。'),
    'go2-hits/README.md','go2-hits/browser.json');
  if(id==='zou4')return row(t('Go2 · Rise, walk and stop','Go2 · 起身、行走和停稳'),
    t('Gerald reports 1,000/1,000 passes on the main exam and 229/300 on the slip test. Both use simulation. There are no reported hardware trials.',
      'Gerald 自建的仿真考场中，主卷通过 1,000/1,000，打滑卷通过 229/300。作者未报告真机试验。'),
    t('Across 40 selected runs in eight tests, Chrome and native Python agreed on every verdict and failure list. Five had small score differences. Open Score to compare a fresh run with the published seed.',
      '从八种测验选取 40 局，Chrome 与原生 Python 的判定和失败原因逐局相同，5 局有小幅计分数值差异。打开「判分」可对照本次运行和作者的原始记录。'),
    'go2/gerald/README.md','go2/gerald/browser.json');
  if(id==='go2')return row(t('Go2 · Walk 2 m and hold','Go2 · 走两米后站稳'),
    t('V2 times the gait and passes 24 of 100 main trials. V3 steers using the base pose and passes all 100. In a different set of 100 trials with a +15 cm X bias, V3 fails every time. V4 subtracts its first reading and passes all 100. Both fail every time under +2.5 cm/s drift.',
      '主测 100 局中，定时步态 V2 通过 24 局，根据位姿转向的 V3 全过。另 100 个开局里，给 X 加 15 厘米固定偏差，V3 全败，扣除首帧读数的 V4 全过。每秒漂移 2.5 厘米时两者都全败。'),
    t('Native MuJoCo 4.2.0 reproduced the published state and torque digests for 1,490 runs and 80 development runs. Chrome agreed on every verdict and failure reason. Floating-point differences changed the trajectory digests. In 27 Chrome runs, tracing preserved the full digest.',
      '原生 MuJoCo 4.2.0 复现了 1,490 局及 80 局开发测试的全部状态与力矩摘要。Chrome 逐局成败与失败原因相同，浮点差异使跨端轨迹摘要不同。Chrome 内 27 局对照中，逐行跟踪前后的轨迹摘要完全一致。'),
    'go2/README.md','go2/browser.json');
  if(id==='eight-arms')return row(t('Eight Arms · MuJoCo 3.3.4','八臂协作 · MuJoCo 3.3.4'),
    t('Native Python and Chrome agreed on all 14,584 control endpoints across 50 saved plans. On the ten benchmark cells both plans held 400 of 400 targets and returned home. The full plan averaged 8.36 s of motion and the short plan 13.43 s.',
      '原生 Python 与 Chrome 在 50 份存档计划的 14,584 个控制端点完全一致。十个基准工位上，两版都完成了 400/400 个目标并归位。完整版和短版的平均运动耗时分别为 8.36 和 13.43 秒。'),
    t('Solve one reruns a single IK and straight route test. The parallel planner is offline. The authors report 10/10 cuArms paths clear under a sphere check. Our mesh check found contact in 8/10 paths over 138,944 millisecond samples. The two tests use different geometry.',
      '“单点求解”在线重算单臂逆解和直线路径。并行规划器离线运行。原作者报告，球体检测下 cuArms 的 10/10 条路径无碰撞。我们按网格口径逐毫秒复核 138,944 个采样点，在 8/10 条路径中发现接触。两者使用的几何模型不同。'),
    'eight-arms/README.md','eight-arms/results.csv');
  if(id==='baxter')return row(t('Baxter · 14-joint path planning','Baxter · 十四关节路径规划'),
    t('The browser recovered the 16 poses in the shelf example within 0.00000066 rad per joint. Native C++ and Chrome solved the same 1,468 of 1,470 valid MotionBenchMaker starts.',
      '浏览器重新算出演示货架的 16 个姿态，每个关节与发布值最多相差 0.00000066 弧度。MotionBenchMaker 的 1,470 个有效开局里，原生 C++ 与 Chrome 解决了相同的 1,468 个。'),
    t('The inspector checks the returned path using the VAMP collision model. On medium case 594 the two builds found different valid paths. Motion is geometric, with eight seconds of display time.',
      '页面用 VAMP 碰撞模型另行复查返回路径。中等难度第 594 题，两端找到的有效路径不同。画面按八秒插值展示几何路径。'),
    'baxter/README.md','baxter/results.csv');
  if(id==='g1-tennis')return row(t('G1 tennis · MuJoCo 3.6.0','G1 网球 · MuJoCo 3.6.0'),
    t('Compact self-play on the same 50 seeds. Native and Chrome both reached 59 valid returns. The medians were 5.5 and 6. On seed 5009 the native run scored 59 and Chrome scored 4.',
      '紧凑版双机对打在同一组 50 个开局上测试。原生和 Chrome 最高都回了 59 球，中位数分别为 5.5 和 6。种子 5009 在原生环境回了 59 球，在 Chrome 回了 4 球。'),
    t('One return counts on the first in-bounds landing within 1.5 m of the target in self-play. The eight-serve test uses 2.5 m and can project a ball still in flight. The Compare panel separates stored results from your live run.',
      '双机每次回球要在界内首次落地，且距目标不超过 1.5 米。八球测试的半径为 2.5 米，裁判可对仍在飞行的回球推演落点。对照面板分列记录值和本机这次实跑值。'),
    'g1-tennis/README.md','g1-tennis/compare.csv');
  if(id==='g1trail')return row(t('G1 · Mountain ride · MuJoCo 4.2.0','G1 · 山路骑行 · MuJoCo 4.2.0'),
    t('The browser recomputes 29 motor torques at 500 Hz. Across 200 courses and two signal tests, all 34,365,151 pose samples matched the original C++ rider compiled to WebAssembly. The original Python judge scored those runs separately.',
      '浏览器以 500 Hz 实时重算 29 路力矩。200 条路线与两次信号测试的 34,365,151 份位姿都与编译到 WebAssembly 的原版 C++ 骑手一致。原版 Python 评测器单独对这些运行评分。'),
    t('Standard and stress results were 95/100 and 92/100 here. The author reported 89/100 and 96/100. Individual verdicts differed on 24 routes. At Light A/B the first differing pose came at 48.443 s.',
      '标准组和压力组分别通过 95/100、92/100，作者记录为 89/100、96/100。有 24 条路线的判定不同。信号对照中位姿首次不同的时刻为 48.443 秒。'),
    'g1trail/README.md','g1trail/checks.csv',t('Per-course results','逐路线结果'));
  if(id==='g1bike')return row(t('G1 cycling · MuJoCo 3.16.0','G1 骑行 · MuJoCo 3.16.0'),
    t('15 Python riders × 28 conditions. Native Python matched all 420 published results. Chrome matched 415 finish flags and 378 stop times.',
      '15 套 Python 骑行程序各测 28 种条件。原生 Python 复核与作者 420 局记录一致。Chrome 有 415 局是否完赛一致，378 局结束时刻一致。'),
    t('All five verdict changes involve pedalling. Each run advances in simulation time. A post strike alone does not end the ride.',
      '5 局成败差异都发生在脚踏组。仿真按模拟时间推进，碰杆单独记录，仍可继续骑行。'),
    'g1bike/README.md','g1bike/compare.csv');
  if(id==='g1-wbc')return row(t('Code as WBC · G1 hardware log','Code as WBC · G1 真机日志'),
    t('The native controller recomputed 15 leg and waist targets at each of 22,217 ticks. All targets matched the 444.32-second recording. The browser runs the controller on the same recorded inputs.',
      '原生控制器逐拍重算双腿与腰部的 15 个目标角，全部 22,217 拍都与 444.32 秒的真机日志一致。浏览器使用同一组记录输入运行控制器。'),
    t('The recording fixes the sensor readings. The tether caught the G1 during the second disturbance, so matching the commands cannot establish unaided recovery.',
      '传感器读数来自固定日志。第二次受扰时保护绳兜住了 G1，指令一致无法证明它能自行恢复。'),
    'g1-wbc/README.md','g1-wbc/stats.json',t('Native results','原生复测结果'));
  if(id==='pace17')return row(t('G1 · Pace24 and Pace17 · MuJoCo 3.16.0','G1 · Pace24 与 Pace17 · MuJoCo 3.16.0'),
    t('Eight lanes, four seeds and four conditions per controller. At 1 m/s, Pace24 crossed the line in 127/128 native and 126/128 Chrome runs. Pace17 crossed in 125/128 and 123/128. These lanes differ from the Isaac Lab study.',
      '每版在 8 条赛道上各测 4 个种子和 4 种扰动条件，目标速度为 1 米每秒。Pace24 在原生和 Chrome 分别过线 127/128、126/128 局。Pace17 分别过线 125/128、123/128 局。这里与文章的 Isaac Lab 场地不同。'),
    t('With 184,455 identical inputs, motor orders differed by less than 6.57 × 10⁻⁹. One Pace17 debug value diverged. Independent walks agreed on 253/256 outcomes. All three differences were on the obstacle lane.',
      '重送相同的 184,455 组输入，电机指令最大差小于 6.57 × 10⁻⁹。Pace17 有一个调试字段出现偏差。独立闭环的终局一致率为 253/256，3 处差异均在障碍物赛道。'),
    'pace/README.md','pace/trials.csv');
  if(id==='g1nav')return row(t('G1 navigation · MuJoCo 3.13.0','G1 自主导航 · MuJoCo 3.13.0'),
    t('The planner reads the map. The tracker receives odometry, joint and inertial readings and a range scan every 15 ticks. Only the four 5 ms steps in Plant.step move the scored robot.',
      '规划器使用地图。跟踪器接收里程计、关节和惯性读数，每 15 拍测距。只有 Plant.step 内的四个 5 毫秒步推进被评测的机器人。'),
    t('With both sensors and a 0.9 m/s request, native Python and Chrome passed 78/78 starts. Arrival times matched on 76. Chrome ran 67,663 ticks and 270,652 physical steps. Enabling the trace preserved every recorded state and command. The author’s V12 benchmark uses different courses.',
      '双传感器、期望速度 0.9 米每秒时，原生 Python 和 Chrome 均通过 78/78 个开局，76 局用时一致。Chrome 运行了 67,663 拍、270,652 个物理步。开关追踪，记录的状态与指令逐项一致。作者的 V12 榜单使用另外的场地。'),
    'g1nav/README.md','g1nav/trials.csv');
  if(id==='olympics')return row(t('Did the faster runner finish?', '跑得更快，还能跑完吗？'),
    t('Across 32 held-out starts, A436 finished 32 and C321 finished 30. The browser reproduced both C321 failures, leaving the lane and a knee hitting the track. Finish times differed by up to 37 ms for A436 and 60 ms for C321.',
      '在 32 个保留开局上，A436 全部完赛，C321 完赛 30 次。浏览器复现了 C321 的两次失败，分别是跑出赛道和膝盖触地。完赛时间最大偏差分别为 37 和 60 毫秒。'),
    t('The default start comes from development. Across all 66 runs, native Python evaluated on the same observations matched 1,520,996 joint targets within 2.23 × 10⁻¹⁶ rad.',
      '默认开局取自开发集。共 66 次跑步，原生 Python 读取相同观测，1,520,996 个目标角与浏览器的差距均低于 2.23 × 10⁻¹⁶ 弧度。'),
    'olympics/README.md','olympics/verified.json');
  if(id==='code-general-tracking')return row(t('G1 · Three squats in eight seconds','G1 · 八秒深蹲三次'),
    t('Across 400 steps, tracing preserved every pose, velocity and motor target in Chrome. The largest error on any pelvis axis was 1.06 mm in Chrome and 1.34 mm with the author’s native build.',
      '在 Chrome 中开关跟踪，400 步的位姿、速度和目标角完全一致。骨盆单轴最大误差在 Chrome 中为 1.06 毫米，按作者给定配置原生编译为 1.34 毫米。'),
    t('The feet start at the contact threshold. The largest command difference was 0.0965 rad, falling below 0.000006 rad with strict native floating point. This is the built-in C world. In our extra side test, the peak reached 27.87 mm and the final error fell to 1.75 mm.',
      '起步时脚底恰在接触阈值上。最大指令差为 0.0965 弧度，原生端改用严格浮点编译后低于 0.000006 弧度。使用作者内置 C 环境，另加侧向扰动后，峰值达到 27.87 毫米，结束时降至 1.75 毫米。'),
    'code-general-tracking/README.md','code-general-tracking/verified.json');
  if(id==='boneseed')return row(t('G1 · 6 seconds of motion tracking','G1 · 6 秒参考动作跟踪'),
    t('Chrome completed 300 control ticks and 1,200 MuJoCo steps. All 228,900 inputs and 8,700 motor targets matched native Python and C to within 10⁻⁹. Joint RMS error against the reference was 0.01689 rad. The largest pelvis height error was 50.50 mm.',
      'Chrome 完成了 300 次控制和 1,200 个 MuJoCo 物理步。全部 228,900 个输入与 8,700 个电机目标同原生 Python 和 C 的最大差小于 10⁻⁹。对参考动作的关节角均方根误差为 0.01689 弧度，骨盆最大高度差为 50.50 毫米。'),
    t('The original C policy and MuJoCo 3.5.0 run in WebAssembly. We ported the Python wrapper to JavaScript and traced selected C statements. This example uses generated targets. The 95.75% completion rate is the author’s result on a separate motion set available during tuning.',
      '原始 C 策略和 MuJoCo 3.5.0 编译为 WebAssembly，外层 Python 输入处理由 JavaScript 对应实现。页面记录选定 C 语句的真实执行过程。此处的目标动作由程序生成。95.75% 是作者在另一套调参期间也可使用的动作集上报告的完成率。'),
    'boneseed/README.md','boneseed/report.json');
  if(id==='g1world')return row(t('G1 · Cup and carton · MuJoCo 3.3.2','G1 · 放杯与搬箱 · MuJoCo 3.3.2'),
    t('The 0, 12 and 10 mm cup settings share eight starts. The frozen 10 mm rule also ran on four new starts. Compare support at release and the peak sampled load.',
      '放杯的 0、12、10 毫米三版共用八个开局。冻结的 10 毫米版还在四个新位置验收。可核对离手支撑和采样峰值。'),
    t('The separate carton controller reads the wrists. Fifty-two runs pair six pilot and twenty further starts. See the individual comparisons for browser differences.',
      '搬箱独立使用腕部反馈。试验六组、追加二十组，两版共 52 局。逐例表列出浏览器差异。'),
    'g1world/README.md','g1world/compare.csv');
  if(id==='g1-dishes')return row(t('G1 · 19 dishes · MuJoCo 3.3.1','G1 洗碗 · 19 只盘子 · MuJoCo 3.3.1'),
    t('22,008 live motor updates. The author placed 19 centres in the rear bin, native MuJoCo placed 18 and Chrome placed 14. First pinch and release agree at ticks 771 and 864.',
      '实际执行 22,008 拍。以末态盘心判定，作者 19 只、本机原生 18 只、Chrome 14 只落入后槽。三方首盘夹起和离手均为第 771 和 864 拍。'),
    t('The browser measured 16 releases. Six dishes touched the robot or sponge again. Rinse water and foam rendering are separate. Each intervention lasts 1,201 ticks.',
      '浏览器测得 16 只离手，其中 6 只再次触碰机器人或海绵。水流与可变形泡沫另行渲染。每种首盘干预只跑 1,201 拍。'),
    'dishes/README.md','dishes/compare.csv');
  if(id==='g1-snowboard')return row(t('G1 snowboard · MuJoCo 3.15.0','G1 单板滑雪 · MuJoCo 3.15.0'),
    t('All 14 nominal settings passed on native Python and the web engine. At 38° the fixed double frontflip crashes. Supplying the true slope to the linear interpolator before launch changes the landing and passes.',
      '原生 Python 与网页求解器都通过 14 项标准配置。坡度调至 38° 时，固定参数的双前翻摔倒。起跑前给定真实坡度，线性插值版改变落地姿态并通过。'),
    t('All 5,166 code locations and times matched across 18 trials. After the crash, final heading, peak body force (7953.4 vs 12713.2 N) and distance differ. Nominal scores describe a particular hill and starting speed. In the author’s 48 paired examples at 16 m/s, fixed passed 16 and linear passed 34.',
      '18 局共 5,166 个代码停点一一对应。摔倒后，终点朝向、身体接触力峰值（7953.4 与 12713.2 牛）和滑出距离出现分歧。标准成绩只代表指定的坡度与初速度。作者另测 16 米/秒下的 48 组配对样例，固定版通过 16 组，插值版通过 34 组。'),
    'g1-snowboard/README.md','g1-snowboard/results.json');
  if(id==='so101')return row(t('SO-101 · Two cameras and contact','SO-101 · 双相机与接触'),
    t('The published simulation code and its Chrome run both passed 40/40 slot swaps and 24/24 two-ring stacks under the default settings.',
      '同一份原作仿真程序按默认配置分别在原生环境和 Chrome 运行，各通过 40/40 次换位和 24/24 组双环套柱。'),
    t('The same seeds can produce different trajectories. With only 0.15 mm of clearance per side, native passed 26/33 attempts and Chrome passed 33/37. A failed first swap can stop the group. Hardware results are separate.',
      '同一种子也可能走出不同轨迹。将单侧间隙缩至 0.15 毫米后，原生通过 26/33 次，Chrome 通过 33/37 次。首轮失败可能提前终止一组，两端尝试数因而不同。真机报告另列。'),
    'so101/README.md','so101/checks.json',t('Paired runs','逐组对照'));
  if(id==='bimanual-hl')return row(t('Metal + PiPER · Open the lid','Metal + PiPER · 双臂开盖'),
    t('r13 passed 21/22 golden and 14/16 development starts natively. Chrome measured 21/22 and 13/16. r12 and v1 run on the same starts. v1 can fail on a missing calibration field.',
      'r13 原生通过 21/22 个回归开局和 14/16 个开发开局，Chrome 通过 21/22 和 13/16。r12 和 v1 从相同开局实跑，v1 可能触发缺少标定字段的原始异常。'),
    t('A separate read-only check reproduced all 65 r12 command digests from the Trial 14 log. It did not repeat the physical experiment.',
      '另用实机记录 14 的原照片和测量值重新计算 r12 动作，65 条指令的摘要全部吻合。未重做真机实验。'),
    'bimanual-hl/README.md','bimanual-hl/pairs-413.csv',t('Paired runs','逐局对照'));
  if(id==='libero-67kb')return row('LIBERO · Panda',
    t('Cream cheese, 20 starts and four push conditions. Python and Chrome agreed on 160/160 verdicts. Live vision passed 80/80. Frame 0 passed 20/20 without pushes and 0/60 with them.',
      '奶酪入篮，20 个开局、四种扰动条件。原生与浏览器逐局判定 160/160 一致。实时视觉通过 80/80，冻结首帧时无扰动通过 20/20，有扰动通过 0/60。'),
    t('156/160 phase schedules matched. Live commands differ. On the author’s recorded inputs all 1,519 recomputed components matched between these two runs.',
      '阶段时刻 156/160 一致，闭环连续指令存在差异。另用作者记录的同一组输入，两端重算的 1,519 个动作分量逐值相同。'),
    'libero67/README.md','libero67/pairs.csv',t('Paired runs','逐局对照'));
  if(id==='novak-jepa'&&new URLSearchParams(location.search).get('foam')==='pa')return row(t('SO-101 · P+A V9','SO-101 · P+A V9'),
    t('The author and our native rerun each passed 19/20, failing on 116. Chrome passed 19/20 but missed A in its camera check on 109. On 116 it recovered after two extra attempts. With identical inputs the planners agreed on all 123 decisions.',
      '作者与本地原生复测均通过 19/20，116 失败。Chrome 实时取景通过 19/20，109 视觉漏检 A，116 多尝试两次后通过。固定输入时，两端 123 次规划结果全部一致。'),
    t('Six starts also appear in regression tests. Simulation checks five readings over 1.6 s, including independent body poses. Novak reports 9/10 hardware trials under the V9 thresholds, or 7/10 on the same saved readings with earlier thresholds.',
      '六个开局也用于回归测试。仿真在 1.6 秒内检查五组读数，另含独立的刚体位姿验收。作者报告真机按 V9 容差通过 9/10，将相同读数按早期容差复判为 7/10。'),
    'novak-pa/README.md','../docs/lab/novakfoam/pa/pairs.json',t('20 paired runs','20 局对照'));
  if(id==='novak-jepa')return row(t('SO-101 · Four foam letters','SO-101 · 四个泡棉字母'),
    t('The published simulation and our native run passed 17/20. Chrome passed 16/20 with a live WebGL camera. Verdicts differed on seeds 101, 103 and 116. The separate hardware log contains two trials, one successful.',
      '公开仿真和原生复测均通过 17/20。Chrome 实时取景通过 16/20，种子 101、103、116 判定不同。另有两次真机记录，一次通过。'),
    t('With identical photographs and OpenCV 4.11, Python and Chrome matched all 331 decisions and 2,808 six-axis targets to within 9 × 10⁻¹⁶ rad. The original native check used OpenCV 5.1. Full simulations can also differ in rendering and contacts.',
      '相同照片和 OpenCV 4.11 下，两端 331 次决策一致，2,808 组六轴目标的最大角差小于 9 × 10⁻¹⁶ 弧度。复核作者记录时用的是 OpenCV 5.1。完整仿真还会受渲染与接触计算影响。'),
    'novakfoam/README.md','../docs/lab/novakfoam/pairs.json',t('20 paired runs','20 局对照'));
  if(id==='novak101')return row(t('SO-101 · The missing gap','SO-101 · 碰撞体里的空槽'),
    t('Native Python and Chrome agree on 180/180 verdicts. With the initial policy, a solid proxy passed 40/40 unrotated trials. Replacing that proxy with two lugs gave 0/40. The final policy passed all 45 two-lug trials, including five half-turns.',
      '原生 Python 与 Chrome 的 180 局判定一致。初版策略在单块模型上通过 40/40 个正向开局，换成双耳后通过 0/40。末版策略在双耳上通过 45/45 局，含 5 个反向开局。'),
    t('Each run starts from two native RGB images. Both releases and two crossed tests run the actual grasp and placement in MuJoCo. The largest part coordinate difference was 0.039 mm or less. Both hardware attempts reported before the final update failed.',
      '每局读取两幅原生 RGB 图。两版原程序和两个交叉组合都在 MuJoCo 中实际抓放。零件坐标分量的最大差异小于 0.039 毫米。作者在最后修改前报告的两次真机尝试均失败。'),
    'novak101/README.md','novak101/checks.json',t('180 runs','180 局对照'));
  if(id==='ruhl')return row(t('RUHL · Synthetic conveyor regression','RUHL · 传送带合成输入回归测试'),
    t('Native Python and Chrome passed 16 parameterized tests with identical RGB inputs and 785 issued joint commands in the same order. The largest tool-center coordinate difference was below 0.000082 mm.',
      '本机 Python 与 Chrome 都通过了 16 个参数化用例。RGB 输入完全一致，785 条关节指令的顺序相同，工具中心坐标的最大差异小于 0.000082 mm。'),
    t('The author’s tests control the images and some aperture readings. These checks cover perception, timing and commanded poses. They do not simulate grasp forces or reproduce an Isaac Sim success rate.',
      '原用例生成画面并指定部分夹具开口反馈。这里核对视觉、时序和指令位姿，没有模拟抓取力，也未复测 Isaac Sim 成功率。'),
    'ruhl/README.md','ruhl/checks.json',t('Per-test differences','逐用例差异'));
  if(id==='hl879')return row(t('Jason Wen · HL879 · Point clouds','Jason Wen · HL879 · 点云'),
    t('HL879 passed 71,970 of 72,000 native trials. We matched the published failures in all 40 groups. Unrounded action digests differed in every group. The environment checks gripper geometry. The arm meshes only illustrate motion.',
      '原生 HL879 在 72,000 局中通过 71,970 局。40 组的失败编号和原因均与作者记录相同，未舍入动作日志的摘要均不同。环境检查夹爪几何条件，机械臂外观只用来展示运动。'),
    t('Across five programs and 8,308 browser checks, verdicts, camera reads and gripper choices matched Python. The largest numeric action difference was below 2 × 10⁻¹³. Among these checks are 7,500 trials with a common seed set and ±0.4 mm of extra height noise.',
      '五版程序共核对 8,308 局，和 Python 的成败、观测次数、夹爪选择一致。动作参数最大差异小于 2 × 10⁻¹³。其中 7,500 局使用共同种子并给高度叠加 ±0.4 毫米噪声。'),
    'hl879/README.md','hl879/cells.csv',t('Per-condition results','各条件结果'));
  if(id==='retry')return row('EXP-002 · Marc Puig · MuJoCo 4.2',
    t('Five rules share 100 starts under two visibility conditions. The first pick delivered 42 blocks. All five rules delivered the other 58 on retry. The judge requires all eight corners to stay inside the bin for 500 ticks.',
      '5 条规则共用 100 个开局，每局测试两种可见性。首次送达 42 个方块，5 条规则都在重试时送达余下的 58 个。八个角必须在箱内连续停留 500 拍才能达标。'),
    t('With a clear view, B reported completion too early on 58 starts. Adding one second eliminated all 58 early reports. With partial views B still asked for help 43 times. The simpler Delayed rule passed all 100 in each view. This follow-up uses seeded synthetic sensors and no live model.',
      '视野清晰时 B 有 58 局过早宣告完成，多等 1 秒就消除了这 58 次误报。交替遮挡下 B 仍有 43 次求助。更简单的延时确认规则在两种条件下都通过了 100 局。此后续实验用固定种子的合成读数，全程无需在线模型。'),
    'retry/README.md','retry/trials.csv');
  if(id==='pushjepa')return row(t('Runze Lv · Wrist depth','Runze Lv · 腕部深度相机'),
    t('The author reports 50/50 layouts with staging, 49/50 without it and 20/20 under dynamics and pose perturbations.',
      '作者报告中间点策略通过 50/50，取消中间点后为 49/50，扰动物理参数和测量位姿时通过 20/20。'),
    t('On 12 selected conditions, native and Chrome each passed ten and failed both raw-noise starts. For 30000 a plane fit restored success in 12 pushes. On 10037 both passed direct in 25 pushes. The author recorded an off-board failure at 64. Depth rasterization and floating-point tables differ across platforms.',
      '抽查 12 种条件，原生和 Chrome 都通过 10 项，两个未校正的噪声开局均失败。30000 校正后 12 推通过。10037 直推时，两端均为 25 推通过，作者记录则在第 64 推越界。不同平台的深度栅格化和浮点预测表存在差异。'),
    'pushjepa/README.md','pushjepa/checks.json');
  if(id==='word-switch')return row(t('Angrycain · Word switch','Angrycain · 中途改词'),
    t('The release pairs 400 seeds across six conditions and four policies. The final version scored 400/400 on a change of word, 400/400 with tilted tiles and 321/400 under combined stress.',
      '原作让四版程序在六种条件下共用 400 个种子。最终版中途改词与大角度摆牌各通过 400/400，组合压力测试通过 321/400。'),
    t('The local check compares 11 episodes in native Python and Chrome, including the failure on seed 799949705. The picture shown as RGB is the synthetic observation. The movable 3D view uses the simulation state.',
      '本站抽查原生 Python 与 Chrome 的 11 局对照，包含种子 799949705 的失败。RGB 视图显示程序实际收到的合成图，立体视图按仿真状态绘制。'),
    'word-switch/README.md','word-switch/results.json');
  if(id==='jepa1827'&&(revision==='adapt'||/^(table|all)-/.test(layout)))return row('geraldpeng6 · 2,880 / 2,974 B · PiPER',
    t('Gerald’s 1,000 table colors gave 219 passes with Masked and 1,000 with Adapt. On a second plan with new walls, arm colors and lighting, Adapt passed 998 of 1,000.',
      '作者的 1,000 个换桌面开局中，遮角版通过 219 个，换色版全部通过。另一组同时更换桌面、墙面、双臂配色与灯光，换色版通过 998 / 1,000。'),
    t('Native and Chrome matched all 2,000 Adapt verdicts. Masked passed 220 in native Python and 218 in Chrome, with 8 different verdicts. Try Room #299 and #570 to see the yellow A disappear at different filters.',
      '换色版的 2,000 局，原生与 Chrome 逐局成败一致。遮角版在原生通过 220 局，在 Chrome 通过 218 局，8 局判定不同。试试室 #299 和 #570，观察黄 A 在哪一步消失。'),
    'gerald/LOOKS.md','gerald/look-results.csv');
  if(id==='jepa1827'&&(task==='airpods_insertion'||revision==='masked'))return row('geraldpeng6 · 2,862 / 2,880 B · PiPER',
    t('On the same 200 white-arm earbud starts, Robust passed 24 in native Python and 6 in Chrome. Masked passed all 200 in both. Try #2 A and open Wrist mask after the grasp.',
      '同一批 200 个白色机械臂耳机入盒开局，Robust 在原生 Python 通过 24 个，在 Chrome 通过 6 个。遮角版两端均通过 200 个。试试 #2 A，抓取后打开「腕部掩码」。'),
    t('Plans A and B each add 100 starts per task. Camera pixels can vary between renderers. These figures cover the simulated earbud task only.',
      'A、B 组各增加每项 100 个开局。渲染器会影响相机像素，以上数字只对应耳机入盒仿真。'),
    'gerald/README.md#the-gripper-in-the-picture','gerald/arm-results.csv');
  if(id==='jepa1827')return row('geraldpeng6 · 1,827 / 2,862 / 2,880 / 2,974 B · PiPER',
    t('Three 320 × 240 cameras supply RGB. Each program infers the task. Three main plans supply 7,500 starts and two color plans add 1,000. Try Adapt on 2,000 further starts with new table colors.',
      '输入来自三台 320 × 240 的 RGB 相机。四份程序都自行判断任务。主测试有 7,500 个开局，涂装测试另有 1,000 个。换色版可试另外 2,000 个开局。'),
    t('Chrome and native Python agreed on 40/40 Small and Robust samples with the original coating. Both passed Robust start 757 where the author recorded a miss. The two wide ranges with Small are extra tests. Camera frames and trajectories can differ.',
      '原涂装下抽测 Small 和 Robust 共 40 组，Chrome 与原生 Python 的成败一致。第 757 局 Robust 两端都通过，作者记录为失败。Small 的两个扩展范围为额外测试。相机画面和轨迹会有差异。'),
    'gerald/README.md','gerald/results.csv');
  if(id==='giuliano')return row('Giuliano · 4,057 B · MuJoCo 3.3.7',
    t('Chrome and native Python each passed all 5,000 published starts. Every verdict and stopping time matched the author’s record, including 1,000 recovery trials with 1,476 pushes.',
      'Chrome 和原生 Python 均通过全部 5,000 个公开开局。逐局判定和结束步数与作者一致，其中 1,000 局恢复任务共含 1,476 次推扰。'),
    t('The arms see overhead RGB in controlled lighting. Chrome matched 16,008 of 16,222 published images exactly. Only 219 robot command sequences matched byte for byte.',
      '仿真双臂只读取固定光照下的俯视 RGB。浏览器有 16,008 / 16,222 帧图像与作者逐字节相同。整局机器人指令逐字节相同的有 219 局。'),
    'giuliano/README.md','giuliano/holdout.csv');
  if(id==='jepa4plus1'&&['state','first','aoi'].includes(revision))return row('PzMNo1 · 4,391 B RGB · 1,449 B '+t('state','状态')+' · MuJoCo 4.2.0',
    t('Chrome and native Python matched all 851 published outcomes. The state policy passed 720 starts. The vision policy passed 125 starts and three fixed disturbances. Reading only the first frame failed all three disturbances.',
      'Chrome 和原生 Python 的 851 个判定均与作者一致。状态版通过 720 局。视觉版通过 125 局和 3 个指定扰动。只看首帧时，3 个扰动均失败。'),
    t('On cube 73 both runs turn the face 90.527° in Chrome. The fingers on both sides carry load for 650 steps with rescans and zero without. The minimum is 540. The overhead view hides the arms. These three tests share one seed.',
      '浏览器里，魔方第 73 局两次都转了 90.527°。重看时双爪同时受力 650 步，只看首帧为 0 步，门槛是 540 步。俯视相机隐藏了双臂。三次扰动均用同一个种子。'),
    'pz3/README.md','pz3/results.csv');
  if(id==='jepa4plus1')return row('PzMNo1 · 23,423 B · MuJoCo 4.2.0',
    t('The two published tests used different starting positions. Chrome and native Python matched all 1,000 published verdicts and stopping times. Version 1 passed 499/500 and version 2 passed 500/500.',
      '两版公开测试使用不同起点。Chrome 和原生 Python 的 1,000 组判定和终止时刻均与作者一致。第一版通过 499/500，第二版通过 500/500。'),
    t('On the first set’s cube #57, version 1 registered 288 steps with both grippers under load in Chrome and 287 in native MuJoCo. The test needs 540. Version 2 held for 700 in both. The cube pose is fixed, while the initial wrist angles depend on the program.',
      '第 1 组魔方第 57 局，初版双爪同时受力在 Chrome 累计 288 步，原生为 287 步。要求至少 540 步。新版在两端都达到 700 步。这组对照固定魔方位姿，两版各自设置手腕初始角度。'),
    'jepa4plus1/README.md','jepa4plus1/results.csv');
  if(id==='tiny-hl')return row(t('TinyHL · Earbud repair','TinyHL · 耳机入盒修复'),
    t('Start 21 adds an 8 ms delay. Switch from the frozen repair to V3 to see where the gripper hits the case. The viewer runs the released policies. It skips the diagnosis and repair search.',
      '开局 21 加入 8 毫秒延迟。把冻结版切回 V3，可看到夹爪在哪里碰到盒子。网页运行已发布的策略，未执行故障诊断和补丁搜索。'),
    t('The browser and native MuJoCo agreed on 22/22 sampled outcomes and end times. All verdicts agreed with the author, including five failures. Two delayed trials ended 0.008 s and 1.06 s apart from the published times.',
      '网页与原生 MuJoCo 抽测 22/22 局，结论与结束时间逐局一致。判定均与作者相同，包含 5 次失败。两局延迟测试的结束时间与发布记录分别相差 0.008 秒和 1.06 秒。'),
    'tiny-hl/README.md','tiny-hl/checks.json');
  if(id==='five3887')return row(t('Five Tasks, No Demos · 3,887 B','五个任务，零示教 · 3,887 字节'),
    t('The Python controller reads object poses and controls both arms. Choose one of five tasks and compare a regular start with an extra 5 mm displacement.',
      'Python 控制器读取物体位姿并控制双臂。可以在五个任务中选择一个，对比常规开局与额外偏移 5 毫米的开局。'),
    t('We verified the 20,000 starts against the published MuJoCo 4.2 records. In 12 runs of the browser engine every outcome and finish time matched. Ten runs matched every field. The two cube trials differed by up to 0.010 mm, 0.081° and four steps with both grippers engaged.',
      '对照作者的 MuJoCo 4.2 记录核对了 20,000 个开局。用浏览器仿真引擎复跑 12 局，结果和结束时间全部一致。10 局各字段完全一致，两局魔方最大差异为 0.010 毫米、0.081° 和 4 个双爪接触步。'),
    'five3887/README.md','five3887/checks.json');
  if(id==='five4564')return row('Five tasks · MuJoCo 4.2.0',
    t('The 4,564 B controller reads joint state and simulated object poses. Chrome and native Python matched all 1,000 published verdicts. Each passed 500 normal and 499 of 500 shifted starts. The two groups use different seeds.',
      '4,564 字节程序读取关节状态和仿真物体位姿。Chrome 和原生 Python 的 1,000 次判定都与作者一致。常规组均通过 500 次，平移组均通过 499/500 次。两组使用不同种子。'),
    t('On 13 starts, all 141,858 commands agreed within 10⁻¹³ on identical inputs. In shifted marker #13, R7 touched marker 1 at 17.748 s in Chrome. The release stopped at 17.718 s and the native run at 17.744 s.',
      '13 个开局中，同一观测下的 141,858 条指令各分量偏差均小于 10⁻¹³。平移组插笔 #13，Chrome 中右指 R7 在 17.748 秒碰到第一支笔。作者记录和原生运行分别在 17.718、17.744 秒结束。'),
    'five4564/README.md','five4564/checks.json');
  if(id==='camera4999')return row('Camera-only Arms · MuJoCo 4.2.0',
    t('The 4,999 B Python program picks a routine from a noisy overhead RGB frame. It also measures finger separation when handling letters. It gets no task label, object pose or flick alert.',
      '4,999 字节的 Python 程序用带噪的俯视 RGB 图像选择动作。搬运字母时，它还会读取两指间距。程序不会收到任务名、物体位姿或拨动提醒。'),
    t('All five tasks passed in native MuJoCo and Chrome at seed 500. With flicks at seed 601 both timed out. Native MuJoCo timed out with flicks at 593 and earbuds at 817. Chrome finished in 97.18 s and 37.46 s respectively. WebGL camera pixels and physics can differ.',
      '种子 500 下，原生 MuJoCo 和 Chrome 都通过了五个任务。拨动拼字时，种子 601 在两端均超时。拨动拼字 593、耳机 817 在原生环境下超时，Chrome 分别用 97.18 秒与 37.46 秒完成。两端渲染像素和物理计算可能存在差异。'),
    'camera4999/README.md','camera4999/checks.json');
  if(id==='piper3658')return row('PiPER Heuristics · MuJoCo 4.2.0',
    t('The original 3,658 B Python program passed all 2,500 held-out trials in native Python and Chrome. All durations agreed. Chrome matched every published field on 1,465 trials. The largest difference in final position error was 0.060 mm.',
      '原始 3,658 字节 Python 程序在原生 Python 和 Chrome 中均通过全部 2,500 次留出测试，时长都与原记录一致。Chrome 有 1,465 次所有字段都一致，最终位置误差的最大差值为 0.060 毫米。'),
    t('The arms read simulated object poses and joint feedback. Only the evaluator knows the push schedule. On the six ★ starts, all 62,820 browser commands matched native Python on identical observations within 10⁻¹³.',
      '双臂读取仿真物体位姿和关节反馈，推力时序仅评测器可见。六个 ★ 开局中，将同一观测交给原生 Python 后，62,820 条浏览器指令各分量的偏差均小于 10⁻¹³。'),
    'piper3658/README.md','piper3658/checks.json');
  if(id==='jepa2985')return row('PiPER · MuJoCo 4.2.0',
    t('The browser runs the unchanged 2,985 B Python program. Each of the five tasks has 300 paired starts. The second start shifts each free item exactly 5 mm in a sampled direction.',
      '浏览器运行未改写的 2,985 字节 Python 程序。五项任务各有 300 对开局。每对中的第二次把每件可动的物体沿随机方向平移 5 毫米。'),
    t('Chrome and native MuJoCo passed all 3,000 trials at the same stopping times. Final position errors differed by at most 0.157 mm. The controller receives poses and joint feedback directly. An arm must push the passive lid after seating the earbud.',
      'Chrome 和原生 MuJoCo 的 3,000 局都通过，逐局结束时刻一致，最终位置误差最多相差 0.157 毫米。程序直接读取仿真位姿和关节反馈。放好耳机后，机械臂还须推动被动盒盖。'),
    'moyi/README.md','moyi/results.csv');
  if(id==='golf-robot'&&task?.startsWith('rs-'))return row('Policy Golf · robosuite',
    t('Native Python and Chrome each passed 1,982 of 2,000 held-out starts. The 18 timeouts were the same, all in Square Nut. The two runs stopped on the same step in 1,977 trials.',
      '原生 Python 与 Chrome 各通过 1,982 / 2,000 局。18 个超时开局逐一相同，均在方螺母任务。两端有 1,977 局结束步数相同。'),
    t('The four original programs use state input at 20 Hz. Each decision drives 25 torque updates in MuJoCo 3.3.0. On nut seed 300099 both runs timed out after following different paths.',
      '四份原始程序每秒读 20 次状态，每步在 MuJoCo 3.3.0 中更新 25 次力矩。方螺母 300099 号开局两端都超时，但轨迹不同。'),
    'rs-golf/README.md','rs-golf/results.csv');
  if(id==='golf-robot'&&task?.startsWith('mw-'))return row('Policy Golf · Meta-World',
    t('On all 781,888 identical inputs, Chrome matched the raw Python outputs and clipped commands. Independent runs agreed on all 5,000 outcomes and on 4,816 stopping steps.',
      '同一批 781,888 个观测上，Chrome 的原始输出和裁剪后的指令均与 Python 一致。分别运行闭环后，5,000 局的成败全部相同，4,816 局结束步数一致。'),
    t('MT1 measures the first success within 500 calls. Native Python passed 4,999 trials and Chrome passed 4,999. Try Close drawer #300095 to see the 65 mm limit matter.',
      'MT1 看 500 步内能否首次达标。原生 Python 通过 4,999 局，Chrome 通过 4,999 局。关抽屉种子 300095 可以看到 65 毫米门槛的影响。'),
    'mw-golf/README.md','mw-golf/results.csv');
  if(id==='golf-robot')return row('Policy Golf · Fetch & Shadow Hand',
    t('Chrome and native Python agreed on 2,477 of 2,500 final outcomes. All 500 hand trials agreed on the first alignment and final verdict. The trace returned the original actions on all 175,000 identical inputs, including the faster Reach controller.',
      'Chrome 和原生 Python 在 2,500 局中有 2,477 局末步判定相同。手掌转块的 500 局连首次达标步数也一致。包括加速伸手版在内，逐行追踪在相同输入下的 175,000 次动作与原代码相同。'),
    t('MuJoCo 3.3.0 uses the original XML and held-out resets. Contact changes the result on 23 slide shots. Chrome ends within 50 mm on 475 starts, native Python on 480. Gymnasium Robotics supplies the models at run time.',
      'MuJoCo 3.3.0 使用原版 XML 和测试集初始状态。滑盘有 23 局因接触轨迹变化而改变判定。Chrome 有 475 局在末步距目标小于 50 毫米，原生 Python 为 480 局。模型从 Gymnasium Robotics 按需加载。'),
    'policy-golf/fetch/README.md','policy-golf/fetch/results.csv');
  if(id==='kori-fetch')return row('Fetch · Slide, Push & Pick',
    t('The native Python runs match all 1,664 published trials. Chrome agrees on 1,662 final outcomes. Within the browser, all 83,200 actions match the unmodified controller on identical input.',
      '原生 Python 复现与作者的 1,664 次记录全部相符。浏览器有 1,662 次末步判定一致。同一浏览器观测下，83,200 个动作与未改动的控制器完全一致。'),
    t('The policy reads simulator state. Two slide shots differ at step 50, version 1 on seed 60424 and version 8 on 60138. The browser scores 318 and 502 hits out of 512, versus 317 and 501 in the study. 8* is a local ablation on 52 of those starts. Robot assets load from Gymnasium Robotics.',
      '控制器直接读取仿真状态。滑盘版本 1 的种子 60424 和版本 8 的种子 60138 在第 50 步判定不同。每组 512 次，浏览器分别达标 318 和 502 次，作者记录为 317 和 501 次。8* 为其中 52 个开局的本地消融对照。机器人模型从 Gymnasium Robotics 载入。'),
    'fetch/README.md','fetch/results.csv');
  if(id==='kori-adroit'&&revision==='pulse')return row('Adroit · Advay · 286 B',
    t('Native MuJoCo drove the nail home on 1,024 of 1,024 starts. On a separate 64 shared starts, Chrome and Python agreed on the first hit, hit count and both verdicts. All 12,800 actions matched the original function on the same observation.',
      '原生 MuJoCo 在 1,024 个开局中全部敲到位。另外 64 个共用开局，Chrome 和 Python 的首次达标步数、达标次数与两项判定完全一致。相同输入下 12,800 个动作与原函数相同。'),
    t('We used seeds 0–1023 and 10000–10063. The post does not list its seeds. The 26 actuator commands depend only on the decision index and observed nail height.',
      '本次使用种子 0–1023 与 10000–10063，原帖未列出种子。26 个执行器指令只取决于步数和观测到的钉高。'),
    'adroit/README.md#advays-286-byte-controller','adroit/pulse.csv');
  if(id==='kori-adroit')return row('Adroit · Relocate & Hammer',
    t('Across 320 runs, Chrome and native MuJoCo agreed with the study on the first success, total successful steps, final verdict and whether more than 25 steps succeeded. All 64,000 actions matched the unmodified controller on the same input.',
      '320 次实验中，Chrome、原生 MuJoCo 与作者记录的首次成功步数、累计达标步数、末步判定以及是否超过 25 个达标步全部一致。在相同输入下，64,000 个动作与未改动的控制器完全一致。'),
    t('The hand reads simulator state. The pass condition is measured at step 200. Continuous values can drift, with a maximum absolute difference below 0.00076 in the hammer return.',
      '灵巧手直接读取仿真器状态，按第 200 步判定成功。连续数值会有偏差，钉锤任务的回报总和最大绝对误差小于 0.00076。'),
    'adroit/README.md','adroit/results.csv');
  if(id==='airpods499')return row('AirPods · MuJoCo 3.2.7',
    t('Chrome and native Python reproduced all 512 published standard verdicts. Both earbuds passed in 499 trials. With identical pose and lift readings, all 1,046,836 six-motor commands agreed within 10⁻¹¹.',
      'Chrome 和原生 Python 均复现了作者全部 512 组标准试验的判定，其中 499 组双耳均通过。在相同的位姿与升降轴读数下，1,046,836 条六电机指令的各项误差均小于 10⁻¹¹。'),
    t('The fixture is about three times life size. The simulation supplies initial poses and then only lift height. With heavier buds, less friction and tighter holes the author reports 112 of 128 passes. Native Python passed 111 and Chrome passed 112.',
      '仿真夹具约为实物三倍。给定初始位姿后，程序只能读取升降轴高度。加重耳机、减小摩擦并缩小孔径后，128 组压力试验中作者报告通过 112 组，原生 Python 通过 111 组，Chrome 通过 112 组。'),
    'pods499/README.md','pods499/checks.json');
  if(id==='jepa-hl')return row('JEPA-HL · PiPER RGB',
    t('The author reports 287 original and 500 final passes on the same 500 trials. Both passed all 100 with unchanged RGB gain.',
      '作者报告，在同一组 500 局上，初版通过 287 局，终版通过 500 局。增益未变的 100 局两者全部通过。'),
    t('Chrome passed 286 and 492 on those starts. The requested cameras and timing matched all 1,000 logs. WebGL and MuJoCo 4.2 can differ from native rendering and physics in 3.3.7.',
      'Chrome 在相同开局上分别通过 286 局和 492 局。1,000 局的相机调用和时机均与原日志相符。WebGL 和 MuJoCo 4.2 的图像与物理过程可能与原生 3.3.7 不同。'),
    'gain/README.md','gain/checks.json');
  if(id==='kori-five'&&revision?.startsWith('gerald-'))return row('Gerald · 2,545 B · 11M-ACT',
    t('The 2,545-byte file expands to 6,160 bytes of Python. Chrome and native MuJoCo agreed with the author on all 960 outcomes, including 880 passes. In strong letter start 18, Chrome stopped one decision later. Trajectories differ.',
      '2,545 字节原件展开为 6,160 字节的 Python 程序。Chrome 和原生 MuJoCo 均通过 880 / 960，逐局成败都与作者一致。字母强扰动第 18 局，浏览器多运行一个决策步。轨迹存在差异。'),
    t('The program sees the task and object poses. Repeat strong cube start 1 and strong letter start 29 with Shuai to see when each controller fails.',
      '程序直接读取任务和物体位姿。选择强扰动，分别在魔方第 1 局和字母第 29 局与 Shuai 比较，观察两套策略的失误。'),
    'gerald-push/README.md','gerald-push/comparison.csv');
  if(id==='kori-five')return row('11M-ACT · PiPER',
    t('In native MuJoCo all 2,460 trial verdicts matched the study. Replaying clean commands failed on all 24 paired starts. Pose feedback recovered all 24.',
      '在原生 MuJoCo 中，2,460 次测试的成败判定全部与作者一致。24 组双推实验中，重放原指令全部失败，读取位姿后全部恢复。'),
    t('Chrome matched 2,459 of 2,460 native verdicts. Letters passed on strong start 59 in Chrome and stopped early in native MuJoCo. The program reads simulator poses.',
      'Chrome 与原生仿真有 2,459 / 2,460 次判定一致。字母强扰动第 59 个开局在 Chrome 中通过，原生仿真提前终止。程序直接读取仿真位姿。'),
    'kori/README.md','kori/browser.json');
  if(id==='make-it-miss')return row('Misakago · Make It Miss · MuJoCo 4.2.0',
    t('The three releases passed 49,999, 49,999 and 50,000 trials on different sets of 50,000 starts. On 128 paired earbud starts V2 passed only with dark speaker ports. V3 passed with either color.',
      '三版在各自不同的五万次开局上分别通过 49,999、49,999 和 50,000 次。同一批 128 对耳机开局，第二版只在黑孔条件下通过，第三版两种颜色全过。'),
    t('Chrome and native MuJoCo agreed on all 576 V2 and V3 verdicts. The camera and move counts matched on 574. Changing only the disk colors affected 126–134 pixels in Chrome and 114–126 in native OpenGL. The viewer magnifies those pixels after capture.',
      '第二、三版的 576 次实测中，Chrome 与原生 MuJoCo 的成败判定全部一致，574 次拍照数和动作数也相同。只改变声孔颜色，Chrome 首帧改变 126–134 个像素，原生 OpenGL 改变 114–126 个。局部放大镜在拍照后截取画面。'),
    'missfive/ports.md','missfive/ports.csv');
  if(id==='letters1746')return row('Ken Wu · Foreloop · MuJoCo 4.1.0',
    t('Chrome, native Python and Ken Wu’s records agreed on all 32 selected strict and fine verdicts. The checks span ten modes and every published miss. On identical images and prior commands, all 358,400 targets matched bit for bit.',
      '共 32 次对照，覆盖十种模式及作者全部失败样本。Chrome、原生 Python 和作者记录的严格与精细判定逐次一致。给定相同图像和上次指令，358,400 个目标值逐位相同。'),
    t('The author reports 785 fine passes in 800 trials. Rendering and contact can change the path. One intervention check differed and two runs displaced J at different times.',
      '作者报告完整 800 次测试中有 785 次通过精细标准。渲染与接触会影响轨迹，有一次干扰有效性判定不同，另两次移动 J 的时刻不同。'),
    'letters/README.md','letters/results.csv');
  if(id==='demoparty')return row('DemoParty · YAM',
    t('Chrome and the native Python judge both passed 12 local runs across four tasks. Image counts and the order of control phases matched in every run.',
      '四项任务的 12 次本地运行在 Chrome 和原生 Python 评测中均通过。每次的图像总数和控制阶段顺序均一致。'),
    t('WebGL and the OpenCV build can change the joint targets. Camera and phase times matched in 11 runs. The marker trial with seed 42 took 20 ms longer in Chrome. The author’s 1,200 trials are a separate evaluation.',
      'WebGL 相机和 OpenCV 版本可影响关节目标。11 次的拍照和阶段切换时刻完全一致。种子 42 的插笔任务在 Chrome 中多用 20 毫秒。作者的 1,200 次试验属于另一组评测。'),
    'demoparty/README.md','demoparty/verification.json');
  if(id==='motion')return row('YQ · Motion JEPA',
    t('The model reads three earlier frames and forecasts 240 ms ahead. It passed 144/144 moving trials in both native MuJoCo and Chrome. The centered photo alone passed 0/144. On stationary goals, a color template tied the learned forward model at 192/192.',
      '模型看前三帧，预测 240 毫秒后的位置。在原生 MuJoCo 和 Chrome 里都通过了 144/144 次移动测试。只看居中的目标照片为 0/144。换成静止目标，颜色模板和学到的正向模型都达到 192/192。'),
    t('The goal and the three rail observations are fixed camera inputs. The arms start after the forecast. Python controls the two arms from freshly rendered head and wrist images. Across 1,968 paired runs, seven verdicts differed, all among the motion baselines.',
      '目标照片和三张导轨照片是固定的相机输入。预测完才启动双臂。Python 根据实时渲染的头部和腕部图像控制双臂。对照 1,968 次运行，有 7 次判分不同，均出现在移动目标的对照算法中。'),
    'motion/README.md','motion/results.csv');
  if(id==='hl15mw')return row('Di Zhang · Meta-World',
    t('On 5,000 starts Chrome with MuJoCo normals matched every any-step verdict and 4,997 final verdicts. It finished with 4,489 final passes to the published 4,488. Three StickPull results changed. Native EnvPool matched all 66 sampled action digests.',
      '5,000 局中，Chrome 用 MuJoCo 法线时曾达标判定全同，末步判定 4,997 局相同。末步达标 4,489 局，作者记录 4,488 局，三处差异都在拉杆。抽查 66 局原生 EnvPool，动作摘要全同。'),
    t('The vertex-only comparison changed seven verdict pairs. On 500 separate paired Basketball starts, ordinary and timed programs passed step 500 on 0 and 500 starts with MuJoCo normals, 0 and 497 with vertex normals. The RGB gap cannot confirm contact loss.',
      '仅顶点法线的对照有 7 局判定不同。另用 500 个投篮起点配对，常规和定时策略的末步达标数在 MuJoCo 法线下为 0、500，仅顶点法线下为 0、497。图像中投影距离增大不能确认脱离接触。'),
    'hl15mw/README.md','hl15mw/different.csv',t('Changed results','逐局差异'));
  if(id==='hl15')return row('Di Zhang · HL-15 RGB',
    t('We ran both controllers on 40 shared starts, including all 15 published baseline misses. The original Python action hashes matched all 80 records. Chrome reproduced the verdicts, terminal times and error labels, with 133,881 tool commands overall.',
      '两版策略各跑 40 个相同起点，包含作者记录的全部 15 次基线失手。原版 Python 的动作摘要与 80 条发表记录全部一致。Chrome 判分、终止时间、错误标签一致，共发出 133,881 条双臂指令。'),
    t('This is a selected comparison, separate from the published 25,000 paired starts. Of 339 camera frames, 297 matched byte for byte. Differences changed none of the overhead colour tests or 14,484 wrist samples. The browser uses a JavaScript port with MuJoCo 4.2.',
      '这里选取了部分起点，作者完整报告覆盖 25,000 对。339 张相机图中 297 张逐字节相同。差异没有改变俯视颜色判断，14,484 个腕部采样值全部一致。浏览器运行 JavaScript 移植与 MuJoCo 4.2。'),
    'hl15/README.md','hl15/browser.csv');
  if(id==='twintable')return row('TwinTable · MuJoCo 4.2.0',
    t('Chrome matched native outcomes, reasons, ticks and camera requests in 124/124 runs. All 214 RGB inputs matched byte for byte. The two carry heights solved 10/32 and 32/32 public lid tests.',
      '124/124 局的成败、原因、步数和读图次数与原生一致。214 帧 RGB 逐字节相同。两种搬运高度分别通过 10/32 和 32/32 个公开盒盖测试。'),
    t('The 120 mm version is reconstructed and hash checked. Ten final reports differ in a rounded value. The two private test sets were unavailable.',
      '120 毫米版按作者说明还原并校验哈希。10 局末态的舍入数值有差异。未取得作者两轮私有测试开局。'),
    'twintable/README.md','twintable/comparison.csv');
  if(id==='myjepa')return row('Haochen Zhao · MyJEPA',
    t('The native RGB evaluator passed 24,980 of 25,000 trials. Chrome reproduced all detailed outcomes on 45 selected starts, including all 20 native failures. Both runs issued 68,746 commands and took all 195 images at the same steps.',
      '原生 RGB 评测通过 24,980 / 25,000 次。浏览器复现了 45 个选定起点的全部判定和错误标签，涵盖原生程序的 20 次失败。末端指令共 68,746 条，各组数量及 195 次读图时刻一致。'),
    t('The 45 starts are a diagnostic set. Raw RGB matches in 183 of 195 frames. Every pixel used in the 115 wrist votes agrees. Published aggregate totals match the native run, while the raw log digests differ.',
      '45 个起点用于诊断。195 幅图像中 183 幅逐字节相同，115 次腕部检查用到的所有采样点一致。本机原生运行与作者的总成绩相同，原始日志摘要不同。'),
    'myjepa/BROWSER.md','myjepa/browser.csv');

  if(id==='jepa-fivecpu')return row('Gao Yipeng · MuJoCo 3.3.7',
    t('Chrome and native macOS each passed 498 of 500 trials. Command counts and camera times agree across 254,900 commands. Raw images match at 3,898 of 3,900 reads.',
      'Chrome 和 macOS 原生程序各通过 498 / 500 次试验。254,900 条指令的数量及读图时刻一致，3,900 次读图中有 3,898 帧逐字节一致。'),
    t('The author reports 499/500. The earbud case lid fails on different starts across platforms. Chrome missed starts 50 and 96.',
      '作者报告 499 / 500。耳机盒盖在不同平台上失败的起点不同，Chrome 第 50 和第 96 次未通过。'),
    'gaofive/README.md','gaofive/gao.csv');
  if(id==='jepa4868')return row('Zenghao Tang · RGB',
    t('The browser reproduces all 1,000 first-approach positions from the 4,868-byte Python policy to within 0.000001 mm. In 460 of 500 pairs, the tool followed a 10 mm target shift within 2.5 mm.',
      '浏览器复现了 4,868 字节 Python 程序的 1,000 次首次接近位置，误差小于 0.000001 毫米。500 组对照中有 460 组跟随了 10 毫米目标位移，残差在 2.5 毫米以内。'),
    t('These are YQ’s synthetic RGB pairs with ideal joint tracking. The test measures target following before contact and cannot score grasping or task completion.',
      '采用 YQ 的合成图像对照和理想关节跟踪。测试衡量接触前的目标跟随能力，无法据此判断抓取或整项任务是否完成。'),
    'gaofive/README.md','gaofive/tang.csv');
  if(id==='drive'){
    if(traffic==='highway')return row('highway-fast-v0 · 998 B · HighwayEnv 1.12.2',
      t('Chrome averaged 26.6725 with 21 crashes on 256 held-out seeds. Every published return, episode length, crash flag and mean speed matched at the stated precision. The browser and Python chose the same 12,080 commands on all 416 seeds.',
        'Chrome 在 256 个留出种子上平均回报 26.6725，碰撞 21 次。每局回报、步数、碰撞标记和平均车速均按原记录精度吻合。416 个种子上浏览器与 Python 的 12,080 条指令全部一致。'),
      t('The JavaScript port decides once per second and moves 21 cars at 5 Hz. Both implementations measured 27.4413 on seeds 100–227. The development log lists 27.24.',
        'JavaScript 移植版每秒决策一次，以 5 Hz 推进 21 辆车。种子 100–227 上两个实现的平均回报均为 27.4413，开发日志记载 27.24。'),
      'drive/traffic/README.md','drive/traffic/results.csv');
    if(traffic==='roundabout')return row('roundabout-v0 · 998 B · HighwayEnv 1.12.2',
      t('Chrome averaged 10.0607 with 6 crashes on 256 held-out seeds. Every published return, episode length, crash flag and mean speed matched at the stated precision. The browser and Python chose the same 4,535 commands on all 416 seeds.',
        'Chrome 在 256 个留出种子上平均回报 10.0607，碰撞 6 次。每局回报、步数、碰撞标记和平均车速均按原记录精度吻合。416 个种子上浏览器与 Python 的 4,535 条指令全部一致。'),
      t('The JavaScript port updates five cars at 15 Hz. At very low speed steering differed by up to 0.0021 rad. Position components differed by less than 0.000003 m. Both development groups had crashes despite the zero rate in the log.',
        'JavaScript 移植版以 15 Hz 推进五辆车。接近停车时转角最大相差 0.0021 弧度，位置各分量误差小于 0.000003 米。开发日志记载零碰撞，本次两组开发集都出现了碰撞。'),
      'drive/traffic/README.md','drive/traffic/results.csv');
  }
  if(id==='hl-playground')return row('HL Playground · 50 Hz · JavaScript',
    t('With reference trigonometry Chrome matched all 610,310 recorded samples in 1,168 runs, including wheel targets and failures. On F, Score and HL both finished 100/100. Score was faster on 77 tracks. HL had 38.26% lower mean axle RMS.',
      '使用参考三角函数时，Chrome 在 1,168 局中逐一匹配全部 610,310 个采样点，含轮速指令和失败局。F 组 Score 与 HL 均完赛 100/100，Score 快 77 局，HL 的平均车轴 RMS 低 38.26%。'),
    t('The check includes 168 development runs and 300 + 700 held-out runs. Node matched all outcomes and times. With device math Chrome stopped 20 ms earlier in E-064 with V12. The benchmark uses ideal sensors and a planar model.',
      '核对包含 168 局开发样本及两批 300 与 700 局盲测。Node 的判定与用时全部一致。Chrome 使用本机三角函数时，V12 在 E-064 提前 20 毫秒完赛。原实验采用理想传感器和平面模型。'),
    'hl-playground/README.md','hl-playground/results.csv');
  if(id==='drive')return row('CarRacing-v3 · 996 B · Box2D',
    t('Chrome matched all 100 published returns and step counts. It averaged 895.7781 with 53 scores of at least 900. Across 116 tracks the browser and Python agreed on 105,626 actions and 96,330,912 sampled green values.',
      '保留集 100 条赛道的回报与步数逐条吻合作者记录，平均 895.7781，其中 53 条达到 900。共 116 条赛道，浏览器和 Python 的 105,626 组动作与 96,330,912 个绿色采样值都一致。'),
    t('This JavaScript port samples the pixels the driver needs. The overhead view is an illustration. Both engines averaged 904.7507 on development seeds 0–15. The author’s history lists 908.75.',
      'JavaScript 移植版只生成策略所需的像素，俯视图为独立绘制。0–15 号开发赛道上两个实现的平均回报均为 904.7507，作者的迭代记录写的是 908.75。'),
    'drive/README.md','drive/results.csv');
  if(id==='air-hockey')return row('AirHockeyArm-v0 · 3R · 30 Hz',
    t('Python and Chrome agreed on every contact frame, rail frame, goal and stopping step across 60 development runs. Predict, Chase and Random scored 20, 1 and 3 goals in 20 starts each.',
      '开发集 60 局中，Python 与 Chrome 每局的进球、接触帧、触墙帧和终止步均一致。预判、追球和随机各跑 20 局，分别进球 20、1 和 3 次。'),
    t('All 19,237 actions matched on identical observations. Chase’s largest return difference in independent runs was about 0.00000172. The simulator redirects strong strikes toward goal center.',
      '给定相同观测，19,237 次动作全部相同。独立仿真中追球策略的回报差最大约为 0.00000172。强力出击时仿真器会把目标改向球门中心。'),
    'air-hockey/README.md','air-hockey/results.csv');
  if(id==='billiards')return row('CharlieDreemur · Franka Panda · 4,494 B',
    t('Chrome ran all 600 layouts with the original policy, one native RGB frame per shot and MuJoCo 4.2. Native Python scored 592/600 and Chrome 593/600. The author reports 593/600. Chrome agrees with 592 published verdicts.',
      'Chrome 对 600 个布局运行原始策略，每次输入一张原生 RGB 图像，使用 MuJoCo 4.2 模拟击球。原生 Python 成功 592/600，Chrome 成功 593/600。作者记录成功 593/600，Chrome 与其中 592 局判定一致。'),
    t('Both featured shots succeeded. Browser and native verdicts agree on 599 layouts. The initial velocity components differ by at most 6.66e-16 m/s, but impacts can produce different ball paths. The cue is fixed to the hand.',
      '两次指定击球均成功。浏览器与原生复跑有 599 个布局判定一致。初速度分量偏差最大为 6.66e-16 米/秒，碰撞后球路仍可能分开。球杆刚性固定在手上。'),
    'billiards/README.md','billiards/browser.json');
  if(id==='one-miss')return row('Make It Miss · Franka Panda',
    t('The original practice throw missed by 122.4 mm. The new forecast and a fixed wait of 140 ms both passed 5.6 mm from the center. In two-ball trial 012, they missed the center by 0.9 mm and 130.3 mm respectively.',
      '练习初投偏离杯心 122.4 毫米。拟合版和固定等 140 毫秒的版本均偏约 5.6 毫米。换成双球第 012 局，两者分别偏 0.9 和 130.3 毫米。'),
    t('With a fixed wait, the arm caught 88 of 96 singles and completed 97 of 120 pairs. The fitted rule scored 96 and 105. Both read simulated state. The fit uses one throw and six separate checks.',
      '固定等待版单球成功 88/96，双球 97/120。拟合版分别为 96/96 和 105/120。两者都直读仿真状态。拟合只用一次失投，另用六对开局验证。'),
    'throw/README.md','throw/results.csv');
  if(id==='hl3550')return row('cooleryu · HL-JEPA · 3,550 B',
    t('The author, our native run and Chrome each passed 2,000/2,000 trials across five tasks. The native and browser runs finished on the same cycle in 1,867 trials.',
      '作者、原生复现和 Chrome 在五项任务上均通过 2,000/2,000 局。原生与浏览器有 1,867 局在同一控制周期结束。'),
    t('MuJoCo 4.2 runs the arm. Chrome renders RGB locally. All 400 impacts led to a new grasp estimate. The other four routines read just the first frame. The program has no external weights.',
      'MuJoCo 4.2 模拟机械臂，Chrome 本地渲染 RGB。400 次撞击后程序都重新估计了抓点。其余四项只读取首帧。程序没有外部权重。'),
    'hl3550/README.md','hl3550/results.csv');
  if(id==='jepa3d')return row('DrErwin · JEPA 3D · 4,489 B',
    t('Author, native and Chrome each passed 99/100 clean trials and 100/100 with pushes. All three missed J on 70094. The policy uses no external weights.',
      '作者、原生复现与 Chrome 均在常规开局通过 99/100，扰动通过 100/100，唯一未通过的 70094 都缺 J。外部权重为零。'),
    t('MuJoCo 4.2.0 runs the arms and blocks. Chrome renders three RGB views locally. Chrome and native ended on the same cycle in 11/200 trials. Pixels can change an action.',
      'MuJoCo 4.2.0 模拟双臂与积木。Chrome 在本地渲染三路 RGB，像素差异会影响动作。浏览器与原生有 11/200 局在同一周期结束。'),
    'jepa3d/README.md','jepa3d/results.csv');
  if(id==='evojepa')return row('zirui · evocode',
    t('The author reports 2,999/3,000 on the final test. Push #440 has no feasible shove. Both releases passed seven selected starts each in native MuJoCo and Chrome.',
      '作者报告最终版测试通过 2,999/3,000。推移 #440 找不到可行推力。两版在原生 MuJoCo 和 Chrome 均各通过七个选定起点。'),
    t('The policy reads RGB twice. The second image moves from cycle 201 to 207. On identical RGB, commands agreed within 3 × 10⁻¹⁴. With separate renderers, joint angles differed by up to 0.01955 rad.',
      '策略只读两帧图像，第二帧从第 201 拍延至 207 拍。同图指令误差小于 3 × 10⁻¹⁴。独立渲染时，关节角差最大约 0.01955 弧度。'),
    'evojepa/README.md','evojepa/verification.json');
  if(id==='jepa4948')return row('PiPER · 4,948 B',
    t('Chrome matched the published verdicts and the local native judge on 17 starts across six settings, including one missed push. All 76 camera requests occurred on the same physics steps.',
      'Chrome 与公开记录、原生评测器在六种设置的 17 个起点上判定一致，含一次推移后未通过的实验。76 次拍照所在的物理子步均相同。'),
    t('The WebGL camera and OpenCV build can change joint angles. Four runs matched every target within 10⁻¹². The largest joint difference was 0.01131 rad. These are selected starts from the 6,000-row holdout.',
      'WebGL 相机和 OpenCV 版本可能改变关节角。4 次的所有指令均在 10⁻¹² 误差内一致，全部运行中最大关节角差为 0.01131 弧度。这里仅选取了 6000 条留出集中的部分起点。'),
    'jepa4948/README.md','jepa4948/verification.json');
  if(id==='jepa999'&&sensor)return row('Cheng · 10 mm',
    t('All 500 decisions matched YQ’s paired point-cloud tests. Each of the 1,000 approach points was within 5.7 × 10⁻¹⁴ mm of its reference.',
      '500 对点云测试的判断与 YQ 全部一致。1,000 个接近点相对参考值的最大偏差小于 5.7 × 10⁻¹⁴ 毫米。'),
    t('This checks how the grasp target changes after a 10 mm shift. It does not test contact or placement.',
      '这里只测试物体移动 10 毫米后抓取目标如何变化，未测试接触或放置。'),
    'code2jepa/CHENG.md','code2jepa/cheng-probe.json');
  if(id==='jepa999')return row('Cheng · 999 B',
    t('Chrome and native MuJoCo passed the same 40 local layouts. On identical measured inputs, all 992 calls and 15,684 actuator commands matched within 2 × 10⁻¹⁵.',
      'Chrome 和原生 MuJoCo 均通过 40 个本地布局。同一批实测输入下，992 次回调和 15,684 条执行器指令的最大差异小于 2 × 10⁻¹⁵。'),
    t('The 999-byte program calls reconstructed sensors and grippers. This local score cannot verify the original benchmark. A separate push after the last approach scan caused a missed grasp.',
      '999 字节程序调用本站重建的传感器和夹爪。本地成绩无法验证原始基准。另一次在最后接近扫描后施加推力的测试中，夹爪抓空。'),
    'code2jepa/CHENG.md','code2jepa/cheng-browser.json');
  if(id==='code2jepa')return row('Code2JEPA · 3,517 B',
    t('Chrome and native MuJoCo agreed on all 40 local verdicts. Both passed 38. Marker layouts 1 and 2 missed. We also checked 31,592 commands on the same observations.',
      'Chrome 与原生 MuJoCo 在 40 个本地布局上判定一致，均通过 38 个。插笔布局 1 和 2 失败。另用相同观测核对了 31,592 对指令。'),
    t('The original Python controls reconstructed grippers. Scene, contacts and checks are local. A separate 500-pair test measured approach tracking alone.',
      '原版 Python 控制本站重建的夹爪。场景、接触和判据属于本地实验。另有 500 对输入只检查接近阶段的追踪。'),
    'code2jepa/README.md','code2jepa/browser.json');
  if(id==='rps')return row(t('Rock paper scissors · Two-Throw Rule','石头剪刀布 · 两拳规则'),
    t('Chrome reproduced the author’s prediction digest for 321,040 scored throws. Across the five primary datasets, mean accuracy was 47.85%. Both encodings agreed on all 30 reachable state transitions.',
      'Chrome 在 321,040 次计分预测上复现了作者公布的预测摘要。五个主测试数据集等权平均准确率为 47.85%。两种编码在全部 30 种可达状态转移上都给出相同预测。'),
    t('The accuracy measures recorded human throws. A live match starts with a random move and has 29 forecasts in 30 rounds. Players can change their strategy.',
      '准确率来自人类对局记录。在线对局首拳随机，30 拳共预测 29 次。你可以随时换打法。'),
    'rps/README.md','rps/verification.json');
  if(id==='ocr')return row(t('OCR Without Neural Nets · Printed text','OCR Without Neural Nets · 印刷体识别'),
    t('On 24 checks across the six released examples and 12 browser-generated inputs, Chrome matched native Python on every final record and segmentation path. The top local class differed on 8 of 1,073 candidate spans.',
      '在六张作者样图与 12 次浏览器生成输入上的 24 组核对中，Chrome 与原生 Python 的最终记录和切分路径全部一致。1,073 个候选区域中有 8 处局部首选类别不同。'),
    t('Agreement measures execution. The reported 99.11% is for presegmented 40 px Noto Sans SC characters. Across 35 tasks and 9,143 public inputs, their full reader scored 20.63 against Tesseract’s 23.50.',
      '一致性用来核对执行。作者报告的 99.11% 仅指预切分的 40 像素 Noto Sans SC 单字。在 35 项任务、9,143 个公开输入上，完整系统综合分为 20.63，Tesseract 为 23.50。'),
    'ocr/README.md','ocr/verification.json');
  if(id==='maskless')return row('ZemingL · Maskless · 1,492 / 1,829 B',
    t('The two original trackers ran on 60 frames each of the puck and chair clips. All 236 output masks matched native Python pixel for pixel in Chrome. The largest posterior difference was 0.00000179.',
      '两个原始程序分别处理 60 帧圆盘碰撞和 60 帧椅子倒影。Chrome 的 236 张预测掩码与原生 Python 逐像素一致，后验概率最大绝对差为 0.00000179。'),
    t('With the supplied first masks, Core and Refined scored 96.20 and 98.22 J&F on pucks, 69.99 and 79.84 on the PUMaVOS reflection. These local scores use 58 interior frames per clip. The author reports 56.39 and 57.54 on DAVIS 2017 validation.',
      '使用随附的首帧标注，基础版和改进版在圆盘上分别得到 96.20 和 98.22 J&F，在 PUMaVOS 倒影上为 69.99 和 79.84。这里各取去掉首尾的 58 帧。作者报告的 DAVIS 2017 验证集成绩为 56.39 和 57.54。'),
    'maskless/README.md','maskless/browser.json');
  if(id==='codefield')return row('Code Field · Lego',
    t('All nine programs reproduced the vertex coordinates and triangle connectivity. The largest discrepancy across 621 point queries was below 5 × 10⁻¹⁶. Cycles reproduced averages of 18.4040, 26.6694 and 30.0354 dB for 500 B, 10 kB and 30 kB.',
      '九个程序的顶点坐标和三角形连接关系都与 Python 一致。621 次点查询的最大偏差小于 5 × 10⁻¹⁶。Cycles 复算 500 B、10 kB 和 30 kB 三档均值为 18.4040、26.6694 和 30.0354 dB。'),
    t('One scene. The scores use 100 validation views per model, also used for model selection. WebGL renders the mesh here. Five color coefficients differ by at most 3.73 × 10⁻⁹ across the two largest models.',
      '单个场景，每档分数来自 100 个也用于模型选择的验证视角。页面实时用 WebGL 渲染网格。最大两档共五个颜色系数不同，偏差至多 3.73 × 10⁻⁹。'),
    'codefield/README.md','codefield/results.json');
  if(id==='backflip')return row('Hopper-v5 · Backflip',
    t('Four programs on 100 starts each. All 400,000 actions, state sequences and contact masks agreed with the Python run. Both final versions landed three clean flips on every start.',
      '四个程序，各自运行 100 个起点。400,000 步动作、状态序列和接触掩码与 Python 版本一致。两个终版每局都完成三次有效翻转。'),
    t('The custom evaluator requires a credited landing and no crash in eight seconds. Seeds 1000–1099 use small reset noise. The two earlier controllers scored 0/100.',
      '独立评测要求 8 秒内至少一次有效落地并全程无摔倒。种子 1000–1099 只含小幅初始噪声。早期两版均为 0/100。'),
    'hopper/README.md','hopper/report.json');
  if(id==='jepa-copula'&&task==='stack')return row('Copula Lab · RGB · MuJoCo 3.3.8',
    t('Chrome met all 54 published checks. 52 runs settled. One blank input was rejected. The EE slide timed out after 17 retries with one view and settled in 19.370 s with three.',
      'Chrome 满足作者 54 项检查。52 组归位，1 组全黑输入被拒绝。EE 移入下层时，单视图空抓重试 17 次后超时，三视图在 19.370 秒归位。'),
    t('Two local runs with and without tracing matched on every sensor pixel and all 496,860 commands. In 34 cases the estimated rise differed from the published value by up to 0.038 mm. Manual drags are separate.',
      '本机独立运行原版与逐行版，全部相机像素和 496,860 步控制逐项相同。34 组高度差估计与作者记录有偏差，最大 0.038 毫米。手动拖拽另计。'),
    'copula-stack/README.md','copula-stack/results.json');
  if(id==='jepa-copula'&&task==='shuffle')return row('Copula Lab · MuJoCo 3.3.8',
    t('Chrome matched the two reference files byte for byte. All 50 development cases passed, covering 234 turns. Disabling alignment, wrist roll or grip caused the three expected failures.',
      'Chrome 的两份结果与作者记录逐字节一致。50 个开发案例全部通过，累计 234 次转面。另 3 次分别禁用抓取对齐、手腕滚转或夹持，均如预期失败。'),
    t('The planner reads all 54 stickers and the simulated pose. Six unpowered hinges turn by contact. The corners change places in software. The 5,081 B benchmark and real hardware are outside this test.',
      '程序读取 54 个色块和仿真位姿。接触力带动六个无动力铰链，角块的位置用离散置换更新。这些结果独立于 5,081 字节评测，未测试实机。'),
    'solve/README.md','solve/results.csv');
  if(id==='jepa-copula'&&['richard','richard-base'].includes(revision))return row('Richardafcs · Copula Lab · PiPER',
    t('Chrome matched native MuJoCo and the published verdict and time on 27 runs. The new policy solved development start 20007 in 26.760 s. With Y reversed on test 207118928615574724 it timed out at 38.800 s. The original passed in 24.442 s.',
      'Chrome 抽测 27 局，判定和用时均与原生 MuJoCo 及作者记录一致。新版在开发例 20007 用时 26.760 秒通过，在反向测试 207118928615574724 中 38.800 秒超时，原版则在 24.442 秒通过。'),
    t('For identical observations all 340,196 control vectors agreed within 1.57 × 10⁻¹³ per component. In separate simulations the final recovery sequence on the timeout differs. The author published 14,000 test rows.',
      '同输入复算 340,196 组指令，单个分量的最大绝对误差为 1.57 × 10⁻¹³。独立仿真中，反例末段的补救动作有出入。14,000 行完整测试数据由作者公布。'),
    'copula/richard/README.md','copula/richard/results.json');
  if(id==='jepa-copula'&&force)return row('Copula Lab · xbsheng',
    t('Chrome matched all 400 published verdicts. At 1× force both directions passed 100/100. On 100 other starts at 2×, the original direction passed 54 and reversing Y passed 87.',
      'Chrome 的 400 次判定与公开记录一致。原推力下两个方向都通过 100/100 次。在另一组 100 个开局中，推力加倍后原方向通过 54 次，反转 Y 后通过 87 次。'),
    t('Only the Y force changes sign in a pair. Three durations and four displacements differed from the published values. Native Python on Apple silicon passed 85/100 with the stronger reversed push. The JavaScript port in Chrome passed 87/100.',
      '每对只反转 Y 推力。Chrome 有 3 次用时和 4 次位移与公开记录不同。双倍反向力下，Apple 芯片上原生 Python 通过 85/100 次，Chrome 的 JavaScript 移植通过 87/100 次。'),
    'copula/README.md#paired-push-test','copula/paired.csv');
  if(id==='jepa-copula')return row('Copula Lab · PiPER',
    t('In Chrome the current policy passed all 5,000 test runs. Verdicts and durations agree with the published results. Three cube programs ran on the same 200 development starts. One of the 600 verdicts changed near the 4 mm cutoff.',
      '现行版本在 Chrome 中通过 5,000 次测试，判定和时长与原结果一致。另用同一组 200 个开发开局测试三版魔方控制器。600 次判定中有一次在 4 毫米阈值附近出现差异。'),
    t('A separate step comparison covered 128,536 MuJoCo steps on 32 starts. Moving the object by hand changes the experiment.',
      '另选 32 个起点，对照 Python 核对了 128,536 个 MuJoCo 物理步。手动移动物体后属于自定义试验。'),
    'copula/README.md','copula/chrome.json');
  if(id==='sharpa-walk')return row('Sharpa Wave 01 · MuJoCo 3.6',
    t('The author logged 2,145 development trials. The 2,345-byte F3 controller passed numerical checks at all 41 development friction settings.','作者记录了 2,145 次开发试验。2,345 字节的 F3 控制器在 41 个开发摩擦值上都达到了数值门槛。'),
    t('Python and Chrome agreed on 274 passes and 55 failures. F3 met the thresholds on 20 extra draws. Continuous walking needs visual review.','Python 和 Chrome 逐组同判，274 组达标、55 组失败。F3 在另抽的 20 组也达标。仍需目视复核行走是否持续。'),
    'sharpa/walk/README.md','sharpa/walk/comparison.csv');
  if(id==='sharpa-general')return row(t('Sharpa Wave 01 · Ten objects','Sharpa Wave 01 · 十种物体'),
    t('Each object has 25 starting poses. On all 250 development trials the hand kept contact after liftoff and raised the object 20 cm. Chrome and native Python reached the threshold at the same millisecond.',
      '每种物体有 25 个开局。250 个开发开局里，手在物体离桌后持续承托并抬升 20 厘米。Chrome 和原生 Python 在同一毫秒达到高度要求。'),
    t('This check measures height and support up to the first qualifying step. The author also asks for visual review. Performance on unseen objects is unknown.',
      '自动检查跟踪高度和承托，达到要求就停。作者还要求目视复核。对未见物体的表现尚不清楚。'),
    'sharpa-general/README.md','sharpa-general/verification.json');
  if(id==='sharpa-lift')return row('Sharpa Wave 01 · MuJoCo 3.6',
    t('Chrome and Python issued the same 220 commands across two fixed-scene lifts. V479 reached 200.37 mm at 1,080 ms. The hand supported the cube on all 457 samples after liftoff.',
      '在同一固定场景，两次举升合计 220 条指令，Chrome 和原生 Python 逐项相同。V479 在 1,080 毫秒抬升至 200.37 毫米，离桌后的 457 次采样均有手指承托。'),
    t('V201 also triggered review. At 685 ms it had lost contact just 0.184 mm off the table. Press +1 ms to see the fingers touch the cube again. Neither trial tests a different starting position.',
      'V201 也触发复核，但在第 685 毫秒，刚离桌 0.184 毫米就失去接触。点「+1 ms」可看手指重新接触方块。两次实验都没有改变方块起点。'),
    'sharpa/README.md','sharpa/comparison.json');
  if(id==='agendex'&&(task==='belt'||task==='bowl'))return row('AgenDexGrasp · candidate4',
    t('Chrome and native Python passed two conveyor and two bowl trials. On identical inputs, all 219 readiness decisions and 1,924 control call paths matched. Joint targets differed by at most 2.45 × 10⁻⁹ rad.',
      '传送带与碗内各两局，Chrome 和原生 Python 均通过。输入相同时，原策略的 219 次就绪判定和 1,924 次控制调用路径逐项一致。关节目标误差不超过 2.45 × 10⁻⁹ 弧度。'),
    t('Independent simulations follow different contact paths. In the bowl, native Python waited 352 and 400 ticks. Chrome waited 476 and 384 ticks at 120 Hz. The four examples use one mug and one hand.',
      '独立仿真中的接触轨迹有差异。碗内两局，原生 Python 分别等待 352 和 400 拍，Chrome 等待 476 和 384 拍，每秒 120 拍。四局都只用同一只杯子与一款手。'),
    'agendex/README.md','agendex/motion.json');
  if(id==='agendex')return row('AgenDexGrasp · XHand × xArm7',
    t('Chrome and native Python agreed on all 962 lift-and-contact checks and 8,520 line visits in Controller.step. The longest streaks were 161 and 166 samples. Both cleared the 121-sample threshold.',
      'Chrome 与原生 Python 的 962 次举升接触判定和 Controller.step 中 8,520 次执行行记录逐项一致。最长连续达标 161 和 166 个采样点，均达到 121 个的要求。'),
    t('Mug placements 20000 and 20001 in MuJoCo with the shared policy. Mug positions differed by up to 9.57 mm and 0.75 mm respectively. The paper’s ten-task Isaac Sim benchmark uses a separate protocol.',
      '仅核对共享策略下 MuJoCo 的 20000、20001 两个杯子位置。杯子位置最大偏差分别为 9.57 mm 和 0.75 mm。论文的十项 Isaac Sim 基准另有评测协议。'),
    'agendex/README.md','agendex/comparison.json');
  if(id==='bottle-line-counter')return row(t('Bottle counting · Fixed camera','瓶子计数 · 固定机位'),
    t('Otake counted all four crossings in one recording. It includes development frames. The last seven labeled test images contain one crossing. The detector found seven of nine bottles and added one false alarm.',
      'Otake 在同一段实拍里数对了四次过线。整段包含开发帧，最后七张标注测试图只有一次过线。九个瓶子检测到七个，另有一次误检。'),
    t('The browser runs the C detector on 104 RGB frames. On all seven camera settings, every box, track ID and crossing matched the released logs. Grayscale, swapped colors and a 16 px downward shift each missed all four.',
      '浏览器用 C 程序处理 104 帧 RGB 图像。七种输入下，每个检测框、跟踪编号和过线事件均与原记录一致。灰度、红蓝互换和下移 16 像素各漏掉四次。'),
    'bottle-line-counter/README.md','bottle-line-counter/verification.json',t('Per-condition checks','分项结果'));
  if(id==='imagenet')return row(t('ImageNet · 6.3','ImageNet · 6.3'),
    t('Author 6.3: ImageNet Top‑1 32,997/50,000 (65.99%), Top‑5 41,948/50,000 (83.90%). ImageNetV2 Top‑1 5,212/10,000 (52.12%), Top‑5 7,143/10,000 (71.43%).',
      '作者 6.3：ImageNet Top‑1 32,997/50,000（65.99%）、Top‑5 41,948/50,000（83.90%）；ImageNetV2 Top‑1 5,212/10,000（52.12%）、Top‑5 7,143/10,000（71.43%）。'),
    t('On the fixed 90-photo sample, browser Top‑1 was 57/90 (63.3%) and Top‑5 72/90 (80%); all 90 first choices and 85 ordered top fives matched 6.3. Nine classes only, not a randomized benchmark. The curated tour is not part of the reported accuracy.',
      '固定 90 张照片中，浏览器 Top‑1 57/90（63.3%）、Top‑5 72/90（80%）；与 6.3 原记录首选 90 张一致、前五顺序 85 张一致。仅九类，非随机评测。默认精选演示不用于报告准确率。'),
    'imagenet/README.md','imagenet/browser.csv',t('Browser ranks','浏览器排名'));
  if(id==='swiftvo')return row(t('SwiftVO · VBR Campus 1','SwiftVO · VBR 校园路线 1'),
    t('On 25 consecutive left-camera frames, native Python and Chrome agreed on 16,801 trace stops across both modes. The largest absolute difference in any returned pose entry was 5.56 × 10⁻¹⁷ or less.',
      '输入连续 25 帧左相机图像。本机 Python 与 Chrome 的两种执行模式共核对 16,801 个停点，行号与调用一致。返回的位姿矩阵元素最大绝对差不超过 5.56 × 10⁻¹⁷。'),
    t('This short run starts at frame 430 after demosaicing and resizing. Camera reference poses use meters. SwiftVO retains its own scale. This comparison does not measure full-route accuracy.',
      '本段从第 430 帧起步，输入经过拜耳解码和缩放。参考轨迹使用米制单位，SwiftVO 保留自身尺度。此对照不评价整条路线的精度。'),
    'swiftvo/README.md','swiftvo/checks.json',t('Trace comparison','执行对照'));
  if(id==='flow'&&fluid==='film')return row(t('Falling film · Algorithm 8','液膜消波 · 论文算法 8'),
    t('We ran the same four seeds for 400 actions each. Average score was −0.382 with the 11-step delay, −2.329 without the delay and −2.239 with jets off. A score of zero means a flat film at the target thickness throughout.',
      '三组各用相同的四个种子，每次跑满 400 步。延迟 11 步平均得 −0.382，立即响应得 −2.329，关闭喷口得 −2.239。全程厚度都保持为 1 时得 0 分。'),
    t('We used the coefficients as printed in the paper. Chrome matched the native thickness and flow fields at all 12 resets and all 4,800 actions. The two comparison rules and four seeds are our tests.',
      '按论文给出的精度取系数。Chrome 在 12 次初始化和 4,800 步上，厚度与流量均与原版一致。两个对照和四个随机种子由本站选定。'),
    'flow/README.md#falling-film','flow/film.csv',t('Step checks','逐步核对'));
  if(id==='flow'&&fluid==='sloshing')return row(t('Sloshing · Algorithm 11','水箱消波 · 论文算法 11'),
    t('On action 11 the peak height exceeded 2. With feedback the score was −0.419. Over the same 11 actions the unforced tank scored −0.349. The browser matched every height and flow rate in 11 controlled and 200 baseline steps.',
      '第 11 步最高水位超过 2，得分 −0.419。同期不加速的对照得 −0.349。反馈组 11 步、对照组 200 步的水位和流量均与原版一致。'),
    t('The environment replaces the limit penalty with its usual reward. The early stop makes full-run totals misleading. We used the published rule and public flow probes. We could not verify the authors’ own rollout length.',
      '环境用常规得分覆盖了越界惩罚，直接比较长短不同的回合总分会误导。这里用论文规则和环境实际返回的流量，未能确认论文作者的回合长度。'),
    'flow/README.md#sloshing','flow/sloshing.csv',t('Step checks','逐步核对'));
  if(id==='flow'&&fluid==='vortex')return row(t('Vortex oscillator · Algorithm 12','涡激振动 · 论文算法 12'),
    t('The 18-point phase schedule scored 62.421 over 800 actions. Without forcing the same oscillator scored 0.006. Across the 1,600 actions the browser matched the four native state variables to within 10⁻¹².',
      '用 18 个相位设定值跑完 800 步得 62.421 分，关闭激励得 0.006 分。共计 1,600 步，浏览器中 4 个状态量与原版的差值均小于 10⁻¹²。'),
    t('We used the printed phase values and the four-state BEACON oscillator. The policy reads only time. The blue arrows indicate incoming flow direction. There is no simulated wake field in this model.',
      '采用论文列出的相位值和 BEACON 的四状态振子。策略只看步号，蓝色箭头指示来流方向，该模型不计算空间尾流场。'),
    'flow/README.md#vortex-oscillator','flow/vortex.csv',t('Step checks','逐步核对'));
  if(id==='flow')return row(t('Dye mixing · Algorithm 13','染料混合 · 论文算法 13'),
    t('We varied the switching interval from 1 to 100 steps. Four gave the best 100-step score (−7.425). Six left the smallest final error (0.001619). The browser matched the native dye, velocity and pressure fields on all 10,000 actions.',
      '换向间隔从 1 步试到 100 步。每 4 步换向的全程得分最高（−7.425），每 6 步换向的最终平均偏差最小（0.001619）。浏览器的染料、速度和压力场在 10,000 步上均与原版一致。'),
    t('Our interval sweep starts with the same dye square and moves the horizontal walls first. The paper supplies the four-step rule. Other starting shapes, wall orders and feedback policies are outside this test.',
      '论文给出每 4 步换向的规则。本站固定初始染料块，先动上下壁，遍历等长间隔。结论限于此设置，未覆盖其他形状、换向顺序或反馈策略。'),
    'flow/README.md','flow/sweep.csv',t('All 100 intervals','100 种间隔'));
  if(id==='hlimage')return row(t('HL-ImageNet · Phase 2','HL-ImageNet · 第二阶段'),
    t('Chrome and native Python agreed on all 4,000 Tiny ImageNet photos before and after verification. The last eight checks raised training accuracy from 55.35% to 84.00%. Validation accuracy fell from 51.90% to 50.55%.',
      '对 4,000 张 Tiny ImageNet 照片，Chrome 和原生 Python 在附加检查前后的分类逐张一致。八轮额外检查把训练准确率从 55.35% 提到 84.00%，验证准确率从 51.90% 降至 50.55%。'),
    t('The six pairs illustrate a rule helping on a training photo and hurting on a validation photo. The classifier has ten labels. A photo of another object still gets one of them.',
      '六组对照分别展示同一条规则如何把训练图改对、把验证图改错。程序只有十个候选标签，其他物体也会被分到这十类中。'),
    'hlimage/README.md','hlimage/browser.csv',t('Browser predictions','浏览器逐张预测'));
  if(id==='pusht360')return row('Policy Golf · 360 B · RGB + XY',
    t('On seeds 300000–300499, the release and native Python each passed 497/500. Chrome passed 498/500. Three native and browser verdicts differed. All XY commands matched on 478 starts.',
      '在 300000–300499，作者与原生 Python 各通过 497/500，Chrome 通过 498/500。原生与网页有 3 局判定不同，478 局整串指令相同。'),
    t('The policy sees a 96 × 96 RGB frame and disc XY. On identical native inputs, 56,729 of 56,732 targets matched. All differences were on 300455. In the independent Chrome run its 279th target was invalid.',
      '策略只读 96 × 96 RGB 图和盘坐标。原生输入逐条重算，56,732 条指令中 56,729 条完全相同，差异都在 300455。网页独立运行该局时第 279 次调用返回无效坐标。'),
    'push-golf/README.md','push-golf/results.csv');
  if(id==='pusht257')return row('Policy Golf · 257 B · '+t('State','五维状态'),
    t('All 500 seeds from 300000 to 300499 passed in the release, native Python and Chrome. Each run stops at the first overlap strictly above 95%.',
      '种子 300000–300499 的 500 局，作者、原生 Python 和 Chrome 全部通过。每局在覆盖率首次严格大于 95% 时结束。'),
    t('The policy receives disc XY and block XY and angle. All 58,289 commands matched on identical native observations. Independent physics runs produced identical command sequences on 495 starts.',
      '策略读取蓝盘坐标、T 块坐标及角度。相同原生输入下 58,289 条指令完全一致。两端独立推进物理时，495 局整串指令相同。'),
    'push-golf/README.md','push-golf/results.csv');
  if(id==='pusht283')return row('Policy Golf · 283 B · '+t('Hold to step 300','保持至第 300 步'),
    t('On seeds 100000–100499, 498 starts crossed 95% at least once in both runs. At step 300, Chrome passed 496 and native Python passed 497. Try 100468 to compare the first crossing and the final position.',
      '种子 100000–100499，两端各有 498 局曾超过 95%。第 300 步 Chrome 通过 496 局，原生 Python 通过 497 局。可用 100468 对比首次过线与终局。'),
    t('The author’s log lists 284 B and 496 passes. This file is 283 B. We implemented the published final-step rule because the runner was not released. A separate 300000–300499 check gave 497 passes in each runtime.',
      '作者旧记录写 284 B、496 局通过。当前文件实测 283 B。原评测脚本未发布，本站按公开规则重建末步验收。另测 300000–300499，两端各通过 497 局。'),
    'push-golf/README.md','push-golf/results.csv');
  if(id==='pusht2032')return row('Chorispora · RGB · 2,032 B',
    t('Chrome and gym-pusht 0.1.8 agreed on all 12 sampled starts. All 621 XY targets and 633 RGB frames matched exactly. The greatest overlap difference was below 4 × 10⁻¹⁵.',
      'Chrome 和原生 gym-pusht 0.1.8 抽测 12 局，结果均相符。621 条 XY 指令、633 帧 RGB 完全一致，覆盖率最大误差小于 4 × 10⁻¹⁵。'),
    t('The author reports 500/500 public starts and 5,000/5,000 additional starts. We checked both result tables and reran 12 cases. Only the RGB image enters this controller.',
      '作者报告公开组 500/500、附加组 5,000/5,000。本站核对两份原始记录并独立复跑其中 12 局。此策略只读取 RGB 图像。'),
    'pusht/README.md','pusht/results.csv');
  if(id==='pixel')return row('Pixel Code Policy · Push-T',
    t('Chrome and native Python agreed on all 550 verdicts. Both reached the target in 495 of 500 held-out starts and 50 of 50 additional starts. The full sequence of commands matched on 520 starts.',
      'Chrome 与原生 Python 的 550 局判定全部一致。两端留出组均通过 495/500 局，附加组均通过 50/50 局。520 局的完整指令序列一致。'),
    t('The program reads 96 × 96 RGB pixels and the disc position. A separate check fed the same recorded actions to both simulators. All 70,495 camera frames matched byte for byte under those fixed actions.',
      '程序读取 96 × 96 的 RGB 图像和推盘位置。另一次检查给两个仿真器输入相同的已记录动作，此时 70,495 帧相机图像逐字节相同。'),
    'pixel/README.md','pixel/results.csv');
  if(id==='pybot')return row(t('PyBot · Public release','PyBot · 公开版'),
    t('We tested five conversations in Chrome and native Python. All 20 replies, 45 candidates and 11,155 executed line numbers in turn() matched in order.',
      '在 Chrome 和本机 Python 中分别运行 5 段对话。20 条回答、45 条候选回复和 turn() 中的 11,155 次执行行记录按顺序逐项一致。'),
    t('This tests the published Hugging Face code. Weng’s revised bot and the full SmolTalkBench evaluation are outside this check.',
      '核对范围是 Hugging Face 的公开代码，未验证翁家翌的改写版或完整的 SmolTalkBench 评测。'),
    'pybot/README.md','pybot/native.json',t('Test conversations','测试对话'));
  if(id==='go-rounds')return row('Jiayi Weng · Go 6.2 / 6.3 · R0–R300',
    t('All 372 distinct players from 602 rounds were checked on an empty board and after 8 and 42 moves. Chrome and the unmodified C++ driver agreed on the move, all 362 output weights and the number of new simulations in 1,116 of 1,116 checks.',
      '两条路线共 602 轮，去重后有 372 组程序与权重。分别测试空盘、第 8 手后和第 42 手后。Chrome 和未修改的原生 C++ 程序在 1,116 次测试中的落点、362 个输出权重和新增模拟次数全部一致。'),
    t('Each position starts fresh with seed 789692860 and a budget of 3,072. The search events come from the running C++ player. The 32-game development results come from the author’s logs. Human play carries the search state forward.',
      '每个局面都从头开始计算，种子为 789692860，预算为 3,072。事件来自实际运行的 C++ 棋手，开发阶段每组 32 局的成绩取自作者记录。人机对弈时搜索状态随棋局延续。'),
    'go/rounds/README.md','go/rounds/decisions.csv');
  if(player){
    if(id==='go'&&player==='62-start')return row(t('6.2 starter · Self-play','6.2 初版 · 自弈'),
      t('The JavaScript trace and native C++ agreed on all 1,507 moves and 545,534 move weights across four complete games.',
        '4 局完整自弈中，逐行展示的 JavaScript 与原生 C++ 的 1,507 手落子和 545,534 个落点权重全部一致。'),
      t('Both colors use the same rules. Two consecutive passes end a game. These games test agreement with C++. Playing strength requires a separate opponent.',
        '黑白使用同一策略，双方连续停着后结算。这项核对衡量实现的一致性，不能用来推断对外胜率。'),
      'go/README.md#62-starter','go/check.mjs',t('Verification code','核验代码'));
    const [pachi,gnu,kata]=proofs[player];
    const name=player[0]+'.'+player[1]+' '+(player.endsWith('start')?t('starter','初版'):t('final','终版'));
    return row(name+' · '+t('Recorded opponents','按棋谱核对'),
      t(`The browser matched every available move by this player against Pachi (${pachi}), GNU Go (${gnu}) and KataGo (${kata}). Each pairing has 512 records.`,
        `各用 512 份棋谱，浏览器重算本方对 Pachi 的 ${pachi} 手、对 GNU Go 的 ${gnu} 手、对 KataGo 的 ${kata} 手，与现有记录逐手吻合。`),
      t('The engine gets a seed and the opponent’s replies. A completed game also checks the margin and search count. Interrupted games stop at the last recorded move.',
        '引擎按种子和对手应手计算。完整对局另核对分差和新增模拟次数，中断的棋局只核对到最后一手。'),
      'go/README.md#all-three-opponents','go/'+(player==='63-selected'?'verification':'verification-'+player)+'.csv',t('Pachi records','Pachi 逐局对照'));
  }
  if(id==='kori-load')return row(t('Change the mass · MuJoCo 3.15.0','换笔重 · MuJoCo 3.15.0'),
    t('The study used 64 drops per mass. Slow passed 46, 60 and 57. Smoothing passed 55, 59 and 47. Selection from recorded readings passed 53, 59 and 56, or 168 of 192. Its lead over fixed slow motion is uncertain.',
      '三种重量各 64 局。慢速分别通过 46、60、57 局，平滑通过 55、59、47 局，按记录读数选择通过 53、59、56 局，合计 168/192。相比固定慢速，增益尚不确定。'),
    t('A pass requires contact and at least ten net effective turns in 60 s without a drop or warning. Chrome matched Python on all 768 command sequences and verdicts. Live sensor uses a new noise draw.',
      '通过需在 60 秒内接触过笔、净转至少十圈且没有落地或仿真警告。浏览器与原生 Python 的 768 组指令和判定全部一致。实时测量使用新噪声。'),
    'pen/load/README.md','pen/load/results.csv');
  if(id==='pen'&&grip?.startsWith('pearl'))return row(t('PEARL · One demonstration','PEARL · 一次示范'),
    t('Each player receives one six-number reading. Native MuJoCo ran 16 releases with both diameters. The original 365 B player and Φ7 each passed 29/32. On the thicker pen, Φ7 rescued seed 73103011 and lost 73103012. Independent decoding passed 30/32. All five players from the scratch motion scored 0/32.',
    '每个策略只读一次六维观测。原生 MuJoCo 测试了 16 个开局和两种笔径。365 B 源策略和 Φ7 都通过 29/32，粗笔开局中 Φ7 救回 73103011，丢掉 73103012。分量独立解码通过 30/32。自搜示范下的五版策略均为 0/32。'),
    t('Both Chrome builds matched all 160 command plans and all 320 pass decisions. Six turn counts differ by more than 0.000001. The largest gap is 13.61 turns on a failed scratch run.','Chrome 的加速版、通用版与原生版的 160 套动作表和 320 次成败判断均一致。6 次转数差超过百万分之一圈，最大差为 13.61 圈，出现在一次落地的自搜实验中。'),
    'pen/pearl/README.md','pen/pearl/verified.json');
  if(id==='pen'&&grip==='eason')return row(t('Eason · Plan each turn','Eason · 逐轮规划'),
    t('Every 540 ms this program tests 18 two-cycle plans, then executes one cycle. It can read the full simulation state and roll it forward in MuJoCo.',
      '每 540 毫秒试算 18 个持续两轮的计划，再执行选中的第一轮。程序可读取完整仿真状态，用 MuJoCo 向前推演。'),
    t('The author reports 54/100 on Windows. With browser phase and friction arithmetic, the CPU rerun passed 1/100. We show that single pass, seed 870035. Chrome reached 10.12 turns, native macOS reached 4.82 and the archived run hit the floor at 57.24 s.',
      '作者在 Windows 报告 54/100。使用浏览器相位与摩擦计算方式的 CPU 复跑仅通过 1/100。默认展示唯一通过的种子 870035。Chrome 转了 10.12 圈，macOS 原生版本转了 4.82 圈，作者记录在 57.24 秒触地。'),
    'pen/eason/README.md','pen/eason/checks.json');
  if(id==='pen'&&grip?.startsWith('smooth'))return row(t('Dex5-S · Smooth catch','Dex5-S · 平滑接笔'),
    t('Compare three controllers on the same five releases under six conditions. Python and WebAssembly agreed on the outcome, first contact and floor contact in all 90 runs.',
      '三种控制器使用相同的五个开局，在六种条件下比较。90 次运行中，Python 和 WebAssembly 对成败、首次接触和触地时刻的判断一致。'),
    t('Effective turns differed by at most 0.012. The five examples in each condition illustrate individual catches. Leo used 128 releases per condition to measure success rates.',
      '有效圈数最大相差 0.012 圈。每种条件下的五个开局用于观察接笔过程。Leo 的成功率来自每种条件的 128 次开局。'),
    'pen/smooth/README.md','pen/smooth/checks.json');
  if(id==='pen'&&grip?.startsWith('swivel'))return row(t('Dex5-S · Horizontal spin','Dex5-S · 水平转笔'),
    t('On the same 256 releases, the site’s WebAssembly engine recorded 217 horizontal-spin passes for Swivel and 33 for the baseline. The author reported 214 and 36.',
      '同样的 256 个开局，本站的 WebAssembly 引擎测得 Swivel 通过水平转笔检查 217 次，基线 33 次。作者报告的是 214 次和 36 次。'),
    t('Each program produces 3,000 sets of 22 joint targets before the catch. All 512 plans matched native Python byte for byte. As contact evolved, WebAssembly outcomes agreed with the author on 235 Swivel trials and 217 baseline trials.',
      '接笔前，每个程序一次生成 3,000 组目标，每组 22 个关节角。512 份计划与原生 Python 逐字节一致。接触演化后，Swivel 有 235 局与作者结果同判，基线有 217 局同判。'),
    'pen/swivel/README.md','pen/swivel/checks.json');
  if(id==='pen'&&grip?.startsWith('rulf'))return row(t('Rulf Pen Lab · Full-state control','Rulf Pen Lab · 完整状态控制'),
    t('Round six kept 1,017 earlier wins and rescued three more, reaching 1,020 of 1,024 pairs. Both diameters must pass. The author released three example starts. Chrome and native Python agreed in all 18 tests on verdicts, contacts, drops, interventions and the two-move decision packets.',
      '作者第六轮在 1,024 对开局中保住原有 1,017 对，新增 3 对，共通过 1,020 对。两种笔径都要成功。公开了三组示例开局。Chrome 和原生 Python 的 18 局在成败、首次触笔、落地、干预和组合动作决策包上全部一致。'),
    t('The controller uses full simulation state, geometry and previews. Both v1 and v2 are round-six menus. The three pairs were selected after evaluation. Contact trajectories can differ. Three complete trajectory hashes matched, and the largest turn difference was 0.00491.',
      '控制器使用完整仿真状态、几何参数和预演。v1 和 v2 都是第六轮的菜单。三组开局由作者在评测后选出。接触轨迹会有数值差异。3 局的完整轨迹哈希一致，圈数差不超过 0.00491。'),
    'pen/rulf/README.md','pen/rulf/results.json');
  if(id==='pen'&&grip?.startsWith('fingers'))return row(t('Dex5-S · Six hand shapes','Dex5-S · 六种手型'),
    t('Across 11 hand and pen settings, tuned programs passed 1,370/1,408 practice drops in native MuJoCo and 1,141 in Chrome. On the first new set they passed 584 and 573. For a timing test, try H5 with the 16 mm pen on seed 845755.',
      '在 11 组手型与笔的组合下，适配程序在 1,408 个调优开局中，原生 MuJoCo 通过 1,370 次，Chrome 通过 1,141 次。换第一组新开局后，分别为 584 和 573。可用 H5、16 mm 笔和种子 845755 对比动作快慢。'),
    t('Each controller observes the pen once. All 37,632 paired runs matched on commands and first contact. Later contacts can diverge. The pass verdict changed in 1,927 pairs. Passing requires 10 net turns and a full minute off the floor.',
      '每局只观测一次。37,632 组配对测试的控制指令和首次接触时刻全部一致，后续碰撞可能分叉，1,927 组成败不同。通过要求接住笔、净转满十圈且一分钟内不落地。'),
    'pen/fingers/README.md','pen/fingers/summary.csv');
  if(id==='pen'&&grip?.startsWith('reach'))return row(t('Paired releases · 365 B and 1,000 B','同一开局 · 365 B 与 1,000 B'),
    t('In the author’s paired data the 16 mm result rose from 899 to 963 of 1,024. At 17.6 mm it rose from 434 to 489 of 512. These diameters were used in tuning or selection. The two new diameters, 14.4 and 19.2 mm, scored 377 → 372 and 290 → 427 of 512. Only the first two models run here.',
      '作者同开局数据中，16 毫米通过数从 899 增至 963，共 1,024 局。17.6 毫米从 434 增至 489，共 512 局。这两种笔径用于调优或筛选。未见过的 14.4 与 19.2 毫米各 512 局，分别为 377→372 和 290→427。此页可运行前两种模型。'),
    t('We checked every target on 1,536 paired inputs. Chrome and native Python differed by at most 4.45 × 10⁻¹⁶ rad. In 16 selected full runs with MuJoCo 3.15.0, verdicts, drop times and turns at the published precision matched. The examples include regressions.',
      '逐项核对 1,536 对输入的全部指令，Chrome 与原生 Python 相差不超过 4.45 × 10⁻¹⁶ 弧度。另选 16 局完整运行 MuJoCo 3.15.0，判定、落地时刻及公开精度下的圈数均一致，含新版退步的实例。'),
    'pen/reach/README.md','pen/reach/results.json');
  if(id==='pen'&&grip==='drag')return row(t('16 mm pen · Joint friction','16 mm 转笔 · 关节摩擦'),
    t('At 60% joint friction the original timing rule passed 99/128 releases in native MuJoCo and 102/128 in Chrome. All three disagreements are in the paired results.',
      '关节摩擦降至 60% 时，按原版起拍规则，原生 MuJoCo 通过 99/128，Chrome 通过 102/128。对照表列出了该档结果不同的三个种子。'),
    t('Each multiplier uses the same releases and first commands. The table covers Read pen once. A manual tick changes the experiment.',
      '九档都使用相同的释放状态和起始指令。表中统计「观测一次」的结果，固定起拍可另作试验。'),
    'pen/drag/README.md','pen/drag/pairs.csv');
  if(id==='pen'&&grip?.startsWith('look'))return row(t('Camera inputs · 365 B · 1,024 paired drops','相机输入 · 365 B · 1,024 组配对开局'),
    t('Full input passed 895, direction alone 879, height alone 219 and both fixed 210. The two runtimes agreed on every verdict. Hold the drop still and change the input on 1845240 or 1845257.',
      '完整观测通过 895 局，只读方向 879 局，只读高度 219 局，两项固定 210 局。两端逐局判定一致。试试保持 1845240 或 1845257 的开局，切换输入。'),
    t('Adding height rescued 81 but lost 65. The small net gain is uncertain. Fixed inputs here give tick 33. The separately selected best fixed tick 13 passed 417. Zero height is an extra comparison.',
      '在方向基础上加高度，救回 81 局，另丢 65 局，净增幅仍有不确定性。两项固定对应第 33 拍。另经筛选的最佳固定第 13 拍通过 417 局。高度置零是附加对照。'),
    'pen/factors/README.md','pen/factors/results/factors-1024.csv');
  if(id==='pen'&&grip?.startsWith('catch995'))return row(t('Josephi · 995 B · Two opening poses','Josephi · 995 B · 两个起手手势'),
    t('On 128 public drops, Chrome and native Python both passed 128 at 16 mm and 126 at 17.6 mm. The published thick-pen log has 125. On seed 845346 the local runs kept the pen for 60 s.',
      '公开 128 个开局中，Chrome 和原生 Python 的 16 毫米笔均通过 128 局，17.6 毫米笔均通过 126 局。作者粗笔记录为 125 局。差异出在 845346，本地两端都坚持了 60 秒。'),
    t('On 1,024 fresh drops per diameter Chrome passed 1,013 and 1,008. Python passed 1,011 and 1,010. Swapping targets reversed all six disagreements. With a wider release range both passed 459 of 512.',
      '两种直径各测 1,024 个新开局，Chrome 分别通过 1,013 和 1,008 局，Python 为 1,011 和 1,010 局。互换关节指令后，6 局分歧全部反转。扩大散布时两端都通过 459/512 局。'),
    'pen/stages/README.md','pen/stages/all/trials.csv');
  if(id==='pen'&&grip?.startsWith('settle'))return row(t('Gerald · 355 B · 620 ms hold','Gerald · 355 B · 等待 620 毫秒'),
    t('The author reports 3,890/4,096 with this grip and 3,585 with the original 365 B grip. Those two programs differ in timing and joint targets.',
      '作者在 4,096 个开局中记录到这一版通过 3,890 局，365 字节原版通过 3,585 局。两者的节奏和关节目标都不同。'),
    t('On 1,024 independent drops, the same loop passed 984 with the wait and 859 without. Only 221 starts triggered the wait. It saved 131 and lost six. Try 1845233 and 1845374. Chrome and native Python agreed throughout.',
      '独立的 1,024 个开局中，同一套循环保留等待通过 984 局，去掉等待通过 859 局。只有 221 局触发等待，救回 131 局，另丢 6 局。试试 1845233 和 1845374。Chrome 和原生 Python 逐局一致。'),
    'pen/stages/README.md','pen/stages/all/trials.csv');
  if(id==='pen'&&grip?.startsWith('seven-hour'))return row(t('Extra hour · Seven and eight poses','切换后一小时 · 七姿与八姿'),
    t('Of 112 qualifying releases in Conan’s test, 82 kept spinning for the extra hour with eight poses and 54 with seven. Each ten-second interval needs at least one effective turn.',
      '原作中有 112 次接笔达到前段要求。再加一小时，八姿通过 82 局，七姿通过 54 局，要求每个十秒窗口至少一圈有效净转量。'),
    t('We reran seven selected pairs. At 1034312, seven poses passed the minute. The first floor hit came at 350.775 s in the published record, 1,374.180 s on Mac and 2,059.845 s in Chrome.',
      '本机复测七对。1034312 的七姿版都通过了第一分钟，随后首次触地时刻为原作 350.775 秒、Mac 1,374.180 秒、Chrome 2,059.845 秒。'),
    'pen/paired/README.md','pen/paired/hour.csv',t('Hour results','逐局时长'));
  if(id==='pen'&&grip?.startsWith('seven'))return row(t('16 mm · Seven and eight poses','16 毫米 · 七姿与八姿'),
    t('Across 128 identical releases, Mac and Chrome passed 110 with eight poses, 112 by repeating P7 after the catch, 106 by repeating it from release and none by replacing P3 with P2.',
      '同样的 128 次释放，八姿通过 110 局，接笔后延长 P7 通过 112 局，从开局就延长通过 106 局，P3 换成 P2 全败。Mac 与 Chrome 逐局判定相同。'),
    t('The published eight-pose total is 109. At 1034281 the Linux run hit the floor at 49.375 s. Both local runs passed the minute. The other 511 results match.',
      '原作八姿通过 109 局。1034281 在 Linux 记录中 49.375 秒触地，两次本地复测都通过了一分钟。另 511 个判定一致。'),
    'pen/paired/README.md','pen/paired/seven.csv',t('Paired releases','逐局对照'));
  if(id==='pen'&&grip?.startsWith('noesis'))return row(t('Noesis · 324 B and 365 B','Noesis · 324 B 与 365 B'),
    t('Noesis and Python agreed on all 1,056 angles for 1,152 releases per diameter. Both engines passed the same 1,006 with 16 mm. Both passed 1,015 with 17.6 mm. Two verdicts reversed at 1845266 and 1845536.',
      '两种笔径各测 1,152 组，Noesis 与 Python 每次返回的 1,056 个目标角完全一致。普通笔两端通过同样的 1,006 局。17.6 毫米版两端都通过 1,015 局，其中 1845266、1845536 的判定互换。'),
    t('These are independent MuJoCo tests. Each 324 B text encodes to 227 B without the interpreter. Extra release 10075554 crosses a timing boundary and changes 8 of 48 commands.',
      '这里独立做 MuJoCo 仿真。各 324 字节的源码可编码成 227 字节，不计解释器。额外开局 10075554 刚好跨过取整边界，48 拍中有 8 拍不同。'),
    'pen/paired/README.md','pen/paired/noesis.csv',t('Paired releases','逐局对照'));
  if(id==='pen'&&grip?.startsWith('whole'))return row(t('16 mm · Whole turns · 1,024 paired releases','16 毫米 · 整圈检查 · 1,024 组配对开局'),
    t('Native matched all 2,048 published scores. The 30,019 B and 365 B programs passed 983 and 911 times, or 982 and 911 with the extra check. The author applied that check only to the larger program.',
      '原生复测逐条对齐原作的 2,048 个分数。30,019 B 和 365 B 各过 983、911 局，追加检查后各过 982、911 局。原作只给较大程序做了这项检查。'),
    t('Chrome issued identical target angles but passed 988 and 910 times in both tests. At 11937687497 the larger program swept 0.60 turn in the last five seconds on native and 1.12 in Chrome. See the friction comparison.',
      'Chrome 的目标关节角逐项一致，两项检查都各过 988、910 局。种子 11937687497 的较大程序末五秒在原生中仅转 0.60 圈，Chrome 中转了 1.12 圈。详见摩擦计算对照。'),
    'pen/ws/README.md','pen/ws/pairs.csv',t('Paired releases','逐局对照'));
  if(id==='pen'&&grip?.startsWith('rehearse'))return row(t('PenRehearsal · 16 mm · 384 paired releases','试算选招 · 16 毫米 · 384 组配对开局'),
    t('With the same noisy reading, the 365 B loop passed 111/128 public releases and 222/256 additional releases. The planner passed 114 and 241. Chrome and native Python agreed on all 768 outcomes and all 5,065 short-test decisions.',
      '同一个带噪观测下，365 字节程序在公开组通过 111/128，在追加组通过 222/256。试算版分别通过 114 和 241 局。Chrome 与原生 Python 的 768 个正式判定和 5,065 次短试算判定全部一致。'),
    t('The two simulators can differ in turns. A 7/7 forecast still led to a drop in 19 cases. Try seed 845231 with both programs. Only the first reading reaches the controller.',
      '两端有效圈数有偏差。19 个开局的七次试算全通过，正式跑仍掉笔。可用 845231 对照两套程序。控制器只接收一次观测。'),
    'pen/rehearsal/README.md','pen/rehearsal/pairs.csv',t('Paired releases','逐局对照'));
  if(id==='pen'&&grip!=='standard')return row(t('17.6 mm pen · Two grips','17.6 mm 粗笔 · 两套抓握'),
    t('On 128 releases per grip, Python and the browser agreed on every pass and failure. The original grip passed 113 times. Changing 62 joint targets raised that to 118.',
      '两套抓握各测了 128 次释放，Python 和浏览器的成败判断逐次一致。原始抓握成功 113 次，改动 62 个关节目标后成功 118 次。'),
    t('Turn counts rounded to two decimals differed by up to 0.03. The author’s 1,024 releases use a separate sample.',
      '圈数保留两位小数后，最大偏差为 0.03 圈。作者视频中的 1,024 次释放使用另一组样本。'),
    'pen/README.md','pen/grips.csv');
  if(id==='pen')return row(t('16 mm pen · Starting tick','16 mm 转笔 · 起始拍'),
    t('A pass requires contact, no floor hit and at least 10 effective turns. Of 48 fixed starts, tick 13 led with 61/128. On 1,024 fresh drops it passed 417 times. Reading the pen once passed 895.',
      '成功要求碰到笔、全程不落地且有效圈数至少 10 圈。同一组 128 次释放测遍 48 个固定起点，第 13 拍以 61 次成功居首。另外 1,024 次释放中，固定第 13 拍成功 417 次，观测一次成功 895 次。'),
    t('Native MuJoCo and the browser agreed on all 6,144 sweep outcomes and 2,048 validation outcomes. Rounded turn counts differed by up to 0.14 in the sweep and 0.05 in validation.',
      '原生和浏览器版 MuJoCo 逐次对照，6,144 次筛选和 2,048 次验证的成败全部一致。圈数保留两位小数，最大差异分别为 0.14 和 0.05 圈。'),
    'pen/README.md','pen/validation.csv',t('Paired drops','配对结果'));
  if(id==='codetrack')return row('CodeTrack · MuJoCo 4.2.0',
    t('Chrome and the original C++ each completed 70/70 simulations. Across 14 conditions and five seeds, Chrome matched the published joint RMSE and peak tilt at the reported precision. The noisy trials use the axis draw order that reproduces those numbers.',
      'Chrome 和原版 C++ 各自完成 70/70 局仿真。14 种工况各 5 个种子，Chrome 的关节均方根误差和最大倾角与作者公布精度一致。含噪声工况按能复现作者数值的顺序采样旋转轴。'),
    t('Given identical inputs, the JavaScript and C++ trackers differed by less than 10⁻⁹ across all 260,470 commands. The browser builds the reference from a separate LAFAN1 download. The author reports two hardware runs with a trained standing policy before and after the dance.',
      '相同输入下，JavaScript 与 C++ 发出的 260,470 条命令，各项绝对差都小于 10⁻⁹。浏览器单独下载 LAFAN1 动作并构建参考。两次真机表现来自作者报告，舞蹈前后的站立使用训练好的策略。'),
    'codetrack/README.md','codetrack/trials.csv');
  if(id==='elf3')return row('ELF3 · Gate A · MuJoCo 3.11.0',
    t('The author reports 12/12 in simulation. A fresh Chrome run passed 12/12. Native Python on this Mac passed 11/12. Turning left, the smallest settled foot spacing was 20.019 cm in Chrome and 19.986 cm on Mac, against a 20 cm minimum.',
      '作者公布的平地仿真通过 12/12。Chrome 实测 12/12，本机 Mac 原生 Python 实测 11/12。逆时针转向的稳态最小足距，Chrome 为 20.019 厘米，Mac 为 19.986 厘米，门槛为 20 厘米。'),
    t('With identical sensor packets the largest policy output difference was below 3 × 10⁻¹³. Tracing preserved every browser physics step. This checks the 12 flat-ground cases only. Earlier hardware footage shows support and a fall.',
      '给定相同传感器输入，策略输出最大差异小于 3 × 10⁻¹³。浏览器开启逐行跟踪后每个物理步均保持一致。仅核验 12 个平地项目。早期真机视频中有人搀扶，最后摔倒。'),
    'elf3/README.md','elf3/checks.csv');
  if(id==='zero-nn-g1')return row('Zero-NN G1 · MuJoCo 4.2.0',
    t('Chrome and the original Python agreed on all 355 simulation decisions. The three walking and recovery tests passed, followed by 32 direction sequences and 320 double-push trials. Final pelvis coordinates differed by at most 3.14 cm.',
      'Chrome 与原版 Python 的 355 局仿真判定完全一致。三项行走与起身测试、32 局全向指令、320 局双次扰动均通过。骨盆末态各坐标最大偏差 3.14 厘米。'),
    t('At 1.20 m/s per push, the published summary reports 48/64. The released evaluator and this port each yielded 64/64 here. Neither figure measures physical hardware.',
      '每次扰动 1.20 米/秒时，作者汇总为 48/64，本机运行公开评测程序与浏览器移植均为 64/64。这些数据均来自仿真。'),
    'g1recover/README.md','g1recover/chrome.csv');
  if(id==='g1flip')return row('Unitree G1 · MuJoCo 4.2.0',
    t('All 48 runs passed on the eight calibrated surfaces. We checked each flip at its normal duration and again to 9.5 seconds. The original evaluator reproduced all 2,016 published fields in Chrome and Node.',
      '八种标定地面、三种翻转，分别按原时长和延长至 9.5 秒各跑一次，48 次全部通过。用原始评测程序检查 Chrome 与 Node 的输出，2,016 个字段均与作者公开记录一致。'),
    t('In the single flip, rotation starts before takeoff and ends after landing. In the double and triple, both the pelvis and torso must complete the target rotation in the air. These are simulator tests.',
      '单周的动作从蹬地时开始，落地后结束。双周和三周要求骨盆与躯干都在腾空期间转满目标角度。这里测试的是仿真。'),
    'g1flip/README.md','g1flip/browser.csv');
  if(id==='g1-cem-walk')return row(t('Unitree G1 · Contact gait','宇树 G1 · 触地步态'),
    t('The baseline moved at least 2.16 m in all four runs but made no qualifying foot switches. The contact gait passed 4/4 with 32 switches per run. One start was also used in search. The other three were held out.',
      '基线四次都前进至少 2.16 米，合格换步均为零。触地反馈版 4/4 通过，每局换步 32 次。其中一个初态用于搜索，另三个是留出初态。'),
    t('The same scoring rule gave eight matching verdicts on published, native and browser measurements. Final forward distance differed by up to 1.46 cm between native and Chrome. Individual contact loads differed by up to 230.65 N and landing times by up to 6 ms.',
      '以同一规则判定，八次仿真的公开记录、原生和浏览器结果一致。原生与 Chrome 的最终前进距离最多相差 1.46 厘米，单脚瞬时载荷最大相差 230.65 N，落脚时刻最大相差 6 毫秒。'),
    'g1-cem-walk/README.md','g1-cem-walk/results.csv');
  if(id==='dyno-g1')return row(t('G1 · Four Dyno programs on 20 starts each','G1 · 四个 Dyno 程序各测 20 个开局'),
    t('Chrome and native MuJoCo agreed on the result and stopping step in all 80 runs. Sonnet, Opus and Fable finished 20/20 each, averaging 47.89, 34.72 and 24.02 m. Haiku fell in 20/20 and averaged 1.02 m.',
      'Chrome 与原生 MuJoCo 的 80 次结果和终止步数一致。Sonnet、Opus、Fable 各完赛 20/20，平均前进 47.89、34.72、24.02 米。Haiku 20 次均跌倒，平均前进 1.02 米。'),
    t('Across 617,889 physics steps the largest difference in a pelvis coordinate was 1.33 × 10⁻¹⁰ m. Each agent had one development session. The simulated ankles and two waist joints allow more torque than specified for hardware.',
      '617,889 个物理步中，骨盆单轴坐标最大差为 1.33 × 10⁻¹⁰ 米。每个智能体各有一轮开发机会。仿真里的踝关节和两个腰部关节的扭矩上限高于真机标称值。'),
    'dyno/README.md','dyno/results.csv');
  if(id==='g1-996')return row(t('G1 · 12 directions and 8 push times','G1 · 12 个方向与 8 个时机'),
    t('In our scene, the posted function recovered in 96/96 trials at 30 N, 96/96 at 40 N and 93/96 at 60 N. We applied each force at the pelvis for 100 ms. The author reported 61/96 at 60 N in a separate setup.',
      '在本站场景中，每次对骨盆施力 100 毫秒。公开函数在 30、40、60 牛下分别恢复 96/96、96/96、93/96 次。原作者在另一套设置下报告 60 牛恢复 61/96 次。'),
    t('We use Lixin Xu’s G1 model with foot friction 0.8. The pelvis must stay at least 0.45 m high. In the last two seconds, forward speed must average 0.20–0.40 m/s and mean sideways speed must stay within ±0.15 m/s.',
      '本站采用 Lixin Xu 的 G1 模型，足底摩擦系数为 0.8。判据为骨盆始终不低于 0.45 米，末两秒平均前向速度 0.20–0.40 米/秒、平均侧向速度在正负 0.15 米/秒以内。'),
    'g1-996/README.md','g1-996/trials.csv');
  if(id==='g1walk')return row(t('G1 · 38 s automatic run','G1 · 38 秒自动行走'),
    t('Given identical observations, all 551,000 joint targets matched Python exactly. The browser also ran all 19,000 steps independently. Its lowest pelvis height was 0.748 m.',
      '输入相同的观测时，551,000 个关节目标与 Python 逐项相同。浏览器独立仿真也走完了 19,000 步，骨盆最低高度为 0.748 米。'),
    t('The physics runs differ in floating-point rounding. The largest target difference was 1.04 × 10⁻⁷ rad. We checked the published command sequence in simulation. Manual driving and hardware remain untested by this comparison.',
      '两套物理求解器的浮点舍入有差异，关节目标最大偏差为 1.04 × 10⁻⁷ 弧度。这里只核对作者给定的指令序列，手动操作和真机表现另计。'),
    'g1walk/README.md','g1walk/check.mjs',t('Comparison code','核验程序'));
  if(id==='dexcuber')return row(t('DexCuber · Two Wuji hands','DexCuber · 双舞肌手'),
    t('The first solve takes 1,944 physics steps. Across nine tests all 147 final position components and every check matched the original solve loop.',
      '默认局面需要 1,944 个物理步。九次测试中，末态 147 个位置分量和所有验收结果都与原程序一致。'),
    t('Both runs reached 158/160. Chrome missed #18 and #134, the archive #24 and #159. They agreed on 156 outcomes. The wrists and state observations are idealized.',
      '同为 158/160，但浏览器第 18、134 局失败，作者记录第 24、159 局失败，逐局一致 156 次。使用理想化手腕和仿真真值。'),
    'dexcuber/README.md','dexcuber/held-out.csv',t('160 scrambles','160 局明细'));
  if(id==='myo-reach'&&task==='myo-arm')return row(t('MyoArm · Moving fingertip targets','MyoArm · 移动指尖目标'),
    t('On 96 paths without noise, direct control, feedback and nine rehearsals passed 21, 78 and 79. With Gaussian action noise σ = 0.01 they passed 14, 77 and 71. Every tracked sample must stay under 12.5 mm.',
      '同一组 96 条路径，无噪声时直接开环、实时反馈和九轮预演开环分别通过 21、78 和 79 条。动作加 σ = 0.01 的高斯噪声后分别通过 14、77 和 71 条。所有计分拍都须小于 12.5 毫米。'),
    t('The browser recomputes every rehearsal, then resets for scoring. On Eight #24 the best practice sequence falls outside the limit after noise. Live feedback still passes. The inset is a projection. Scoring uses all three axes.',
      '浏览器现场积分每一轮预演，再从头计分。八字 #24 的最佳预演序列加噪后越界，反馈仍通过。小图显示投影，判分采用完整三维距离。'),
    'myo-arm/README.md','myo-arm/episodes.csv',t('585 runs','585 局明细'));
  if(id==='myo-reach'&&task==='myo-body')return row(t('MyoFullBody · Reach while standing','MyoFullBody · 站姿伸手'),
    t('On the same 256 targets the published, native and Chrome results agree. Feedback holds 254 and open loop holds 251. The fingertip must stay within 25 mm for all 15 final ticks.',
      '同样的 256 个目标，作者、本机原生和 Chrome 结果逐一相符。反馈通过 254 个，开环通过 251 个。末 15 拍指尖须逐拍距目标小于 25 毫米。'),
    t('Both modes also ran one fixed and 16 extra targets. All 54,600 tick verdicts match. Feedback commands differ by up to 0.00000418 on identical input. The browser loads the original model from PyPI and uses the published response table. Its offline search was not released.',
      '两种策略另测各一个固定目标、16 个额外目标。共 54,600 拍达标判定全同。同输入反馈动作差最大 0.00000418。页面从 PyPI 读取原模型并运行已公开的响应表，离线搜索过程未发布。'),
    'myo-body/README.md','myo-body/episodes.csv',t('546 runs','546 局明细'));
  if(id==='myo-reach')return row(t('MyoHand · Five fingertip targets','MyoHand · 五个指尖目标'),
    t('The author, native Python and Chrome passed the same 252 of 256 random starts. All five errors together must stay below 62.5 mm for the last 15 steps. Only 56 starts also held every tip below 20 mm.',
      '作者、原生 Python 与 Chrome 在相同的 252 组随机目标上通过，共测 256 组。末 15 步五指合并误差须一直小于 62.5 毫米，其中 56 组还能让每根手指始终小于 20 毫米。'),
    t('Including one fixed and 16 additional starts, all 27,300 step verdicts agreed. Given identical observations the 39 actions matched exactly. The browser runs the published controller and response tables. The offline search was not released.',
      '另加一组固定目标与 16 组新开局，逐步判定共 27,300 次，全部一致。同一观察下 39 路动作逐项相同。页面运行公开的控制器和响应表，作者未公开离线搜索过程。'),
    'myo-hand/README.md','myo-hand/episodes.csv',t('273 starts','273 组明细'));
  if(id==='code2control')return row(t('Code2Control · Dex5-S','Code2Control · Dex5-S'),
    t('The hand has 22 actuated joints. Compare fixed plans and feedback on two ball sizes, a pen and four bulbs. The one-handed cube solver uses feedback.',
      '这只手有 22 个驱动关节。双球有两种尺寸，灯泡有四种规格，两者和转笔均可对比固定计划与反馈控制。单手还原魔方使用反馈控制。'),
    t('At seed 0, all 15 nominal verdicts matched native runs. The timed plan for 34 mm balls dropped a ball at 3.42 s. Both cube runs solved in 31 quarter turns. The clock includes planning time, which varies by device.',
      '标准环境种子 0 的 15 组任务，浏览器和原生运行的判定全部相符。34 毫米双球在开环下 3.42 秒掉球。魔方两端均转动 31 次，每次 90°。用时包含实际规划耗时，随设备而变。'),
    'code2control/README.md','code2control/verification.json');
  if(id==='dex5s-pair')return row(t('Dex5-S · Grip and rotation','Dex5-S · 留球与转圈'),
    t('The published plan turned 747.01° in native MuJoCo and lost a ball at 161.81° in Chrome. Running the same search in WebAssembly gave a new plan that turns 740.50° here.',
      '同一套原动作在原生 MuJoCo 转过 747.01°，在 Chrome 转到 161.81° 时丢球。用同一搜索算法在网页物理引擎重算，得到一组可转 740.50° 的新动作。'),
    t('Across 11 conditions the new plan kept both balls once on the clock and nine times with feedback. Each completed two turns once. On the native plan those counts were 2, 11 and 2 each.',
      '11 种条件下，网页新动作的定时版保住双球 1 次，反馈版 9 次，各转满两圈 1 次。原生版本分别保住 2 次和 11 次，各转满两圈 2 次。'),
    'baoding/README.md','baoding/browser.json',t('Browser runs','浏览器记录'));
  if(id==='cyberdex')return row(t('CyberDex · Four timed motions','CyberDex · 四种定时手内操作'),
    t('All 52 entry conditions passed in native Python and Chrome. The four nominal runs gave identical joint targets at every 2 ms step. On 72 additional tests the verdicts agreed in 71 cases.',
      '本机 Python 与 Chrome 均通过全部 52 个入选条件。四项标准运行每 2 毫秒的关节目标逐值相同。另有 72 个扩展条件，其中 71 个判定一致。'),
    t('A ball with a 3 mm smaller radius left the native hand at 11.4 s and stayed in the browser hand. Contact trajectories vary across builds. Each controller has 63 bytes of CMA-ES coefficients. Simulation only.',
      '球半径减小 3 毫米时，本机在约 11.4 秒脱手，浏览器保留到结束。编译环境可影响接触轨迹。每项含 63 字节 CMA-ES 搜索系数，只测仿真。'),
    'cyberdex/README.md','cyberdex/checks.json',t('All 124 conditions','124 项逐条件结果'));
  if(id==='wuji'&&task==='dice')return row(t('Wuji · Paired die releases','舞肌 · 翻骰子配对测试'),
    t('The same 256 seeds drove Lite and Paced at two release scales. With double offsets, Lite cleared the rolling test on 249 starts, up from 245. Paced cleared the strict test on 185, down from 230.',
      'Lite 和 Paced 都使用同一批 256 个开局，分别测试两档偏移。偏移加倍后，Lite 的连续翻转通过数从 245 升到 249，Paced 的严格通过数从 230 降到 185。'),
    t('All 1,024 verdicts match the published simulations and native MuJoCo. Chrome had small rounding differences in two runs. Only the starting position and yaw offsets change. The hand follows a timer. Hardware is untested here.',
      '1,024 局仿真判定均与作者记录及原生 MuJoCo 一致，Chrome 有两局出现浮点尾差。对照只改变初始位置和偏航角的偏移。两套程序都只看时间，本组未测实机。'),
    'wuji/README.md#paired-release-test','wuji/paired.json',t('Trial summary','核对摘要'));
  if(id==='wuji')return row(t('Wuji · Two balls and a die','舞肌 · 双球与骰子'),
    t('From the same validation start, Clock makes 1.26 turns and loses the balls. Pinky makes 50.62 turns in 60 s. We compared 20 runs across all four programs, checking every command, state and contact summary against native MuJoCo.',
      '同一个验证起点，Clock 转 1.26 圈后掉球，Pinky 在 60 秒内转 50.62 圈。四个程序共核对 20 次运行，逐步比较了原生 MuJoCo 的控制量、状态和接触摘要。'),
    t('The 512 paired test trials belong to the authors. The browser computes the selected trial from its seed. Noise and delay draws are fixed for each release.',
      '512 组配对测试来自作者。网页根据起点实时仿真。每个起点的噪声和延迟采样固定。'),
    'wuji/README.md','wuji/native.json',t('Native runs','原生记录'));
  if(id==='dex-keypoints')return row(t('Dex5-S · Synthetic keypoints','Dex5-S · 合成关键点'),
    t('Chrome matched all six published rewards over 12,960 frames. On the test split the static, curl and full predictors scored 24.6978, 42.4776 and 67.0925. The largest applied-angle difference from native Python was 2.23 × 10⁻¹⁵ radians or less.',
      'Chrome 在 12,960 帧上复现了全部六个得分。静态、屈伸和完整版在测试集分别得到 24.6978、42.4776 和 67.0925 分。与原生 Python 相比，关节角最大差值小于 2.23 × 10⁻¹⁵ 弧度。'),
    t('These are synthetic gestures and MuJoCo forward kinematics. The tests cover no camera tracking, motor dynamics or physical contact. Choosing a single hand or gesture gives a subset score.',
      '这里只验证合成手势与 MuJoCo 正向运动学，不涉及相机跟踪、电机动力学或物理接触。选择单个手型或动作时显示子集得分。'),
    'dex-keypoints/README.md','dex-keypoints/report.json');
  if(id==='revo91')return row(t('Revo3 · One byte per joint','Revo3 · 每个关节一个字节'),
    t('Chrome matched all 130,000 native steps, including 2,730,000 motor commands. The 91-byte controller made 11.62 turns from the original start and passed all ten offsets with 10.30–12.28 turns.',
      'Chrome 和原生程序的 130,000 个模拟步完全一致，包含 2,730,000 个电机指令。91 字节版在原始开局转了 11.62 圈，十个偏移开局全部通过，净转 10.30 至 12.28 圈。'),
    t('These 20 s runs use MuJoCo 4.2.0 and skip the first 0.4 s of rotation. Low amplitude and static are separate controls. The 103-byte program uses a different engine and counter.',
      '实验使用 MuJoCo 4.2.0，每次 20 秒，前 0.4 秒不计圈。小振幅和静态是单独的对照。103 字节版使用不同的引擎和计圈方法。'),
    'revo91/README.md','revo91/report.json');
  if(id==='ball')return row(t('Revo3 · Joint commands and motion','Revo3 · 关节指令与运动'),
    t('Python and the browser matched exactly on 210,000 motor commands and all 10,000 samples of position and velocity. The 10 s script made 2.78869 turns. Changing one bit of the thumb byte gave 0.13259 turns in 5,000 matching steps.',
      'Python 与浏览器的 210,000 个电机指令、10,000 步位置和速度逐项完全一致。原脚本运行 10 秒，转了 2.78869 圈。只改拇指编码的一位，转数就降到 0.13259 圈，5,000 步仍与 Python 一致。'),
    t('We continued the same loop to 20 s and measured 5.75509 turns. The author reports 5.74. The source does not specify how turns were counted.',
      '把同一循环延长到 20 秒，我们测得 5.75509 圈，作者报告 5.74 圈。公开脚本没有给出圈数的计算方法。'),
    'ball/README.md','ball/native.py',t('Native test','原生核验'));
  if(id==='green-j')return row('Green J · MuJoCo 4.2.0',
    t('Nine programs face three palettes on twelve YQ layouts. The simulator changes only paint. The head and wrist images come from each live scene.',
      '9 份程序分别在 12 个 YQ 布局和 3 套配色下运行。仿真只更换涂色，头部与腕部图像来自实时场景。'),
    t('On independent starts, Chrome and native agreed on all 324 decisions, including 216 passes. Only 28 runs matched in length. The study released 324 records without the original starts.',
      '原研究发布了 324 条记录，未附原始开局。这里另选开局，Chrome 与原生 324 局成败一致，各通过 216 局。仅 28 局步数相同。'),
    'green-j/README.md','green-j/verification.json');
  if(id==='pochen-jepa')return row('Po · 38,671 B · Rust · MuJoCo 4.2.0',
    t('Five tasks, 3,000 public starts. Po and native each pass 2,996. Chrome passes 2,995. All three pass every standard and development trial.',
      '五项任务公开 3,000 个开局，作者与原生各通过 2,996 局，Chrome 通过 2,995 局。三者在标准集和开发集都全过。'),
    t('Rust decisions run as Wasm. A worker replaces the native thread and ports the evaluator. WebGL pixels can differ. Under wider perturbations, only native passes marker #350 and only Po passes cube #495.',
      'Rust 决策编译为 Wasm，工作线程替换原生线程并移植评分逻辑。WebGL 像素存在差异。加大扰动后，插笔 #350 仅原生通过，方块 #495 仅作者通过。'),
    'pochen-jepa/README.md','pochen-jepa/trials.csv');

  if(id==='jepa4993')return row('Liu · R6 · 4,993 B · MuJoCo 4.2.0',
    t('R6 passed all 7,000 published starts in both native Python and Chrome. Verdicts, step counts, camera requests and action phases matched the published logs.',
      'R6 在原生 Python 和 Chrome 都通过了 7,000 个公开开局。各局判定、步数、相机请求和动作阶段与作者记录一致。'),
    t('The same program requests RGB for five tasks. WebGL and MuJoCo Wasm produce different pixels and control values. The 216 paired development starts are scored separately.',
      '五项任务共用同一份程序，按需读取 RGB。WebGL 与 MuJoCo Wasm 的像素和指令数值有差异。216 对开发开局另计。'),
    'hlr6/README.md','hlr6/trials.csv');

  if(id==='jepa2265'||id==='jepa1593')return row('Brian × JEPA RGB',
    t('Both programs ran on the same 17 starts across five tasks. Chrome matched all 34 published verdicts and per-camera image counts, including four starts where the programs disagreed.',
      '两份程序分别运行同一组 17 个起点，覆盖五类任务。Chrome 的 34 次结果和各相机取帧数均符合公开记录，含两个程序结果不同的四个起点。'),
    t('Control counts matched exactly in 15 runs. The largest difference was four 2 ms commands. The WebGL camera can differ from native OpenGL. These selected cases do not estimate success rates.',
      '15 次的指令数完全相同，其余最多相差四条指令，共 8 毫秒。WebGL 与原生 OpenGL 的像素可能不同。这些选定样本不用于估算成功率。'),
    'jepa2265/README.md','jepa2265/verification.json');

  if(id==='jepa-jiufeng'&&task==='jepa'&&['fixed','side','reset_only','reset'].includes(revision))
    return row(t('INTACT · 384 letter layouts','INTACT · 384 个换位布局'),
      t('Native MuJoCo and Chrome matched all 1,536 published outcomes. On the same 384 starts, fixed assignments passed 89, choosing by position alone passed 46, retraction alone passed 156 and both changes passed 378.',
        '原生 MuJoCo 和 Chrome 均与作者的 1,536 局判定一致。同样的 384 个开局，固定分工通过 89 次，只按抓点分工通过 46 次，只增加撤臂通过 156 次，两项合用通过 378 次。'),
      t('The policy reads one archived RGB image. MuJoCo recomputes every movement and checks the final placement five times. Across the four versions, 1,327 command traces matched after rounding and 209 differed.',
        '策略读取一张原始开局图。MuJoCo 重新计算每次运动，最后连续检查五次。量化后的指令摘要有 1,327 局吻合，209 局存在差异。'),
      'jepalive/arms/README.md','jepalive/arms/trials.csv');
  if(id==='jepa-jiufeng')return row('PiPER · Trinkle × INTACT',
    t('Chrome matched native MuJoCo on the outcome and duration of all 15 runs, including 12 published starts and three extra pairings. Fourteen runs also matched every Python line visit and camera timestamp.',
      'Chrome 与原生 MuJoCo 的 15 次实验结果及时长全部一致，含 12 个公开组合和 3 个额外配对。其中 14 次的 Python 执行行序列和相机时间戳也逐项一致。'),
    t('The WebGL camera can change edge pixels. The largest trigger shift was 0.70 s. Ten runs matched all rounded final metrics, and one matched every actuator value. These examples cover four tasks.',
      'WebGL 相机的边缘像素可能不同，触发时刻最大相差 0.70 秒。10 次的末态指标按原精度取整后全部一致，1 次的所有执行器指令完全一致。这里核对四类任务。'),
    'jepalive/README.md','jepalive/verification.json');
  if(id==='fivedemos')return row(t('Five Demos · 3,072 trials','Five Demos · 3,072 次实验'),
    t('The browser matched every published verdict, failed check, command count and duration. The two failures in the high-noise cube task are included.',
      '每次实验的成败、失败原因、动作指令数和仿真时长均与原始记录一致，包括高噪声下方块任务的两次失败。'),
    t('All reported numbers matched in 1,963 trials. The largest differences were 0.03107 mm and 0.07206°. Individual contact paths can differ.',
      '1,963 次实验的全部报告值完全一致。位置最大偏差 0.03107 毫米，角度最大偏差 0.07206°。接触过程可能有差别。'),
    'fivedemos/README.md','fivedemos/episodes.csv');
  if(id==='emnist')return row(t('EMNIST Letters · 650 bytes','EMNIST 字母 · 650 字节'),
    t('Desktop NumPy and Chrome returned the same winning rows and letters for all 20,800 images. They got 18,692 right with the images upright and 2,787 in file orientation.',
      '本机 NumPy 和 Chrome 对全部 20,800 张图逐张给出了相同的获胜行和字母。转正后答对 18,692 张，按文件方向直接输入则为 2,787 张。'),
    t('Pyodide normally uses 32-bit integer powers here and gets 441 right. We widened just the exponents to 64 bits to reproduce the original run. The author published the weights without explaining the search.',
      'Pyodide 默认用 32 位整数幂，只答对 441 张。我们仅将指数向量改为 64 位整数，重现原结果。作者公开了权重，尚未说明怎样搜索得到它们。'),
    'emnist/README.md','emnist/browser.json',t('Results and digests','结果与摘要'));
  if(id==='hog979')return row('Jiufeng Li · HOG · 979 B',
    t('Native Python and Chrome matched the published prediction on all 10,000 MNIST test images, both with and without stops. Each got 9,870 right. Explore all 130 errors, starting at #320.',
      'MNIST 的 10,000 张测试图中，原生 Python 和 Chrome 的原程序及单步版均与作者的预测逐张一致，答对 9,870 张。从 #320 开始可查看全部 130 个错例。'),
    t('The author fit 2,880 weights with labeled examples. We checked inference. The largest score difference was below 1.8 × 10⁻¹³. Your drawings are separate.',
      '作者用带标签的数据拟合 2,880 个权重。这里核对推理，得分最大绝对差小于 1.8 × 10⁻¹³。现场手写样本单独运行，不计入测试集。'),
    'hog979/README.md','hog979/results.csv',t('Per-image predictions','逐张预测'));
  if(id==='hl-lab-handwriting')return row(t('Panda + Allegro · Writing','Panda + Allegro · 拾笔书写'),
    t('The author passed 140/140 local simulation trials. Chrome passed 140/140 on the same seeds. Independent native runs passed 12/12, one per target. The largest native and browser score difference on those 12 was 0.056 points.',
      '作者本地仿真通过 140/140，Chrome 在相同种子上通过 140/140。另按每张目标图的第一个种子独立运行原生环境，通过 12/12。这 12 局中原生与浏览器最大分差为 0.056 分。'),
    t('The frozen 7,559-byte file expands to 13,507 bytes of Python. The browser runs that program and the original evaluator using MuJoCo 3.15. The policy sees delayed estimates of pen pose. The pressure display comes from the evaluator. These seeds are public and do not count as fresh tests.',
      '7,559 字节的冻结提交展开为 13,507 字节的 Python 程序。浏览器用 MuJoCo 3.15 执行该程序与原评测逻辑。策略能看到有延迟的笔位姿估计，压力显示来自评测器。这里复测的是公开种子，不能算作独立新测试。'),
    'inkpanda/README.md','../docs/lab/inkpanda/pairs.json',t('Per-trial results','每局结果'));
  if(id==='inkmatch')return row('InkMatch · Omniglot',
    t('Pocket got 1,660 of 1,880 fresh queries right in Chrome. The default NumPy path matched every published Pocket choice on that set. Three review flags changed. The 8 bytes cover only 16 fitted coefficients.',
      '在 1,880 道新图题中，Chrome 的 Pocket 答对 1,660 题。默认 NumPy 的首选逐题与原表相同，复核标记有 3 处变化。8 字节只计 16 个拟合系数。'),
    t('Over all 5,480 queries, default Chrome changed 10 of 16,440 choices and 8 Pocket flags. With the optional 832 B Arm64 power table, all choices and flags agreed with native Python and the archive. Some costs still differed. Drawings made here have no answer key.',
      '三套共 5,480 题。默认 Chrome 有 10 个首选和 8 个 Pocket 复核标记与原表不同。另用 832 字节 Arm64 幂表对照时，16,440 个首选和全部复核标记均与原生及原表一致，部分代价仍有差别。现场手写没有标准答案。'),
    'inkmatch/README.md','inkmatch/results.json',t('Numerical comparisons','数值对照'));
  if(id==='ftlc')return row(t('catethos · two C classifiers','catethos · 两个 C 分类器'),
    t('On 10,000 MNIST test images, native C, the original browser modules and the author’s predictions agreed image by image. The single view got 9,912 right. The four-view version got 9,641.',
      'MNIST 公开测试集 10,000 张，原生 C、原版浏览器模块与作者预测逐图一致。单视角答对 9,912 张，四视角答对 9,641 张。'),
    t('Six more four-view runs covered 90°, 180° and 270° at centers 13.5 and 14 with grayscale up to 255. All predictions held. These checks cover the published settings. The author used the test set during development.',
      '另核对四视角版在中心 13.5 和 14、旋转 90°、180°、270°、灰度上限 255 下的六组测试，预测均未变。结论仅限上述设置。作者开发时参考过测试集。'),
    'ftlc/README.md','ftlc/rotations.json',t('Results and digests','结果与摘要'));
  if(id==='ink396')return row('EvoCode · 396 B · NumPy + SciPy',
    t('Chrome reproduced 5,000 images from the original inputs. All 3,920,000 grayscale bytes matched Python. We also checked the noise, curve and pixel coordinates.',
      'Chrome 根据原始输入生成 5,000 张图像。3,920,000 个灰度字节全部与 Python 一致。另核对了噪声、曲线和像素坐标。'),
    t('The original evaluator reproduced all four development rewards and the final test reward of 0.94613. It compares batches of generated and real images. A single sample has no reward.',
      '原评测器复现了四版开发奖励，终版测试奖励为 0.94613。评分比较一批生成图与真图的分布，单张图没有这个分数。'),
    'ink396/README.md','ink396/browser.json');
  if(id==='mnist')return row(t('MNIST · Ten classifiers','MNIST · 十种分类程序'),
    t('All 100,000 predictions matched the original programs. On 1,317 of the 10,000 test images at least two disagree. All ten miss 52 images.',
      '10 个程序在 10,000 张测试图上的 100,000 个预测都与对应原程序一致。1,317 张图出现分歧，52 张全部答错。'),
    t('With the same 86 B weights, pass two corrects 66 first guesses and spoils 58. The separately fitted 79 B program gets 28 more right than the 86 B program.',
      '固定 86 字节版的权重，第二轮纠正 66 张，改错 58 张。独立拟合的单轮 79 字节版比双轮 86 字节版多答对 28 张。'),
    'compact/README.md#mnist','compact/digits.json',t('Counts and digests','计数与校验值'));
  if(id==='cifar100')return row(t('CIFAR-100 · Learned rules','CIFAR-100 · 规则分类器'),
    t('The WebAssembly and JavaScript port matched all 10,000 published predictions under Node. It got 7,207 right (72.07%) and repeated all 2,793 errors.',
      '用 Node 运行 WebAssembly 和 JavaScript 版本，10,000 张测试图的预测逐张与作者一致。答对 7,207 张（72.07%），也复现了全部 2,793 个错例。'),
    t('Chrome reran the first 36 images and all 14 close calls within five points. All 5,000 class scores matched Node. The byte count covers the original x86 program and weights.',
      'Chrome 另测前 36 张图，以及前两名分差不超过 5 分的全部 14 张图。5,000 个类别分数均与 Node 一致。字节数包含原版 x86 程序和权重。'),
    'cifar100/book/README.md','cifar100/book/verification.json',t('Counts and digests','计数与校验值'));
  if(id==='sketch-4kb')return row(t('Sketch 4 KB · Quick, Draw!','草图补全 · Quick, Draw!'),
    t('All 309,936 generated points matched the original Node runner across 4,500 tests at its two-decimal precision. Only visible strokes reach the program.',
      '在 4,500 个测试中，按原作 Node 脚本保留两位小数，全部 309,936 个生成点一致。程序只收到可见笔迹。'),
    t('Distance measures geometric error. Lower is better. Recognition at 25%, 50% and 75% visible ink was 52%, 73% and 84% in the author’s report. We did not rerun the recognizer. Free drawing uses the author’s iterative loop.',
      '距离衡量几何误差，越小越好。显示 25%、50%、75% 墨迹时，作者报告识别率为 52%、73%、84%。此处未复跑识别器。手绘采用作者的逐笔续画循环。'),
    'sketch-4kb/README.md','sketch-4kb/results.json');
  if(id==='offline-browser')return row(t('Heuristic Computer Use · Offline workbench','Heuristic Computer Use · 离线工作台'),
    t('Chrome matched the published and native verdicts, answers, events and CSV content on all 288 runs. Round 2 passed 84 of 96. Both later versions passed 96. All 72 target-color masks matched.',
      '288 次运行中，Chrome 的判定、答案、事件和 CSV 内容均与发布记录及原生复测一致。第二轮通过 84/96，后两版各 96/96。72 次目标颜色的逐像素匹配结果均相同。'),
    t('Only synthetic pages run. Browser timing changed 56 action sequences relative to the release. All clicks, fills, selections and canvas requests agreed. Two covered boards had different RGB pixels.',
      '只使用合成页面。与发布记录相比，56 次运行的读页或等待次数不同，点击、填表、选择和画布请求都一致。两次被弹窗遮住的画布存在 RGB 像素差异。'),
    'offline-browser/BROWSER.md','offline-browser/browser.json');
  if(id==='penlogic')return row(t('PenLogic · BIG-Bench Hard','PenLogic · BIG-Bench Hard'),
    t('Browser and native Python matched on the author’s 1,080-question split. The frozen solver got 698 right, with 349 abstentions. Removing the expanded labels gave 692. Qwen3.5-0.8B got 408 in the saved direct-answer run.',
      '浏览器和原生 Python 在作者自定的 1,080 题上逐项统计一致。冻结版答对 698 题，弃答 349 题。移除扩展词表后答对 692 题。作者存档中的 Qwen3.5-0.8B 直接回答答对 408 题。'),
    t('Rename two people and the frozen solver drops from 120/120 to 0/120 on swaps. The separate follow-up parser keeps 120/120. The five short examples are outside the scored split.',
      '交换题仅改两个人名，冻结版从 120/120 降至 0/120。后续独立解析器仍为 120/120。画面上的五类短例不计入评测。'),
    'penlogic/README.md','penlogic/results.json');
  if(id==='lambda-star')return row(t('λ-Star · Offline command check','λ-Star · 离线指令核对'),
    t('On 1,460 fixed inputs from training seed 700900009, the browser matched native Python for both policies. Final matched all 427 non-empty lists and all 1,033 empty lists from the archive. Mid matched 144 non-empty lists and 791 empty ones, for 935 matches.',
      '用训练样本 700900009 的 1,460 份固定输入重算，两版浏览器输出均与原生 Python 一致。Final 与记录逐步相同，含 427 份非空列表和 1,033 份空列表。Mid 相同的 935 步含 144 份非空列表和 791 份空列表。'),
    t('A match includes command order and steps with no commands. No game engine runs. Decisions cannot affect future inputs or measure win rate. The authors’ 59 wins in 60 held-out games are a separate result.',
      '核对含指令顺序，也计入双方都没有指令的步骤。这里没有运行游戏引擎，决策不改变后续输入，无法衡量胜率。作者另有 60 局留出测试获胜 59 局的成绩。'),
    'lambda-star/README.md','lambda-star/results.json');
  if(id==='nlp-rules')return row(t('SaladDay · English to Chinese','SaladDay · 英译中'),
    t('Chrome and Node agreed on 186 parses. The release translated both sentences in 16 of 21 public pairs. The minute rule fixed one pair and broke a time substitution.',
      'Chrome 与 Node 的 186 次解析一致。发布版答对了 21 组公开句对中的 16 组。新增分钟规则修正了一组译文，也破坏了一组时间替换。'),
    t('The public tests cover 42 sentences and 9 substitutions. The two private tests and the separate corpus of 9,003 sentences were unavailable.',
      '公开测试包括 42 句和 9 组替换。未公开的两套试题和另行收集的 9,003 句语料未计入。'),
    'nlp-rules/README.md','nlp-rules/results.json');
  if(id==='promptpo')return row('PromptPO · Gymnasium v5',
    t('Rounds 1 and 5 started from 64 seeds in each of six tasks. Chrome and native Python agreed on all 768 resets and stopping steps. Swimmer and Hopper matched through 256,000 steps. Reacher returns differed by up to 4.45 × 10⁻¹⁵.',
      '六项任务的第 1、5 轮程序各从 64 个种子出发。Chrome 与原生 Python 的 768 局初始观测、停止步数和原因均一致。游泳与单腿跳共 256,000 步的动作和观测逐值相同。伸臂的整局回报差不超过 4.45 × 10⁻¹⁵。'),
    t('With default NumPy, 25 of 64 Ant comparisons changed winner and HalfCheetah returns differed by up to 744.57. The optional Arm64 math check matched actions and scores on all 256 of these runs. This evaluates released controllers in simulation.',
      '默认 NumPy 下，蚂蚁的 64 组比较有 25 组胜负变化，半身猎豹的整局回报最多相差 744.57。切到 Arm64 数值对照后，这两项共 256 局的动作和回报均一致。这里检验的是已发布控制器在仿真中的表现。'),
    'promptpo/BROWSER.md','promptpo/browser.json',t('Six-task comparison','六项对照'));
  if(id==='exoplanet')return row(t('Transit vetting · 1,534 targets','凌星候选筛选 · 1,534 个目标'),
    t('Four original NumPy programs agreed with their expanded traces on all 6,136 decisions. Chrome and native Python reproduced all four F1 and AUC results. The largest absolute score difference was 0.000707 or less.',
      '四个 NumPy 原作与展开计算的 6,136 次判定全部一致。Chrome 和原生 Python 复现了四组 F1 与 AUC，原始分数最大绝对差小于 0.000707。'),
    t('Only the four folded flux arrays enter the programs. The 141 B formula returned four NaN scores. These failed the strict comparison and counted as 0 only for ranking. The disk sketch illustrates timing with fixed radii.',
      '程序只读取四组折叠光变。141 B 公式产生 4 个 NaN，严格比较均为假，仅在排名时记作 0。圆盘以固定半径示意时序。'),
    'exoplanet/README.md','exoplanet/browser.json',t('Per-line check','逐行核对'));
  if(id==='ethanol-window')return row(t('EthanolLevel · 500 test spectra','乙醇浓度 · 500 条测试光谱'),
    t('Chrome fits 470 ridge coefficients from 504 training scans and matches all 500 published R05_02 decisions. It gets 479 labels right. The training and test sets use different bottle types.',
      'Chrome 用 504 条训练光谱拟合 470 个岭回归系数，500 条测试预测逐项匹配 R05_02 发布结果，其中 479 条正确。训练集和测试集使用不同瓶型。'),
    t('This seven-line comparison was highlighted after testing. The preselected R19_04 model got 477 right. The bottle is a schematic. The plot shows measured readings indexed from zero.',
      '七行对照版本在测试后被选为展示实例。预先选定的主模型 R19_04 答对 477 条。瓶子是示意图，曲线显示从零编号的实测读数。'),
    'ethanol-window/README.md','ethanol-window/verification.json');
  if(id==='evolved-nir')return row(t('Evolved NIR · 79 measured spectra','Evolved NIR · 79 条实测光谱'),
    t('Each spectrum has three targets. Across six input conditions all 1,422 predictions matched the author’s JavaScript exactly. Native Python used the same correction branches and differed by at most 0.000037 in the original target units.',
      '每条光谱有三个目标，六种输入条件共 1,422 次预测，结果与作者的 JavaScript 完全一致。原版 Python 采用相同的校正分支，按各目标原单位计，最大差值低于 0.000037。'),
    t('Inference only, using the published fitted state. The original verdict was KILL. Holdout error exceeded the 25% increase allowed over cross-validation for moisture and density.',
      '使用发布的拟合状态核对推理。原报告总判定为 KILL，水分、密度两项的留出误差较交叉验证的增幅超过 25%。'),
    'evolved-nir/README.md','evolved-nir/results.json');
  if(id==='table-grid')return row(t('Table structure · two predictors','表格结构 · 两版程序'),
    t('On 10 crops and two original programs, Chrome matched all 20 native results down to the boundary pixels and merged cells. On Regional totals, the smaller program found all eight merges. The larger found four.',
      '在 10 张表格上分别运行两版原程序，Chrome 与原生 Python 的 20 次结果逐条边界和合并格一致。在地区汇总图上，小程序找对全部 8 处合并，大程序只找到 4 处。'),
    t('These selected examples measure execution agreement. The larger program recovered 40.09% of grids exactly in the author’s three-dataset study. It does not read cell text.',
      '精选图只核对实现是否一致。作者在三个数据集上测得大程序的整表完全正确率平均为 40.09%。程序不识别文字。'),
    'table-grid/README.md','table-grid/results.json');
  if(id==='langid')return row(t('Language ID · 20 languages','语种识别 · 20 种语言'),
    t('Both original implementations and the browser returned the same 2,368 labels. Of those, 2,212 were correct.',
      '两个原始实现和浏览器返回了完全相同的 2,368 个预测，其中 2,212 个与真实语言相符。'),
    t('The check uses the author’s held-out text. For new text the program counts the matching character patterns on your device.',
      '核对使用作者留出的测试文本。输入新句子时，程序在你的设备上重新统计匹配的字符组合。'),
    'compact/README.md#language-id','compact/check_langid.py',t('Verification code','核验代码'));
  if(id==='emg')return row('micro-emg2pose · 16 × 2 kHz',
    t('On 283 Meta mini windows, Chrome matched all 56,600,000 angles from the original JavaScript bit for bit. Double-precision NumPy differed by at most 6.67 × 10⁻¹⁶ rad. Mean error was 12.55° versus 13.07° for holding the initial pose.',
      'Meta mini 中 283 个窗口的 56,600,000 个角度均与原 JavaScript 逐位一致，与双精度 NumPy 的最大误差不超过 6.67 × 10⁻¹⁶ 弧度。平均误差为 12.55°，保持初始姿势为 13.07°。'),
    t('All 30 recordings are validation data. The author reports 53,886 separate test windows. The 3D hand illustrates angles. Synthetic pulses test the program.',
      '30 份记录都来自验证集。另行报告的 53,886 个测试窗口来自作者评测。三维手模型只示意关节角，合成方波只用于自检。'),
    'emg/README.md','emg/proof.json');
  if(id==='algodig')return row(t('AlgoDig · Chinese words','AlgoDig · 中文词识别'),
    t('Whole-word and regional Fisher got 477 and 496 of 530 held-out clips right. The regional model fixed 23 errors and made 4 new ones. Chrome matched all 1,094 ten-word rankings from local Python, including 13 order tests and 4 WAV conversions.',
      '在 530 条留出录音上，整词和分段 Fisher 分别答对 477 和 496 条。分段版改对 23 条、改错 4 条。另含 13 次倒序和 4 种 WAV 转换，Chrome 与本机 Python 的 1,094 组十词排名全部一致。'),
    t('We refitted Chinese models only. Archive and ID hashes and per-word error counts match the release. Cepstral file hashes differ. The author gives no per-clip Fisher predictions.',
      '只重训中文模型。原始压缩包与录音编号的哈希、各词错误数都能对上公开记录。倒谱文件哈希不同，作者没有公布逐条 Fisher 预测。'),
    'algodig/README.md','algodig/results.json');
  if(id==='wake-score')return row(t('Micro · Marvin and 你好小智','Micro · Marvin 与你好小智'),
    t('On 4,890 Speech Commands v0.02 recordings at two amplitudes, all 9,780 browser scores agreed with native NumPy to within 6.1 × 10⁻¹². With 11 Marvin positives, the local AUC was 96.71% for PCM16 and 98.09% after division by 32,768.',
      '4,890 条 Speech Commands v0.02 录音按两种幅度计分。浏览器的 9,780 个分数与原生 NumPy 的最大绝对差小于 6.1 × 10⁻¹²。以其中 11 条 Marvin 为正例，原始 PCM16 的 AUC 为 96.71%，除以 32,768 后为 98.09%。'),
    t('The post reports 94.6% on an unspecified split. The separate Chinese C99 engine matched native C at all 538,470 frames, including four locally synthesized clips. No device test was performed.',
      '原帖报告 94.6%，未说明样本划分。独立的中文 C99 检测器包括四条本地合成语音，538,470 帧均与原生 C 一致。未测试真机。'),
    'wake-score/README.md','wake-score/results.json');
  if(id==='kws')return row(t('swagshaw · 10 commands, silence and other words','swagshaw · 十个口令、静音和其他词'),
    t('Chrome and native Python returned the same complete ranking for 24 recordings and 4 generated signals. The largest difference across the 12 final scores was about 0.000033. The model matched 23 of the 24 recording labels.',
      '24 段录音和 4 个合成信号在 Chrome 与原生 Python 中的完整排序一致。12 项最终分数的最大差值约为 0.000033。模型判对了 24 段录音中的 23 段。'),
    t('These clips are selected from Speech Commands v0.01. The author reports 95.96% class-balanced accuracy on a separate v2 test set of 4,890 examples.',
      '这里的录音选自 Speech Commands v0.01。作者报告在另一份包含 4,890 条样本的 v2 测试集上取得 95.96% 的类别平衡准确率。'),
    'kws/README.md','kws/verification.json');
  if(id==='hedo')return row(t('HeDO · Cloth dynamics','HeDO · 布料动力学'),
    t('The 24 × 24 sheet hangs from two pins for 150 steps. At five checkpoints every displayed vertex matched the original in the same runtime. The final low point differed by 1.84 mm between browser and native NumPy.',
      '双角悬挂的 24 × 24 网格推进 150 步。五个检查点的所有显示顶点在同一运行环境下都与原程序一致。浏览器和本机 NumPy 的最终最低点相差 1.84 毫米。'),
    t('For the 40 × 40 sheet, all 150 frames matched the original WebAssembly driver. At the last step 218 vertices pressed on the sphere. Trace stops show the calls into WebAssembly.',
      '球体接触的 40 × 40 网格共 150 帧，均与原版 WebAssembly 驱动一致。最后一步有 218 个顶点对球体施力。逐行执行显示调用 WebAssembly 的位置。'),
    'hedo/README.md','hedo/verified.json');
  if(id==='sentiment-zh')return row(t('Chinese reviews · 9,997 weights','中文评论 · 9,997 项权重'),
    t('The browser runs the original JavaScript with trace hooks. Across 10,525 inputs its decisions, weights and individual contributions agreed with Python. This checks implementation parity.',
      '浏览器运行带记录点的原版 JavaScript。10,525 条输入的判断、权重及逐项贡献均与 Python 一致。这项测试核对实现是否相符。'),
    t('On 863 reviews after removing test overlaps with training, the author reports 774 correct binary predictions. Switching on abstention can withhold a prediction.',
      '排除与训练集重复和近似重复的评论后，作者报告在余下 863 条中二分类答对 774 条。开启拒判时可以不返回正负面判断。'),
    'sentiment-zh/README.md','sentiment-zh/verified.json');
  if(id==='pulse-filter')return row(t('Pulse detection and denoising · Python','脉冲检测与降噪 · Python'),
    t('On 60 streams from unseen devices the detector matched 507 of 515 onsets, with 8 false alarms. Mean delay was 41.9 ms. On 60 shifted streams F1 fell from 0.984 to 0.900.',
      '在未见设备的 60 段信号里，515 次事件中命中 507 次，误报 8 次，平均延迟 41.9 毫秒。另 60 段偏移信号上 F1 从 0.984 下降到 0.900。'),
    t('On 24 held-out denoising streams the mean absolute error fell from 11.073 to 5.681 with U. The browser and native Python agreed on all 576,000 detector decisions and to within 7 × 10⁻¹³ on 115,920 filtered readings.',
      '在 24 段降噪留出信号中，U 把平均绝对误差从 11.073 降到了 5.681。网页与原生 Python 的 576,000 次检测一致，115,920 次滤波输出误差均小于 7 × 10⁻¹³。'),
    'pulse-filter/README.md','pulse-filter/verified.json');
  if(id==='pywake-steering')return row(t('5,840 B · Two wind farm controllers','5,840 B · 两组风场对照'),t('Over all 192 holdout3 farms, steering produced 3.16% more energy on average. The gain exceeded 0.001% in 188. On #7065, directly facing the wind won by 0.0011%.','留出集 3 的 192 个风场平均多发电 3.16%，其中 188 个的增益超过 0.001%。在第 7065 号风场，直接迎风多发电 0.0011%。'),t('In 7,224 paired intervals, the browser and native PyWake agreed within 0.000001 MW on total power. The two real layouts each show a simulated two-hour slice.','7,224 个配对时段内，浏览器与原生 PyWake 的总功率差小于 0.000001 兆瓦。两个实地布局各展示两小时仿真。'),
    'pywake-steering/README.md','pywake-steering/verified.json');
  if(id==='kori-recommend')return row(t('Learning from clicks','从点击中学习'),t('17 policies × 512 seeds × 3 worlds. Each makes 3,072 recommendations and observes only the response to the selected topic.','17 种策略、512 个种子、3 种偏好变化。每组推荐 3,072 次，只能看见所选主题带来的反馈。'),t('80,216,064 choices, clicks and updates match the original synthetic traces. The cold-start comparison is separate.','与作者的模拟记录逐次核对，80,216,064 次选择、点击和更新一致。冷启动单独展示。'),
    'kori-recommend/README.md','kori-recommend/verified.json');
  if(id==='tiny-vad-hl')return row(t('Voice activity · 30 ms','语音活动 · 30 毫秒'),t('Across 24 Speech Commands recordings and one joined clip, Chrome and Python made the same 1,686 decisions. The two detectors disagreed on 42 of the 781 frames in the original clips.','用 24 段 Speech Commands 录音及一段拼接音频核对，Chrome 与 Python 的 1,686 次判断一致。两个检测器在单段录音的 781 帧中有 42 帧判断不同。'),
    t('The recordings have word labels. Measuring detection accuracy would require speech boundaries for each frame.','录音提供的是单词标签。评估语音检测准确率还需要逐帧标注的语音边界。'),
    'tiny-vad-hl/README.md','tiny-vad-hl/verified.json');
  if(id==='ding-g1')return row(t('G1 · Track C','G1 · 动作跟踪 C'),t('Across eight simulations Chrome and native Python matched over 21,045 control cycles and 84,180 physics steps. The C2 reference is a separate local input.','8 组仿真的 21,045 个控制周期、84,180 次物理积分已对照 Chrome 与原生 Python。C2 参考动作需从本地载入。'),
    t('C2 averaged 14.47 mm of joint position error over 19.16 s in nominal conditions. Push and noise together triggered the tilt limit at 14.70 s in both runs.','C2 在标准工况下运行 19.16 秒，关节平均位置误差 14.47 毫米。推力和噪声同时施加时，两端均于 14.70 秒触发倾斜上限。'),
    'ding-g1/README.md','ding-g1/verified.json');
  if(id==='push-alphabet')return row(t('Push Alphabet · CPU preview','拼字 · CPU 预览'),t('For HI, seed 0, the two blocks settled 6.7 and 6.8 mm from their targets after 138 planning steps. The final errors and scores matched the native run.','HI、种子 0 的两块字母在 138 次规划后距目标分别为 6.7 和 6.8 毫米。终点误差及评分与原生程序一致。'),
    t('The preview simulates two pusher tips and the blocks. Testing robot reach, collisions between arms and joint limits requires the full robot setup.','预览仿真两个推头和字母块。要验证机械臂的可达性、双臂碰撞和关节限位，需要运行完整的机器人环境。'),
    'push-alphabet/README.md','push-alphabet/verified.json');
  if(id==='tiny-shift-mnist')return row(t('81 integer shifts','81 种整数平移'),t('Chrome and Python agreed on all 3,240,000 predictions. The 358 B program gets 9,595 of 10,000 original images right. It gets 9,480 right at every offset from −4 to +4 in both axes.','Chrome 与 Python 的 3,240,000 次预测完全一致。358 B 程序在 10,000 张原图里答对 9,595 张。有 9,480 张在横纵各 −4 至 +4 像素的全部平移下都答对。'),
    t('The reference accuracy uses the entire MNIST test set. The authors also consulted this set during earlier experiments.','基准使用完整的 MNIST 测试集。作者在早期实验中也看过这批测试样本。'),
    'tiny-shift-mnist/README.md','tiny-shift-mnist/native.json');
  if(id==='kori-language')return row(t('When to stop reading','何时停止阅读'),t('Across 9,368 messages, Chrome and Python agreed on the prefix label, length and full-text label every time. The rule read 27.58 characters on average on the first set and 26.04 on the second.','在 9,368 条文本中，Chrome 与原版 Python 的前缀判断、停读位置和全文判断逐条一致。两组平均读取 27.58 和 26.04 个字符。'),
    t('The reader got 2,116/2,368 and 6,133/7,000 correct. The same detector with the full text got 2,212 and 6,348. Character count excludes the cost of rescoring each prefix.','按需读取分别答对 2,116/2,368 和 6,133/7,000。相同检测器读取全文分别答对 2,212 和 6,348。字符数没有计入反复匹配各前缀的计算开销。'),
    'kori-language/README.md','kori-language/verified.json');
  if(id==='kori-racing')return row(t('CarRacing · 50 Hz','模拟赛车 · 50 Hz'),t('All 124 runs matched the published results. Across 102,333 decisions the sampled pixels, controls and car poses matched the Python reference.','124 次运行的结果均与作者记录一致。102,333 次决策的采样像素、控制量和车身位姿与 Python 对照吻合。'),
    t('V0 finished 17 of 24 shared tracks within 1,000 steps. V4 finished all 24. Only V4 ran on the other 76 tracks, completing 99/100 in total.','同样 24 条赛道，限时 1,000 步。V0 跑完 17 条，V4 全部完成。另 76 条只有 V4 的发布记录，合计完成 99/100。'),
    'kori-racing/README.md','kori-racing/verified.json');
  if(id==='kori-metaworld')return row(t('Meta-World · eight tasks','Meta-World · 八项任务'),t('The browser and Python chose identical actions on 448,000 shared observations. Running independently, they agreed on all three success checks in 892/896 trials.','对同样的 448,000 次观测，浏览器和 Python 输出相同动作。两端独立运行时，892/896 次试验的三项成功判定全部吻合。'),
    t('The checks ask whether the robot ever hit the goal, finished there and held it for the final 50 steps. Four trials differed in closed loop.','分别检查是否曾达标、终点是否达标、最后 50 步能否持续达标。闭环运行有四次试验判定不同。'),
    'kori-metaworld/README.md','kori-metaworld/verified.json');
  if(id==='backer-go2')return row(t('Go2 · terrain and pushes','Go2 · 地形与侧推'),t('The author reports 97 upright finishes on 100 held-out starts. Only 80 met all of the walking criteria.','作者在 100 个留出开局中记录到 97 次站稳完赛，80 次满足所有行走条件。'),
    t('Chrome, native MuJoCo and the author agreed on all 100 pass/fail decisions. Nine starts differed in the rounded measurements. The largest difference in body position was 14.03 cm.','Chrome、原生 MuJoCo 和作者的 100 个开局判定全部一致。9 个开局的指标取整后仍有差异，机身位置最大偏差为 14.03 厘米。'),
    'backer-go2/README.md','backer-go2/verified.json');
  if(id==='kori-grid')return row(t('MiniGrid & BabyAI','MiniGrid 与 BabyAI'),t('Nine tasks × 100 starts with two or three policy versions. All 2,400 trials agree with the published scores. Browser and native Python return the same 158,533 actions.','9 项任务，每项 100 个开局，分别测试 2 或 3 个版本。全部 2,400 局与公开分数一致。浏览器与原生 Python 的 158,533 个动作相同。'),t('The original 7 × 7 observations, instructions and room states match at every step. This checks the released seeds.','逐步核对原始 7 × 7 观测、任务指令和房间状态。验证范围是公开种子。'),
    'kori-grid/README.md','kori-grid/verified.json');
  if(id==='kori-mapf')return row(t('Multi-agent path finding','多机器人路径规划'),t('Compare three planning orders on two warehouse scenarios and a 32 × 32 map from Moving AI. Robot counts range from 100 to 340.','两组仓库场景与一张 32 × 32 的网格地图，来自 Moving AI。对比 3 种规划顺序，机器人数量从 100 到 340。'),t('For these nine plans, 1,950 routes and 281,946 positions match native C++. The original judge accepted all nine plans.','这 9 组规划共 1,950 条路径、281,946 个位置，与原生 C++ 一致，均已通过原版判题。'),
    'kori-mapf/README.md','kori-mapf/verified.json');
  if(id==='tinytts')return row(t('tinyTTS · Two languages','tinyTTS · 中英文合成'),
    t('The 98,237-byte Python program synthesizes sound at 16 kHz. It reads the text and builds a waveform locally.',
      '98,237 字节的 Python 程序读取文字，在本机生成 16 kHz 波形。'),
    t('WAV bytes, unit boundaries and trace order matched native Python for all six phrases. “你好世界” gives 13,696 samples and “Hello” gives 6,912. Intelligibility was not tested.',
      '六句的 WAV 字节、音段边界和执行顺序均与原生 Python 一致。“你好世界”生成 13,696 个采样点，“Hello”生成 6,912 个。未评估听辨率。'),
    'tinytts/README.md','tinytts/verified.json');
  if(id==='tts993')return row(t('Mandarin · Tone-marked pinyin','普通话 · 带声调的拼音'),
    t('The 993-byte synthesizer reads phonetic symbols. A separate frontend converts numbered pinyin to those symbols.',
      '993 字节合成器读取音标，独立的前端把数字标调的拼音转换为音标。'),
    t('With NumPy seed 12, WAV bytes, syllable boundaries and trace order matched native Python for all five phrases. “ni3 hao3 shi4 jie4” produces 15,250 samples at 16 kHz.',
      '将 NumPy 种子设为 12 后，五句的 WAV 字节、音节边界与执行顺序均与原生 Python 一致。“ni3 hao3 shi4 jie4”生成 15,250 个 16 kHz 采样点。'),
    'tts993/README.md','tts993/verified.json');
  if(id==='hl-lab-parking')return row(t('Chrono · Parallel parking','Chrono · 侧方停车'),
    t('The second controller parked on all 13 archived starts in Chrono WebAssembly. Its final position differed from the author’s records by at most 5.38 cm. Small differences in braking affect the path and score.',
      '在 Chrono WebAssembly 中，第二版在 13 个存档开局全部泊车成功，终点位置与作者记录最大相差 5.38 厘米。制动差异会影响路径和得分。'),
    t('Try #80000. Round 1 times out after 180 s. Round 2 first adjusts the approach angle and parks in 27.2 s. These are simulations on selected starts.',
      '试试 #80000。第一版在 180 秒后超时。第二版先调整入库角度，27.2 秒后成功泊车。结果来自选定的仿真开局。'),
    'hl-lab-parking/README.md','hl-lab-parking/checks.json');
  if(id==='commands')return row(t('Speech Commands · Test recordings','语音口令 · 测试录音'),
    t('Chrome matched NumPy on all 6,835 listed speech clips. With ten choices, 1,918 of 2,567 target words were correct (74.72%).',
      '清单中的 6,835 段语音，Chrome 与 NumPy 的预测全部一致。在十选一的测试里，2,567 条目标口令答对了 1,918 条（74.72%）。'),
    t('The author also used 257 noise clips without publishing their offsets. The reported 70.9% balanced accuracy remains unverified.',
      '作者另用了 257 段背景噪声，没有公布截取起点，暂时无法核实原文的 70.9% 平衡准确率。'),
    'compact/README.md#speech-commands','compact/speech-list.csv',t('Clip predictions','逐条预测'));
  if(id==='yang-rod')return row(t('Aluminum rod · Independent solver','铝杆传热 · 独立求解器'),
    t('At 5 Hz the three held-out 100 °C experiments yield 18,000 errors per equation. The pooled RMSE is 8.61558 °C for diffusion, 0.48858 °C for loss proportional to temperature rise and 4.19961 °C for constant loss.',
      '按 5 Hz 计算，三次留出的 100 °C 实验每种方程产生 18,000 个误差。仅导热、按温升散热和固定散热的合并均方根误差依次为 8.61558、0.48858、4.19961 °C。'),
    t('With fixed SciPy fits, Python and Chrome agree within 10⁻⁹ °C on all 194,400 interior predictions at 5 and 1 Hz. Yang reported rounded scores. His solver is unavailable. This test supplies both outer temperature histories at a single airflow.',
      '固定 SciPy 拟合系数，Python 与 Chrome 在 5 和 1 Hz 下共 194,400 个内部预测值的差异均小于 10⁻⁹ °C。Yang 报告了舍入后的成绩，求解器未公开。实验只有一种风速，给定了两端温度记录。'),
    'yang-rod/README.md','yang-rod/results.csv',t('Errors by trial','逐次误差'));
  if(id==='battery53')return row(t('Battery health · Python','电池健康 · Python'),
    t('On 14,170 MIT test readings, mean absolute percentage error is 0.309% for the formula and 0.636% averaged over ten archived network runs. The formula has lower error on 20 of 23 cells.',
      'MIT 的 14,170 条测试记录上，公式的平均绝对百分比误差为 0.309%，归档网络十次结果的均值是 0.636%。逐块看，公式在 23 块中的 20 块上误差更低。'),
    t('The MIT filter uses capacity labels. Six cells recur in the 2018 group. No list of cells used to fit the formula is public. On 144,366 HUST readings the error rises to 5.04%.',
      'MIT 测试集的异常筛选用到了容量标签，2018 年组与它重叠 6 块。作者未列出拟合公式用过的电池。在 HUST 的 144,366 条记录上，公式的误差升至 5.04%。'),
    'battery53/README.md','battery53/cells.csv',t('Results by cell','逐块结果'));
  if(id==='tanks')return row(t('Cascaded tanks · Sensor prediction','级联水箱 · 传感器预测'),
    t('All 974 predictions and 3,896 integration slopes matched the notebook. The root mean square error against the lower sensor was 0.218923 V.',
      '974 个预测值和 3,896 次积分斜率均与原始笔记本一致。对比下水箱的真实传感器读数，均方根误差为 0.218923 伏。'),
    t('The pump input is recorded. After initialization the model predicts the lower sensor without reading it again. The upper tank has no measured level.',
      '泵的输入来自记录。初始化后模型不再读取下水箱传感器，独立往后预测。上水箱没有实测水位。'),
    'compact/README.md#cascaded-tanks','compact/check_tanks.py',t('Notebook check','原程序核验'));
  if(id==='luoject-lander')return row('Luoject · NumPy · 20 Hz',
    t('Chrome and native Python chose the same 8,937 actions across 60 flights. The saved parameters landed 29 of 30 flights with mean return 187.79. The initial parameters landed none.',
      '浏览器与原生 Python 在 60 场飞行中选出的 8,937 个动作全部一致。公开的参数成功着陆 29/30，平均回报 187.79。初始参数为 0/30。'),
    t('Seed 11135 timed out after 300 steps. The release reports 30/30 and 194.15 without naming the seeds or backend. These runs use the script’s default evaluation seeds and NumPy, where the training target requires a mean of at least 195.',
      '种子 11135 在 300 步超时。作者的评估文件报告 30/30、平均 194.15，未列出种子或后端。这里采用脚本默认评估种子与 NumPy 环境，训练目标要求平均回报至少 195。'),
    'luoject-lander/README.md','luoject-lander/results.csv',t('Flights by seed','逐局记录'));
  if(id==='rgb-gauges')return row('Acrobot · RGB 6 × 257',
    t('All 2,800 tests succeeded in Chrome and Python. Given the same 198,641 RGB inputs, every torque matched.',
      'Chrome 与原生 Python 的 2,800 局均达标。输入相同的 198,641 张 RGB 仪表图，每一拍的力矩都一致。'),
    t('Chrome matched the author on 2,798 episode lengths and 2,793 complete RGB, action and explanation digests. The study has three independent development pairs.',
      '对照作者，Chrome 有 2,798 局步数相同，2,793 局的仪表图、动作和说明完整摘要相同。独立开发重复只有三对。'),
    'rgb-gauges/BROWSER.md','rgb-gauges/browser.csv');
  if(id==='classic-golf'&&new URLSearchParams(globalThis.location?.search).get('env')==='inverted')
    return row('Policy Golf · InvertedPendulum-v5',
      t('Native Python and Chrome each scored 1,000 on all 500 leaderboard starts. On 500,000 identical inputs the float32 motor commands matched exactly. Raw dot products differed by at most 6.94 × 10⁻¹⁸.',
        '原生 Python 与 Chrome 的 500 个榜单开局都得到 1,000 分。在相同的 500,000 个输入上，转成 float32 后的指令全部一致，原始点积最大相差 6.94 × 10⁻¹⁸。'),
      t('This 25-byte entry uses its own seed range. Independent runs differed in pole angle by up to 1.97 × 10⁻⁹ rad. Manual commands affect a separate trial only.',
        '这份 25 字节的榜单程序使用独立种子集。分别执行闭环后，摆角最多相差 1.97 × 10⁻⁹ 弧度。手动指令只影响独立试验。'),
      'ip-golf/README.md','ip-golf/results.csv');
  if(id==='classic-golf')return row('Policy Golf · Gymnasium 1.4.0',
    t('Five policies, 500 starts each. Both browser runtimes matched native Python on all 2,500 verdicts and episode lengths. Given the same 519,521 observations, every applied command matched.',
      '五项各 500 个开局。两个浏览器运行环境的 2,500 局判定与终止步均和原生 Python 一致。使用相同的 519,521 组观测时，每次实际指令都相同。'),
    t('Acrobot met the return threshold 458 times. In independent runs, CartPole 300172 chose 40 different actions but kept all 500 points. Pendulum torques can differ slightly. See the separate NumPy 1.26.4 comparison in Method.',
      'Acrobot 有 458 局达到回报门槛。独立闭环中，CartPole 种子 300172 有 40 次动作不同，仍拿到 500 分。Pendulum 的力矩有微小差异。复现方法中另有 NumPy 1.26.4 对照。'),
    'classic-golf/README.md','classic-golf/results.csv');
  if(id==='classic'&&revision==='timing')return row('LunarLander · 1,024 × 21',
    t('The WebAssembly simulation and Gymnasium agreed on the landing outcome, step count and return for all 21,504 flights. The contact rule lands 567 times. A height gain of 0.35 lands 928 times, with 927 returns of at least 200.',
      '21,504 局中，WebAssembly 和 Gymnasium 的着陆判定、步数与得分一致。触地版着陆 567 次，高度系数改为 0.35 后着陆 928 次，其中 927 局累计得分达到 200。'),
    t('On 72050, all 1,681 sequences from step 117 fail. Across the panel, choosing a fixed setting with hindsight covers 745 starts. Switching among the same 16 settings raises that ceiling to 764. The gain change lies outside those settings.',
      '开局 72050 从第 117 步起尝试全部物理动作，1,681 条路径都失败。已知结局后，每局选最佳固定组合能覆盖 745 个开局。每步可在 16 种组合之间切换，上限升至 764。改高度系数超出了这 16 种组合。'),
    'lbg/satori/README.md','lbg/satori/verification.json');
  if(id==='classic'&&revision==='simple-shinka')return row('SimpleShinka · 699 B',
    t('The controller uses four torso readings to drive the hips and knees. The search favors distance. All three walkers reached the end within the extended 6,000 steps, with negative Gymnasium returns.',
      '控制器读取四个躯干观测值，驱动髋和膝关节。搜索优先考虑距离。三个开局都在延长的 6,000 步内走到终点，Gymnasium 累计奖励均为负。'),
    t('The browser and Gymnasium agreed on observations and final distance across 15,207 steps. At the usual 1,600-step limit the walkers had covered only 22.14 to 26.88 m of the roughly 84 m course.',
      '浏览器与 Gymnasium 的 15,207 步观测和三次终点距离一致。在通常的 1,600 步限制内，三次只走完约 84 米路程中的 22.14 至 26.88 米。'),
    'simple-shinka/README.md','simple-shinka/results.csv');
  if(id==='classic'&&revision==='koriwalker')return row('BipedalWalker · Kori · Box2D',
    t('On 80 terrains the landing controller finished 77 times, the fixed landing rule 72 times and the Gymnasium heuristic 6 times. Chrome and native Python agreed on all 297,074 actions, observations and rewards.',
      '80 个地形中，落脚修正版走完全程 77 次，固定落脚版 72 次，Gymnasium 自带策略 6 次。Chrome 与原生 Python 的 297,074 步动作、观测和奖励逐项一致。'),
    t('All 200 comparable study rows matched. We also tested fixed landing on the 40 replication starts. The six braking coefficients for the archived catch variant are missing. The neural TQC result is reported separately.',
      '与作者可核对的 200 局全部一致。另在 40 个复核开局上测试了固定落脚版。存档中 catch 版本缺少六个制动参数。神经网络 TQC 的结果单独列出。'),
    'koriwalker/README.md','koriwalker/results.csv');
  if(id==='classic'&&revision==='treeyeert')return row('Acrobot · treeyeert · 178 B',
    t('The original six lines and the browser chose identical actions on all 50 standard starts. For all six settings, 299 of 300 trajectories matched unmodified Gymnasium. With consistent rounding, all 634,746 actions across 7,700 runs matched.',
      '原始六行代码与网页在标准的 50 个开局上每步动作相同。六组对照共 300 局，299 局与原生 Gymnasium 完全一致。统一浮点舍入后，7,700 局共 634,746 个动作全部一致。'),
    t('Seed 1033 at 1.1 N·m with the 52-step switch finishes in 423 steps natively, while the browser reaches the 500-step limit. The corresponding averages are 93.92 and 95.46 steps. These 50 starts differ from the author’s study.',
      '力矩 1.1 N·m、阈值 52 时，种子 1033 在本机第 423 步达标，网页到第 500 步超时。这两组平均分别为 93.92 和 95.46 步。这是我们的 50 个开局，与作者的测试集不同。'),
    'lbg/README.md#six-lines-of-python','lbg/threshold.json');
  if(id==='classic')return row(t('Classic control · Five environments','经典控制 · 五个环境'),
    t('The browser matched all 750 published scores and lengths. For the walker and lander, all 287,049 steps also matched native Python on observations, actions and rewards.',
      '浏览器跑出的 750 局得分和步数均与原始记录相同。双足行走和登月器还和原生 Python 逐步比对了 287,049 步，观测、动作和奖励一致。'),
    t('The archive has no intermediate Acrobot states. The initial Acrobot rule diverged in three native runs on this Mac. The browser matched the published outcomes.',
      'Acrobot 没有公开逐步状态。在这台 Mac 上，原生 Python 的初版规则有三局偏离原始记录。浏览器结果与原始记录一致。'),
    'lbg/README.md#classic-control','lbg/browser.txt');
  if(pool?.scene==='ant')return row(t('Ant · Predictive control','四足步态 · 预测控制'),
    t('Across five starts, the browser and Python agreed on all 5,000 planning decisions, applied motor commands and cumulative rewards.',
      '在五组起点上，浏览器和 Python 的 5,000 次规划决策、实际电机指令与累计奖励均一致。'),
    t('The planner tests 96 candidate plans at each step. EnvPool uses a different controller and a separate set of starts.',
      '规划器每步测试 96 个候选方案。EnvPool 使用不同的控制器和独立的起点集。'),
    'lbg/README.md','lbg/ant-verification.json');
  if(pool?.scene==='gait')return row(t('Ant · Ten logged gaits','四足步态 · 十套历史参数'),
    t('The browser and Python implementations agreed across 50,000 steps. All 50 scores and distances matched the author’s log.',
      '浏览器和 Python 两份实现核对了 50,000 步，50 组得分和距离均与作者日志相符。'),
    t('We reconstructed these early gaits from the logged parameters. The later predictive controller has its own source and tests.',
      '这些早期步态由原始日志中的参数重建。后续预测控制器有独立公开的代码和核对结果。'),
    'lbg/README.md','lbg/gait.py',t('Parameter reconstruction','参数重建'));
  if(pool?.scene==='cheetah')return row('HalfCheetah · MuJoCo 3.6.0',
    t('The three controllers matched their published scores on five starts each. The tree planner also matched all 5,000 selected actions from Python.',
      '三个控制器分别在五个起点上与原始得分一致。树搜索选出的 5,000 个动作也逐个匹配 Python。'),
    t('These runs use seeds 100–104. The EnvPool option uses a different simulator version and 256 starts.',
      '本组使用种子 100 到 104。EnvPool 选项的仿真器版本和起点集不同，共测了 256 个起点。'),
    'mj36/README.md',pool.staged?'mj36/plan-verification.json':'mj36/episodes.json');
  if(pool?.card)return row('CARD · MuJoCo 3.3.2',
    t('In the author’s 95 N push test, Balance lasted 1,000 steps on 1,011 of 1,024 starts. Score lasted on 166. Handstand uses a smaller 6 N push and a different start.',
      '在作者的 95 牛侧推测试中，抗扰版有 1,011/1,024 局跑满 1,000 步，得分版为 166 局。倒立版使用不同的起始姿态和较小的 6 牛侧推。'),
    t('In Chrome, all 16,062 decisions across 18 runs matched the published browser worker exactly on all 17 motor commands, body poses and rewards. Use seed 74 with a side push. Score falls on step 344 and Balance reaches 1,000.',
      'Chrome 中 18 局共 16,062 个决策，17 路电机、各部位姿态和奖励逐步与原作者网页程序完全一致。选种子 74 并开启侧推，得分版第 344 步跌倒，抗扰版走满 1,000 步。'),
    'card-humanoid/README.md','card-humanoid/verification.json');
  if(pool?.walkerCPG)return row('Walker2d-v5 · MuJoCo 4.2.0',
    t('On the 50 held-out starts, Run, Walk and Reset reached 1,000 steps every time. Their mean returns rounded to 5,908.58, 2,375.53 and 5,470.62 in the author’s logs, native Python and Chrome.',
      '50 个留出开局中，跑步、走路和触地版均达到 1,000 步。原作者日志、原生 Python 和 Chrome 的三组平均回报均为 5,908.58、2,375.53 和 5,470.62，保留两位小数。'),
    t('With identical observations the five non-planning policies matched all 1,475,844 native action values. Closed-loop trajectories can diverge. Compare shows each score separately.',
      '给定相同观测，五组不带在线规划的策略与原生程序的 1,475,844 个动作分量全部一致。闭环轨迹可能分叉。点击对比可查看各自得分。'),
    'walker2d-cpg/README.md','walker2d-cpg/trials.csv');
  if(pool?.mass)return row('Walker2d-v5 · MuJoCo 3.6.0',
    t('In Chrome the adaptive controller reached step 1,000 on 87/96 starts. The base gait finished 48, the threshold controller 46 and the fixed-gain ablation 48. On the 48 heavier starts, adaptive finished 43 and the base gait 7.',
      'Chrome 中自适应控制器有 87/96 局达到 1,000 步，基础步态为 48 局，阈值法 46 局，固定增益 48 局。在 48 个增重起点上，自适应完成 43 次，基础步态 7 次。'),
    t('The author reported 85 adaptive completions. We counted 88 on native macOS. These contact simulations diverge numerically. Compare all four on your device using the same seed.',
      '原作者报告自适应方法完成 85 次，macOS 原生复测为 88 次。接触仿真存在数值差异。点击对比可在本机用同一种子重跑四组。'),
    'walker2d/README.md','walker2d/verification.json');
  if(pool)return row('EnvPool 1.4.0 · MuJoCo 3.11.0',
    t('All 11 tasks matched the published score, length and outcome on each of 256 starts. That covers 2,816 episodes.',
      '11 个任务各测 256 个起点，2,816 次运行的总分、步数和终局结果都和发布记录一致。'),
    t('On identical inputs the site code and Python differed by at most 1.81 × 10⁻¹⁴ across 2,339,427 decisions. The published file contains episode totals only.',
      '给定相同输入，网站代码与 Python 在 2,339,427 次决策中的最大动作偏差为 1.81 × 10⁻¹⁴。作者的记录只提供整局汇总。'),
    'envpool/README.md','envpool/actions.json',t('Action comparison','动作对比'));
  throw Error('Missing reproduction notes for '+id);
}

export function attachChecks(panel,options){
  const {t}=options;
  const wind=options.id==='flight-lab'&&panel.querySelector('.ar-wind');
  const race=wind?{wind:wind.value,policy:panel.querySelector('.ar-pilot').value}:null;
  const {name,match,limit,method,data,label}=evidence({...options,race});
  const toggle=panel.querySelector('.check-toggle');
  const prior=panel.querySelector('#run-checks');
  if(prior?.dataset.method===method&&prior.dataset.result===data){
    if(!race||prior.querySelector('#check-title').textContent===name)return;
  }
  const keepOpen=race&&prior&&!prior.hidden;
  prior?.remove();
  const box=document.createElement('section');
  box.dataset.method=method;box.dataset.result=data;
  box.id='run-checks';box.className='run-checks';box.hidden=true;
  box.setAttribute('aria-labelledby','check-title');
  toggle.setAttribute('aria-controls',box.id);
  toggle.setAttribute('aria-expanded','false');
  const link=(path,content)=>' <a href="'+root+'tools/'+path+'" target="_blank" rel="noopener noreferrer">'+content+' ↗</a>';
  box.innerHTML='<div><strong id="check-title">'+name+'</strong><p>'+match+'</p></div>'+
    '<div><strong>'+t('Scope','核验范围')+'</strong><p>'+limit+'</p></div>'+
    '<div class="check-links">'+link(method,t('Method','复现方法'))+link(data,label)+
    ' <a href="'+root+'REPRODUCTIONS.md" target="_blank" rel="noopener noreferrer">'+t('All experiments','全部实验')+' ↗</a></div>';
  panel.querySelector('.lab-note').after(box);
  const open=value=>{
    toggle.setAttribute('aria-expanded',String(value));
    box.hidden=!value;
    if(value)box.scrollIntoView({block:'nearest'});
  };
  if(keepOpen){box.hidden=false;toggle.setAttribute('aria-expanded','true')}
  toggle.onclick=()=>open(box.hidden);
  const escape=e=>{if(e.key==='Escape'&&!box.hidden){open(false);toggle.focus({preventScroll:true})}};
  box.onkeydown=toggle.onkeydown=escape;
}
