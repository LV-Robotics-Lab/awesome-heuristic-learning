'use strict';
const $=s=>document.querySelector(s);
const S=window.evidence, params=new URLSearchParams(location.search);
const zh=params.get('lang')==='zh',t=(a,b)=>zh?b:a;
const back='../'+(zh?'?lang=zh':'');
const gh='https://github.com/';
const repos={bnn:'Trinkle23897/beating-neural-nets',lbg:'Trinkle23897/learning-beyond-gradients',ep:'sail-sg/envpool'};
const names={lbg:'Learning Beyond Gradients',bnn:'Beating Neural Nets with Code',ep:'EnvPool 1.4.0'};
const published=key=>'https://trinkle23897.github.io/'+repos[key].split('/')[1]+'/#'+t('en','zh');
const text=str=>String(str).replace(/[&"<>]/g,c=>({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;'}[c]));
const link=(title,url,cl='')=>'<a class="'+cl+'" href="'+text(url)+'">'+text(title)+'</a>';
const archive=(key,p='',kind='blob')=>gh+repos[key]+'/'+kind+'/'+S[key]+'/'+p;
const src=(title,key,p)=>link(title,archive(key,p));
const run=(title,id,args='')=>link(title,back+(args?(zh?'&':'?')+args:'')+'#'+id,'go-link');
const notes=(title,id)=>link(title,back+'#notes-'+id);
const docs=gh+'LV-Robotics-Lab/awesome-heuristic-learning/blob/main/tools/lbg/README.md';
const bench=link(t('Verification protocol','复核方法'),docs);
const nav={studies:t('Experiments','实验'),hardware:t('Robot trials','真机试验'),grips:t('Pen spinning','转笔'),rounds:t('Go rounds','围棋各轮'),controls:'MuJoCo',atari:'Atari',vision:'CIFAR-100',discussion:t('Projects on X','X 上的相关项目'),files:t('Source files','文件索引')};
const detail=x=>'<span class="detail">'+x+'</span>';
const p=(s,cl='')=>'<p class="'+cl+'">'+s+'</p>';
const h=(x,n=2)=>'<h'+n+'>'+x+'</h'+n+'>';
const table=(labels,rows,cl='')=>'<div class="grid-wrap" role="region" aria-label="'+text(labels[0])+'" tabindex="0"><table class="'+cl+'"><thead><tr>'+
  labels.map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
function locale(){
  document.documentElement.lang=t('en','zh-CN');
  const title=t('Jiayi Weng’s experiments','Jiayi Weng 的实验');
  $('h1').textContent=title;
  document.title=title+' · Heuristic Learning';
  $('header .brand').href=back;
  $('header .home').href=back+'#collection';
  $('header .home').textContent=t('Collection','资源库');
  const button=$('.language');
  button.textContent=t('中文','English');
  button.onclick=e=>{
    e.preventDefault();
    const u=new URL(location.href);
    if(zh)u.searchParams.delete('lang');else u.searchParams.set('lang','zh');
    location.assign(u.href);
  };
  $('.eyebrow span').textContent=t('Source index','原始资料');
  $('#contents').innerHTML=Object.entries(nav).map(([k,v])=>link(v,'#'+k)).join('');
  $('#lead').innerHTML=p(t('Two essays follow a coding agent as it changes a program after seeing the results. Use this index to run a policy, compare scores or open the exact version of the source.','两篇文章都追问同一件事。编程智能体看到运行结果后，会怎样改写程序？这里可以直接运行策略、核对成绩，或打开实验对应的源码版本。'))+
    p(link(names.lbg,published('lbg'))+' &nbsp;·&nbsp; '+link(names.bnn,published('bnn')));
  $('footer').innerHTML=link(t('← Collection','← 返回资源库'),back+'#collection')+link(t('Back to top ↑','回到顶部 ↑'),'#top');
}
function studies(){
  const hl='heuristic_learning/hl_benchmark/policies/';
  const rows=[
    [src('Pong','lbg','atari/pong/heuristic_pong.py'),t('The RAM policy scored 21 with seed 0.','读取内存的版本在种子 0 上得 21 分。'),notes(t('Policy','策略'),'pong')],
    [src('Breakout','lbg','atari/breakout/heuristic_breakout.py'),t('Four settings scored 387, 507, 839 and 864. Each matched the original score and step count.','四版分别得 387、507、839、864 分，分数和步数均与原文一致。'),notes(t('Four runs','四段原片'),'breakout')],
    [src('Montezuma','lbg','atari/montezuma/heuristic_montezuma_400_policy.py'),t('The 86 recorded action macros scored 400 in 1,769 steps on seed 10001. The sequence depends on that start.','固定起点 10001 上，86 个预先录好的动作片段在 1,769 步内得到 400 分。这个序列依赖起点。'),notes(t('Recording','原录像'),'montezuma')],
    [src('ViZDoom D1','lbg','vizdoom/heuristic_vizdoom_d1_cv.py')+' · '+src('D3','lbg','vizdoom/heuristic_vizdoom_d3_cv.py'),t('The vision policies averaged 0.9441 and 557 over ten seeds each. D3 also matched all ten individual scores.','两组视觉策略各测十个种子，均分为 0.9441 和 557。D3 的十个单局得分也全部吻合。'),notes(t('Recordings','原录像'),'doom')],
    [src('Ant','lbg','mujoco/ant/heuristic_ant.py'),t('Chrome reproduced all 5,000 MPC decisions and returns, averaging 6,005.521. Ten reconstructed gaits matched all 50 logged scores and distances.','浏览器独立运行，5,000 次 MPC 决策和累计奖励均与 Python 一致，均分 6,005.521。按公开参数重建的 10 组步态，50 局得分和终点位置全部符合日志。'),run('MPC','ant')+' · '+run(t('Gait','步态'),'ant','control=gait')+' · '+notes(t('Evidence','依据'),'ant')],
    [src('HalfCheetah','lbg','mujoco/halfcheetah/heuristic_halfcheetah_v5.py'),t('With MuJoCo 3.6.0 and NumPy 2.2.6 the staged planner reproduced the published mean of 11,836.693 on seeds 100–104. The 3.15.0 and 1.26.4 pair gave 11,628.005.','在种子 100–104 上，MuJoCo 3.6.0 和 NumPy 2.2.6 复现了原文分阶段规划器的平均回报 11,836.693。换用 3.15.0 和 1.26.4，平均回报为 11,628.005。'),run('Tree MPC','envpool','control=cheetah&policy=staged&seed=101')+' · '+link(t('Protocol','实验设置'),docs+'#two-essays')],
    [src('MountainCar','lbg',hl+'mountain_car.py'),t('Momentum took 117.98 steps on average. Planning took 107.64. Both match Python on every action over 50 starts.','顺势加速平均 117.98 步，查表规划 107.64 步。50 个起点上的所有动作与 Python 一致。'),run(t('Run','运行'),'classic','env=mountain')],
    [src('CartPole','lbg',hl+'cartpole.py'),t('Both versions lasted 500 steps on every start. The new guard never fired.','两个版本每次都坚持到 500 步。新增的回中条件从未触发。'),run(t('Run','运行'),'classic','env=cart')],
    [src('Acrobot','lbg',hl+'acrobot.py'),t('Both rules and a PPO tree match all 150 published returns and lengths in Chrome. The revised rule reaches the goal on seed 1033 but times out on 1021.','初版、改进版和 PPO 蒸馏树在 Chrome 中均复现原始 150 局得分和步数。改进版在 1033 成功，在 1021 超时。'),run(t('Try 1033','试 1033'),'classic','env=acro&start=1033')+' · '+run('1021','classic','env=acro&start=1021')],
    [src('LunarLander','lbg',hl+'lunar_lander.py'),t('All 150 flights match the archive. On seed 1009 the initial rule leaves the flight area at −150.92 points. The tuned rule lands at 270.22.','150 局的步数和得分都与原记录一致。种子 1009 上，初版飞出范围，得 −150.92 分。调参版成功着陆，得 270.22 分。'),run(t('Tuned','调参版'),'classic','env=lunar&policy=tuned&start=1009')+' · '+run(t('Initial','初版'),'classic','env=lunar&policy=initial&start=1009')+' · '+run(t('Compare two flights','同局对照'),'classic','env=lunar&policy=timing&start=72050&edit=20')],
    [src('BipedalWalker','lbg',hl+'bipedal_walker.py'),t('Five rules, 50 terrains each. All 250 returns and lengths match. On seed 1025 the second gait falls at step 805. The third stays upright for all 1,600 steps.','5 个版本各跑 50 个地形，250 局得分和步数都与原记录一致。种子 1025 上，步态 2 在第 805 步摔倒，步态 3 坚持到 1,600 步上限。'),run(t('Gait 3','步态 3'),'classic','env=walker&policy=improved&start=1025')+' · '+run(t('Gait 2','步态 2'),'classic','env=walker&policy=gait2&start=1025')]
  ];
  const part2=[
    [src(t('Pen spinning','转笔'),'bnn','unitree/365b.py'),t('Choose a starting phase from a reading at release or use one fixed phase on every drop.','可以在松笔时读取一次笔的状态来选相位，也能给所有初始条件固定同一个相位。'),run(t('Run','运行'),'pen')+' · '+link('48 '+t('phases','相位'),'../essay/#phase-sweep')+' · '+link(t('Grips','握法'),'#grips')],
    [src(t('Go 6.2','围棋 6.2'),'bnn','go/6.2/start/solution.h')+' · '+src('6.3','bnn','go/6.3/selected/solution.h'),t('Against Pachi 500, the 6.3 final player won 384/512 (75%) in Weng’s tests and 358/512 in a new match with our local Pachi build. The browser can verify both series move by move.','6.3 终版在作者对 Pachi 500 的评测中胜 384/512 局（75%）。与本地编译的 Pachi 重赛，浏览器版胜 358/512 局。两组棋谱均可逐手核对。'),link(nav.rounds,'#rounds')+' · '+run(t('Play','对弈'),'go63')+' · '+run(t('Self-play','自弈'),'go')+' · '+run(t('Verify','原谱'),'go-check')+' · '+run(t('Rematch','重赛'),'go-check','player=63-selected&rival=rerun&game=1')],
    [src('CIFAR-100','bnn','cifar100/no-imports/README.md'),t('Follow a photograph through 289 pages of votes. The 1.62 MB rules program classified 7,207 of 10,000 test images correctly.','跟着一张照片看完 289 页投票。1.62 MB 的规则程序把10,000 张测试图中答对 7,207 张。'),run(t('Run','运行'),'cifar100')+' · '+link(t('Results','成绩'),'#vision')],
    [src('ImageNet','bnn','imagenet/evaluate.py'),t('Run 6.3 with its original weights. Reranking gets the terrier right but turns the salamander into a lobster. Switch to the published 6.2 or 6.3 rankings for the same photo.','用原始权重运行 6.3。重排后，梗犬识别对了，火蝾螈却被认成了龙虾。可切换到同一张照片在 6.2 或 6.3 的原始排名。'),run(t('Terrier','梗犬'),'imagenet','photo=54')+' · '+run(t('Salamander','火蝾螈'),'imagenet','photo=28')+' · '+src('Mac · CPU','bnn','prompts/imagenet/6.3/mac.md')+' · '+notes(t('Sources','资料'),'imagenet')],
    [src(t('Transfer tests','跨任务验证'),'bnn','four-cv-tasks/scores.csv'),t('Fashion-MNIST, Omniglot, CamVid and NYU Depth V2 compare features with a convolutional network.','在 Fashion-MNIST、Omniglot、CamVid 和 NYU Depth V2 上与卷积网络比较。'),run('Fashion-MNIST','four-cv','fashion=0')+' · '+run('Omniglot','omni','glyph=2')+' · '+link(t('Files','文件'),fileRoute('four-cv-tasks/'))],
    [src('EnvPool','bnn','env/README.md')+' · '+src(t('Minari pins','Minari 版本'),'bnn','env/mujoco_eval.py'),t('The Atari and MuJoCo suites use a later set of policies. The scores below keep their evaluation settings separate.','Atari 与 MuJoCo 使用了后续版本的策略，下方分别列出了测试设置。'),link('MuJoCo','#controls')+' · '+link('Atari','#atari')]
  ];
  const labels=[t('Program','程序'),t('What was checked','核对内容'),t('Explore','查看')];
  $('#studies').innerHTML=h(nav.studies)+p(t('A browser link opens a running program. Recordings belong to the authors. Local scores come from the pinned evaluators, even where there is no browser version.','“运行”链接打开浏览器程序。录像来自作者。本地复测使用对应版本的评估程序，部分实验只提供数值复测。')+' '+bench)+
    h(names.lbg,3)+p(src('site/template.html','lbg','site/template.html')+t(' supplies the layout. The ',' 负责排版。')+src(t('renderer','渲染脚本'),'lbg','render_learning_beyond_gradient.py')+
    t(' inserts the article and its appendix from the ','把文章及复现附录填入模板。正文见')+src(t('English','英文'),'lbg','learning-beyond-gradient.en.md')+
    t(' and ','和')+src(t('Chinese sources','中文源码'),'lbg','learning-beyond-gradient.md')+t('. Section A.2 gives the commands.','，命令在附录 A.2。'),'muted')+
    table(labels,rows)+p(link(t('Atari 57 · Recalculate the search results','Atari 57 · 重算搜索结果'),'#search57'))+h(names.bnn,3)+table(labels,part2);
}
function grips(){
  const seed=(n,k,label)=>run(label,'pen','seed='+n+(k?'&grip='+k:''));
  const rows=[
    ['845275','31',seed(845275,'','30.79'),seed(845275,'wide',t('Dropped · 0.56 s','掉笔 · 0.56 秒')),seed(845275,'adjusted','30.77')],
    ['845306','37',seed(845306,'','30.71'),seed(845306,'wide','30.72'),seed(845306,'adjusted',t('Dropped · 0.89 s','掉笔 · 0.89 秒'))],
    [t('Passes','成功次数'),'—','111 / 128','113 / 128','118 / 128']
  ];
  $('#grips').innerHTML=h(t('One drop, two grips','同一次落笔，两种握法'))+
    p(t('Each row starts from the same height, angle and sensor noise. Select a turn count or drop time to run it in MuJoCo. Widening the pen changes the physics. The revised program changes 62 of the 176 target angles while keeping the timing rule.','同一行的高度、朝向、传感器噪声完全相同。点击圈数或掉笔时间可在 MuJoCo 中运行。换粗笔会改变物理模型，调整版程序改了 176 个目标角中的 62 个，起始拍公式不变。'))+
    table([t('Seed','种子'),t('Tick','起始拍'),t('16 mm · original','16 mm · 原版'),t('17.6 mm · original','17.6 mm · 原版'),t('17.6 mm · adjusted','17.6 mm · 调整版')],rows,'numbers')+
    p(t('With the wider pen the new grip rescued ten drops and lost five. All 256 pass flags matched the original CPU evaluator. Six turn counts differed at two decimal places. The authors used a different set of 1,024 drops.','对粗笔，调整后有 10 次由失败变为成功，也有 5 次由成功变成失败。两组共 256 次判定与原生 CPU 评估器一致，圈数保留两位小数时有 6 次不同。作者视频使用另外 1,024 次落笔。'),'note')+
    p(src(t('Reaching for the pen','伸指接笔'),'bnn','unitree/1000b.py')+' · '+t('bingj1e uses the sideways position at release to reach toward the pen. On the same 1,024 drops at 16 mm, the count rises from 899 to 963. With a thinner 14.4 mm pen it falls from 377 to 372 in 512 trials.','bingj1e 根据松笔时的横向位置伸指接笔。在同一批 1,024 个 16 毫米开局上，成功次数从 899 提高到 963。换成 14.4 毫米细笔，512 个开局的成功次数从 377 降到 372。'))+
    p([seed(88000000,'reach-base','365 B'),seed(88000000,'reach','1,000 B'),src(t('Paired trials','配对结果'),'bnn','unitree/1000b.csv'),notes(t('Method','方法'),'pen-reach')].join(' · '),'small')+
    p(src(t('Let the pen settle','先等笔落稳'),'bnn','unitree/355b.py')+' · '+t('Gerald’s 355-byte program holds one pose for 620 ms at certain release angles. Its seven-tick poses slow the spin. On the same 1,024 starts it kept the pen 982 times. On 4,096 more drops it scored 3,890, nine ahead of the reach controller.','Gerald 的 355 字节程序在部分释放角度下先保持一个手势 620 毫秒，再以每个手势七拍的节奏慢速转笔。同一批 1,024 个开局中成功 982 次。另测 4,096 次，成功 3,890 次，比伸指版本多九次。'))+
    p([seed(88000000,'settle','355 B'),seed(88000001,'settle',t('Hold for 620 ms','等待 620 毫秒')),seed(88000001,'settle-skip',t('Remove the wait','去除等待')),src(t('All 6,656 starts','全部 6,656 个开局'),'bnn','unitree/355b.csv'),link(t('Method','方法'),docs.replace('lbg/README.md','pen/stages/README.md'))].join(' · '),'small')+
    p([src('365b.py','bnn','unitree/365b.py'),src('365b-thick.py','bnn','unitree/365b-thick.py'),link(t('All 256 trials','全部 256 次结果'),docs.replace('lbg/README.md','pen/grips.csv')),link(t('Verification','复核方法'),docs.replace('lbg/README.md','pen/README.md#changing-the-grip'))].join(' · '),'muted');
}
function controls(){
  const scenes={Ant:'ant',HalfCheetah:'cheetah',Pusher:'pusher',Reacher:'reach',Swimmer:'swim',Hopper:'hopper',Walker2d:'walker',
    Humanoid:'humanoid',HumanoidStandup:'stand',InvertedPendulum:'pole',InvertedDoublePendulum:'double'};
  const rows=S.mujoco.map(([name,anchor,author,own,n,browser])=>{
    const title=name.replace('-v5',''),key=scenes[title];
    const args='control='+key+(['ant','cheetah'].includes(key)?'&policy=envpool':'');
    return [run(title,key==='ant'?'ant':'envpool',args),String(author),browser+' / 256',
      String(own),n+' / 256',src(t('Python','源码'),'ep','envpool/mujoco/gym/heuristic.py'+anchor)];
  });
  $('#controls').innerHTML=h('MuJoCo · EnvPool 1.4.0')+
    p(t('Choose a task to run its controller. The browser generates each start from a seed, then computes the actions and physics. All 2,816 episodes matched the published unrounded return, step count and outcome. The table rounds the means.',
      '点击任务名运行控制器。浏览器从种子生成起点，逐步计算动作与物理状态。2,816 局的未舍入总回报、步数和终止类型都与作者记录一致。表中的均值做了舍入。'))+
    p([src(t('Evaluator','评估程序'),'bnn','env/mujoco_eval.py'),src(t('Author episodes','作者逐局数据'),'bnn','results/mujoco-episodes.csv'),
      link(t('Browser checks','浏览器复核'),docs.replace('/lbg/','/envpool/')),link(t('Native runs','原生结果'),docs.replace('README.md','mujoco.txt'))].join(' · '),'muted')+
    table([t('Run a task','运行任务'),t('Published mean','原文均分'),t('Chrome matches','浏览器一致局数'),t('Mac mean','Mac 均分'),t('Mac matches','Mac 一致局数'),t('Policy','策略')],rows,'numbers')+
    p(t('The Mac columns come from the original EnvPool wheel on Apple silicon. A different order of random draws changes the initial velocities of the double pendulum. The browser follows Linux x86-64 and libstdc++ on seeds 60040000–60040255. An exact match can include a fall. ',
      'Mac 两列来自在 Apple 芯片上直接运行的 EnvPool。不同标准库取随机数的顺序会改变双倒立摆初速度。浏览器按 Linux x86-64 和 libstdc++ 的顺序运行种子 60040000 至 60040255。复现也包括失败的局次。')+
      run(t('Watch Humanoid fall at step 510','看人形机器人在第 510 步摔倒'),'envpool','control=humanoid&seed=60040211'),'note')+
    p(t('Two HalfCheetah programs run without an online planner. Chrome matches the actions, rewards and observations for 10,000 steps on the same five starts. The mean returns are 4,785.301 and 14,921.292. Tree MPC scores 11,836.693. It chose the same action as Python on all 5,000 steps. Three of 7,545,000 candidate scores differed by less than 6 × 10⁻¹³.','两套 HalfCheetah 程序都不做在线规划。固定相同的五个起点，浏览器中 10,000 步的动作、奖励和观测与原程序逐值一致。两套程序平均回报分别为 4,785.301 和 14,921.292。树搜索 MPC 的五局平均回报为 11,836.693。浏览器和 Python 在 5,000 步里选出的动作完全相同。7,545,000 个候选分数中有 3 个相差不到 6 × 10⁻¹³。')+' '+run('PD–CPG','envpool','control=cheetah&policy=cpg&seed=101')+' · '+run('Gallop','envpool','control=cheetah&seed=101')+' · '+run('Tree MPC','envpool','control=cheetah&policy=staged&seed=101')+' · '+link(t('Step checks','逐步复核'),docs.replace('/lbg/','/mj36/'))+' · '+src(t('Setup','设置'),'bnn','env/halfcheetah.py')+' · '+src(t('Returns','回报'),'bnn','results/halfcheetah.csv'),'note');
}

function hardware(){
  // Keep the hardware claim tied to its original post even if the order in the essay changes.
  const byPost={
    '2139027196782244342':["walk","R1 dance","R1 舞蹈","The v0.3 controller finished dance 81 in simulation and failed both real attempts. The later v0.8 clip uses a different version.","v0.3 在仿真中跳完了 81 号舞蹈，两次真机尝试都失败。后续视频使用 v0.8。","r1"],
    '2138962703473344747':["walk","S10 + PiPER","S10 + PiPER","With keyboard speed commands, the C++ controller passed 10/10 each way on a 30° ramp and 0/10 each way on 20 cm steps. The team released a Python version.","操作者用键盘给定速度。真机运行 C++ 控制器，在 30° 坡道上下行各成功 10/10，20 厘米台阶上下行均为 0/10。团队公开了 Python 版本。","s10piper"],
    '2138860326074659049':["walk","MicroDuck","MicroDuck","A table distilled from a factory network drives the duck. Fitting the simulator to trial 15 cut yaw error on that same run from 44.6° to 0.3°.","控制表来自厂商网络。用第 15 次真机数据校准仿真器后，同一次回放的偏航误差从 44.6° 降到 0.3°。","microduck-kaiwen"],
    '2138803604438077873':["walk","G1 walking","G1 行走","The controller estimates where to place each foot, then solves for torques. Two of nine forward commands moved the robot backward.","控制器先估计落脚点，再求关节力矩。9 次前进指令中有 2 次真机后退。","g1-wbc"],
    '2138666568511082513':["walk","JetHexa","JetHexa","The open-loop tripod gait completed ten sequences. Mean leftward drift grew from 0.8° in simulation to roughly 9° on the robot.","开环三角步态完成了 10 组动作。平均向左偏航从仿真的 0.8° 增至真机约 9°。","+jethexa"],
    '2138636473536799052':["walk","Go2 avoidance","Go2 避障","Two rounds of hardware feedback changed how the LiDAR planner turns and stops. The final run cleared two obstacles and stopped at the third.","根据两轮真机反馈，作者调整了激光雷达规划器的转向和停车规则。最后一次绕过两个障碍，在第三个前停下。","go2-lidar"],
    '2138238232618054138':["walk","G1 dance","G1 舞蹈","Both feet stay planted for 18.6 seconds. A learned controller handles standing before and after the scripted dance.","18.6 秒舞蹈中双脚始终着地。前后的站立阶段由另一个训练出的控制器负责。","codetrack"],
    '2138220935148909004':["walk","ELF3","ELF3","The early hardware clip shows a person supporting the robot. The later controller passed 27/48 held-out trials in simulation.","早期视频中有人扶着真机。新版控制器的 27/48 来自仿真留出测试。","elf3"],
    '2138861594537034179':["arms","SO-101 · P + A","SO-101 · P + A","P started to the left of A in all ten v9 trials. Only P needed moving in eight. The same runs score 9/10 with the new tolerances and 7/10 with the old ones.","v9 的 10 次真机试验中，P 起初都在 A 左侧，有 8 次只需移动 P。按新容差计为 9/10，按旧容差计为 7/10。","novak-jepa"],
    '2138681036074779055':["arms","OpenETA-RL","OpenETA-RL 画羊","An agent turns supplied strokes into arm motions and checks the sheep drawing visually. No matching simulation score is available.","智能体根据给定笔画生成机械臂动作，用视觉检查白板上的羊。没有同任务仿真成绩。","+openeta-rl"],
    '2138674915750588894':["arms","Factory work","工厂双臂操作","The video shows a humanoid at a production line. The controller and trial count remain undisclosed.","视频展示人形机器人在生产线上使用双臂。控制算法和测试次数未公开。",""],
    '2138664138725351654':["arms","Bimanual tube insertion","双臂插管","The first policy passed 19/20 in Isaac Sim and 0/2 on hardware. After an agent revised it using real trial logs, the author reports 50/50 with a frozen policy and changing rack poses. The post includes no code or trial logs.","初版在 Isaac Sim 中成功 19/20，真机为 0/2。智能体根据真机日志修改程序后，作者称冻结策略、逐次改变管架位姿，连续成功 50/50。原帖未附代码或逐次记录。","+pipette-rack"],
    '2138594916179833179':["arms","LaViRA","LaViRA 抓放","Frozen vision-language models plan and locate objects. The team shows 100 demonstrations on six robots without reporting total attempts.","冻结的视觉语言模型负责规划和定位。团队展示了 6 台机器人上的 100 段演示，未给出总尝试次数。","+lavira-hw"],
    '2138528279535493449':["arms","OpenArm","OpenArm 双臂交接","The right arm could pick and place on its own. Passing an object from the left arm to the right still failed.","右臂能独立抓放物体，从左臂向右臂交接仍失败。","+openarm-skill"],
    '2138338345130578117':["arms","Cable ties","双臂操作扎带","The two arms recovered from errors after transfer from simulation. The authors give no success rates for either setting.","仿真策略迁移到真机后，双臂能从操作失误中恢复。两种环境都没有公布成功率。","+shuai-sim2real"],
    '2138328608167035006':["arms","OpenRUA","OpenRUA 桌面操作","An agent writes ROS 2 code during each task using RGB-D images. Franka completed 23/30 attempts across ten tasks.","智能体读取 RGB-D 图像，在每项任务中现场编写 ROS 2 代码。Franka 在 10 个任务中合计成功 23/30。","https://anon-openrua.github.io/trace-banana-plate-002.html"],
    '2138217762896187463':["arms","WUJI2 · Apple","舞肌二代抓苹果","The hand grasped an apple using a partial point cloud. The planner and the number of attempts remain unknown.","舞肌二代灵巧手根据局部点云抓起苹果。规划器和总尝试次数未公开。","+wuji-apple"],
    '2138102343233343809':["arms","NERO grasping","NERO 连续抓取","Each real grasp updates a LinUCB ranker for the next choice. The simulator uses a different policy.","真机用抓取结果更新 LinUCB，给下一次抓取排序。仿真运行的是另一套策略。","nero"],
    '2138098344660754743':["arms","Cube rotation","手内转方块","A lookup table maps the current and desired orientations to actions and corrections. It occupies most of the 14 MB policy.","用当前姿态和目标姿态查出手势、动作与修正量。查找表占 14 MB 策略的大部分。","+leng-cube"],
    '2138065188083339317':["arms","Cabinet task","开柜取柠檬","An LLM reads forces while the robot works. In one run it handled both a stuck latch and a dropped lemon.","大模型根据实时力反馈调整动作。在一次操作中，它先后处理了门闩卡住和柠檬掉落。","+cabinet"],
    '2138000799385137497':["arms","2×2 cube","二阶魔方","Two arms check their grips and turn a layer three times in one take. The clip gives no full-solve rate.","双臂检查抓持状态并连续完成三次转层。视频未报告完整复原魔方的成功率。","+jerry-cube"],
    '2137955092813005272':["arms","SO-101 insertion","SO-101 插槽","The early arm demo completed 30/30 round trips with 1 mm clearance per side. On ten random layouts, v1.1 scored 10/10 in sim and 9/10 on hardware. A control page restart interrupted trial 3.","早期演示中插槽每侧留 1 毫米间隙，机械臂完成 30/30 次往返。v1.1 在 10 个随机布局中仿真成功 10/10，真机成功 9/10。控制页面重启中断了第 3 次试验。","so101"],
    '2137844493449642312':["arms","Pen spinning","灵巧手转笔","A policy trained by reinforcement learning in simulation spun a pen both ways on hardware. It uses a separate controller from the 365-byte program.","在仿真中经强化学习训练的策略，在真机上完成双向转笔。它与 365 字节程序使用不同的控制器。",""],
  };
  const trials=S.hardware.map(([url,author,line])=>{
    const [group,en,cn,observation,cnObservation,target]=byPost[url.split('/').at(-1)];
    const search=[en,cn,author,url,observation,cnObservation,target].join(' ').toLowerCase();
    return {group,url,author,line,title:t(en,cn),what:t(observation,cnObservation),target,search};
  });
  const inspect=id=>{
    if(!id)return '';
    if(id.startsWith('https://'))return link(t('Trace','轨迹'),id);
    if(id.startsWith('+'))return notes(t('Details','详情'),id.slice(1));
    if(id==='g1-wbc')return run(t('Replay','回放'),id);
    return run(id==='nero'?t('Related sim','相关仿真'):t('Simulation','仿真'),id,id==='novak-jepa'?'foam=pa':'');
  };
  $('#hardware').innerHTML=h(nav.hardware)+
    p(t('What changed on real hardware? These reports from Jiayi Weng’s essay also include learned controllers and agents that write code during a trial. Select a robot to open its original post. Simulation links run separately in your browser.',
      '换到真机后发生了什么？翁家翌文中也记录了神经网络控制器和现场编程的智能体。点击机器人名称打开原帖。仿真链接会在浏览器里单独运行。'));
  chooser('hardware',t('Find a robot or author','搜索机器人或作者'),
    {all:t('All robots','全部机器人'),walk:t('Locomotion','移动与舞蹈'),arms:t('Manipulation','操作')},
    [t('Robot and post','机器人与原帖'),t('Hardware observations','真机表现'),t('Explore','更多')],
    trials,(r,q,m)=>(m==='all'||r.group===m)&&r.search.includes(q),
    r=>[link(r.title,r.url)+detail(text(r.author)),text(r.what),
      [inspect(r.target),src(t('Report','原文'),'bnn',t('beating-neural-nets.en.md','beating-neural-nets.md')+'#L'+r.line)].filter(Boolean).join(' · ')],8);
}

function goLinks(v,n,withPlay=false){
  const other=n===0?1:n-1;
  const opts='player='+v.replace('.','')+'-selected&goRound='+n;
  const compare=run('R'+n+' vs R'+other,'go63',opts+'&goCompare='+other+'&goPly=8');
  return withPlay?compare+' · '+run(t('Play','对弈'),'go63',opts+'&goSide=1&goPly=0'):compare;
}
function goRows(){
  return Object.entries(S.rounds).flatMap(([v,list])=>list.map(([first,code,w],n)=>{
    const prev=list[n-1];
    const kind=!prev?'initial':code!==prev[1]?(w!==prev[2]?'both':'code'):(w!==prev[2]?'weights':'same');
    return {v,n,first,kind,source:'go/'+v+'/rounds/'+String(n).padStart(3,'0')+'.h',weights:w?'go/'+v+'/'+w:''};
  })).sort((a,b)=>a.n-b.n);
}
function goMatch(r,q,mode){
  if(mode!=='all'&&mode!==r.v&&mode!==r.kind)return false;
  // R9, 009 and 6.3 R9 all refer to exact rounds.
  const parts=q.match(/^(?:(6\.[23])\s+)?r?\s*(\d+)$/);
  if(parts)return (!parts[1]||parts[1]===r.v)&&Number(parts[2])===r.n;
  return r.v===q||r.source.includes(q)||r.weights.includes(q);
}
function rounds(){
  const all=goRows();
  const kinds={initial:t('Starter','初版'),code:t('Code only','只改代码'),weights:t('Weights only','只改权重'),
    both:t('Code and weights','代码与权重都变了'),same:t('Same player','棋手未变')};
  $('#rounds').innerHTML=h(nav.rounds)+
    p(t('Weng published the C++ player from every round, including retests. Compare adjacent rounds on the same eight-move opening, or play Black from an empty board.',
        '翁家翌公开了每一轮的 C++ 棋手，包含重复测试。可以用同样的八手开局比较相邻两轮，也可以从空棋盘执黑对弈。'))+
    p(t('In 6.2, ','在 6.2 中，')+goLinks('6.2',149)+
      t(' keeps the code fixed and changes the weights. In 6.3, ',' 只换了权重，代码相同。在 6.3 中，')+goLinks('6.3',10)+
      t(' changes the code with the same weights.',' 则只换了代码，权重相同。'),'muted');
  chooser('rounds',t('Find a round, e.g. 6.3 R9','搜索轮次，如 6.3 R9'),
    {all:t('All rounds','全部轮次'),'6.2':'6.2','6.3':'6.3',...kinds},
    [t('Round','轮次'),t('Change from previous round','相对上一轮的变化'),t('Original files','原始文件'),t('Go board','棋盘')],
    all,goMatch,({v,n,first,kind,source,weights})=>[
      v+' · R'+n,kinds[kind]+(first===n?'':detail(t('First seen in R','首次出现于 R')+first)),
      src('C++','bnn',source)+(weights?' · '+src(t('Weights','权重'),'bnn',weights):''),goLinks(v,n,true)
    ],10);
}
function fileRoute(q){
  return '?'+new URLSearchParams({...(zh?{lang:'zh'}:{}),file:q})+'#files';
}
function chooser(id,label,modes,columns,data,match,row,n=12){
  const container=$('#'+id);
  const field=document.createElement('div'), display=document.createElement('div'), buttons=document.createElement('div');
  field.className='chooser';
  field.innerHTML='<input type="search" placeholder="'+text(label)+'" aria-label="'+text(label)+'"><select aria-label="'+t('Filter','筛选')+' '+id+'">'+
    Object.entries(modes).map(([k,v])=>'<option value="'+k+'">'+text(v)+'</option>').join('')+'</select>';
  buttons.className='pages';
  buttons.innerHTML='<button type="button">← '+t('Previous','上一页')+'</button><span role="status"></span><button type="button">'+t('Next','下一页')+' →</button>';
  container.append(field,buttons,display);
  const [input,select]=field.children,[prev,status,next]=buttons.children;
  const param={files:'file',rounds:'round',hardware:'robot'}[id]||'game';
  let page=0;
  const refresh=()=>{
    const needle=input.value.trim().toLowerCase();
    const results=data.filter(a=>match(a,needle,select.value));
    const count=results.length, start=page*n;
    status.textContent=(count?(start+1)+'–'+Math.min(count,start+n):'0')+' / '+count;
    prev.disabled=page===0;
    next.disabled=start+n>=count;
    display.innerHTML=count?table(columns,results.slice(start,start+n).map(row),id==='atari'?'numbers':''):p(t('No matches. Try a shorter search.','没有匹配项。请试试更短的关键词。'),'muted');
    if(id==='atari')for(const tr of display.querySelectorAll('tbody tr')){
      Array.from(tr.cells).forEach((cell,i)=>{cell.dataset.label=columns[i]});
    }
  };
  const search=()=>{
    page=0;
    const u=new URL(location.href);
    if(input.value)u.searchParams.set(param,input.value);else u.searchParams.delete(param);
    if(select.value!=='all')u.searchParams.set(param+'Mode',select.value);else u.searchParams.delete(param+'Mode');
    u.hash=id;
    if(location.protocol!=='file:')history.replaceState(null,'',u);
    refresh();
  };
  input.setAttribute('aria-label',label);
  input.value=params.get(param)||'';
  const mode=params.get(param+'Mode');
  if(Object.hasOwn(modes,mode))select.value=mode;
  input.oninput=select.onchange=search;
  prev.onclick=()=>{if(page){page--; refresh()}};
  next.onclick=()=>{page++; refresh()};
  refresh();
}
function searches(){
  const el=$('#search57');
  const dir='atari/atari57/';
  const rows=Object.entries(S.searches).sort(([a],[b])=>a.localeCompare(b,'en'));
  // Two group means and maxima per game, followed by the published PPO baselines.
  const stats=rows.map(([name,[random,range,x,xMax,r,rMax,ppo,clean]])=>{
    const norm=value=>(value-random)/range;
    return {name,random,range,x,xMax,r,rMax,
      values:[norm(x),norm(r),norm(Math.max(x,r)),norm(Math.max(xMax,rMax)),ppo,clean]};
  });
  const titles=[t('RGB · 3 runs','RGB · 3 次平均'),t('RAM · 3 runs','RAM · 3 次平均'),
    t('Higher of the two means','两组均值取高'),t('Best of six runs','六次取最高'),'OpenAI Baselines PPO2','CleanRL EnvPool PPO'];
  const aggregate=titles.map((name,i)=>{
    const values=stats.map(row=>row.values[i]).sort((a,b)=>a-b);
    return [name,values[28].toFixed(3),values.filter(x=>x>=1).length+' / 57'];
  });
  const file=(title,stem)=>src(title,'lbg',dir+stem+'.csv');
  el.innerHTML=h(t('Atari 57 · How the score is selected','Atari 57 · 分数是怎么选的'))+
    p(t('In Learning Beyond Gradients, the author ran three searches per game using a 160 × 210 RGB frame and three with access to RAM. Each search kept its highest score. Taking the better average for each game gives a median of 0.83. Picking one winner from all six raises it to 1.18.',
      '《Learning Beyond Gradients》里，每个游戏用单帧 160 × 210 的 RGB 图像做三次搜索，允许读取内存再做三次。每次搜索保留最高分。按游戏比较两组均值，取较高者，总体中位数是 0.83。直接挑六次里的最高分，中位数升到 1.18。'))+
    p(t('A human-normalized score (HNS) of 0 is the random baseline and 1 is the human baseline. The median is the 29th value after sorting the 57 games. The two PPO rows use the published benchmark scores.',
      '归一化分数 HNS 为 0 代表随机水平，1 代表人类基准。把 57 个游戏的分数排序，第 29 个就是中位数。两组 PPO 数据取自原表。'))+
    table([t('Selection','统计方式'),t('Median HNS','HNS 中位数'),t('HNS ≥ 1','达到人类基准')],aggregate,'numbers')+
    '<div class="search-game"><label for="study-game">'+t('Inspect a game','查看单个游戏')+'</label><select id="study-game">'+
      rows.map(([name])=>'<option>'+text(name)+'</option>').join('')+'</select></div><div class="game-stats" aria-live="polite"></div>'+
    p(t('This calculation uses the author’s summary tables and inferred normalization constants. The release omits the individual search programs for this batch. The 342 searches have not been rerun. The later essay tests a separate set of ',
        '此处用作者公布的汇总表和推算的归一化常数重算。仓库未提供这批搜索逐次产出的策略，无法据此重跑 342 次搜索。后一篇文章另有一组')+
        link(t('executable policies','可执行策略'),'#atari')+t('.','。'),'note')+
    p([src(t('Search prompt','搜索提示词'),'lbg',dir+'atari57_prompt_template.txt'),
      file(t('Raw scores','分数汇总'),'atari57_env_mode_summary'),file(t('Normalization','归一化参数'),'atari57_hns_normalization_inferred'),
      file(t('Per game','逐项对比'),'openrl_atari57_per_game_hns_comparison'),file(t('Medians','中位数'),'openrl_atari57_hns_comparison_summary')].join(' · '),'muted');
  const select=$('#study-game');
  select.value=stats.some(s=>s.name===params.get('study'))?params.get('study'):'Breakout';
  const fmt=n=>Number(n.toFixed(3)).toLocaleString('en-US',{maximumFractionDigits:3});
  const update=()=>{
    const {x,r,xMax,rMax,random,range}=stats[select.selectedIndex];
    const formula=value=>fmt(value)+detail('HNS '+((value-random)/range).toFixed(3));
    el.querySelector('.game-stats').innerHTML=table([t('Input','输入'),t('Mean of three','三次均值'),t('Highest','最高分')],
      [['RGB',formula(x),formula(xMax)],['RAM',formula(r),formula(rMax)]],'numbers')+
      p('HNS = ('+t('score','原始分')+(random<0?' + ':' − ')+fmt(Math.abs(random))+') / '+fmt(range)+
        t(' · Random ',' · 随机 ')+fmt(random)+t(' · Human ',' · 人类 ')+fmt(random+range),'muted');
  };
  select.onchange=()=>{
    const url=new URL(location.href);
    url.searchParams.set('study',select.value);
    url.hash='search57';
    if(location.protocol!=='file:')history.replaceState(null,'',url);
    update();
  };
  update();
}

function arcade(){
  const section=$('#atari');
  const cols=[t('Game · source','游戏与源码'),t('Input','输入'),t('Published mean','原文均分'),
    t('Local mean','本地均分'),t('Exact scores','得分相同')];
  const data=S.atari.map(([game,mode,path,suite,reported,local,scores,agent],id)=>({
    game,mode,path,suite,reported,local,scores,agent,id,exact:scores.filter(([,a,b])=>a===b).length
  }));
  const total=data.reduce((n,d)=>n+d.scores.length,0);
  const scored=data.reduce((n,d)=>n+d.exact,0);
  const input=d=>d.mode==='Raw'?'Raw RGB':t('Standard','标准');
  const number=n=>n.toLocaleString('en-US',{maximumFractionDigits:3});
  const suite=data.filter(d=>d.agent!=null);
  const compare=key=>[1,0,-1].map(x=>suite.filter(d=>Math.sign(d[key]-d.agent)===x).length).join(' / ');
  const method=link(t('Why scores can differ','分数为何不同'),docs+'#a-one-pixel-difference');
  const tests=data.filter(d=>d.mode==='NoFrameskip'&&Object.hasOwn(S.resize,d.game));
  const matches=(d,col)=>d.scores.filter(([,score],i)=>score===S.resize[d.game][i][col]).length;
  const tested=tests.reduce((s,d)=>s+d.scores.length,0);
  const totalHits=col=>tests.reduce((s,d)=>s+matches(d,col),0);
  section.innerHTML=h('Atari · EnvPool 1.4.0')+p(link(t('Earlier experiment · 342 searches','前作 · 342 次搜索'),'#search57'),'muted')+
    p(t('We ran the author’s evaluator on 104 games. The standard policy reads four preprocessed frames. Eight games also have a policy that reads raw RGB. Each test starts with 0–30 idle frames. Atari-57 is a subset of the standard runs.',
        '我们用作者的评估程序重跑了 104 个游戏。标准策略读取预处理后的四帧图像，其中 8 个游戏另有直接读取 RGB 图像的策略。每组在开局等待 0 到 30 帧。Atari-57 是标准配置的子集。'))+
    p([src(t('Evaluation code','评估脚本'),'bnn','env/atari.py'),src(t('Original scores','原始分数'),'bnn','results/atari-openings.csv'),src('Atari-57','bnn','results/atari57.csv'),
       link(t('Local scores','本地结果'),docs.replace('README.md','openings.csv'))].join(' · '),'muted')+
    p('<strong>'+number(scored)+' / '+number(total)+'</strong>'+t(' scores matched exactly on Apple silicon. Open a count to see the seed and both scores for each start. Equal scores can come from different moves. ',
        ' 局在 Apple 芯片上得分完全相同。点击计数可核对每局的种子和两次得分。得分相同并不保证动作序列相同。')+method,'note');
  section.insertAdjacentHTML('beforeend',p(t(
    `We also tested all ${tested} starts in the ${tests.length} games with discrepancies. With fused multiply-add allowed during image resizing, ${totalHits(0)} scores matched. With it disabled, ${totalHits(1)} matched. Open a count in one of these games to switch builds. The main table keeps the stock results. `,
    `针对有偏差的 ${tests.length} 个游戏，我们用两种编译设置分别重跑了全部 ${tested} 个起点。缩放图像时允许乘加融合，有 ${totalHits(0)} 局与原分一致，禁用后有 ${totalHits(1)} 局一致。展开这些游戏的计数可切换版本。主表保留默认安装的结果。`
  )+link(t('Paired scores','逐局对照'),docs.replace('README.md','resize-panel.csv')),'muted'));
  section.insertAdjacentHTML('beforeend',p(t('Against the published Agent57 means, the original 57-game results were higher, equal or lower in ','与 Agent57 发表的均分相比，按高于、等于、低于的顺序，原文 57 项分别为 ')+
    '<b>'+compare('reported')+'</b>'+t(' games. The local counts are ',' 项，本地重跑为 ')+'<b>'+compare('local')+'</b>'+
    t('. Starting conditions and preprocessing differ across studies.',' 项。两项研究的起始条件和图像预处理不同。'),'muted'));
  chooser('atari',t('Find a game','查找游戏'),{all:t('All inputs','全部输入'),standard:t('Standard','标准'),raw:'Raw RGB',suite:'Atari-57',changed:t('Differences','有偏差')},cols,data,
    (d,q,key)=>d.game.toLowerCase().includes(q.replace(/\s/g,''))&&
      (key==='all'||key==='standard'&&d.mode!=='Raw'||key==='raw'&&d.mode==='Raw'||key==='suite'&&d.suite&&d.mode!=='Raw'||key==='changed'&&d.exact<d.scores.length),
    d=>[src(d.game,'ep',d.path),input(d),number(d.reported),number(d.local),
      '<button type="button" class="episode-count'+(d.exact<d.scores.length?' differs':'')+'" data-score="'+d.id+
      '" aria-expanded="false" aria-label="'+text(d.game+' · '+input(d)+' · '+d.exact+' / '+d.scores.length+t(' exact scores. Inspect all starts.',' 局相同。核对每个起点。'))+'">'+
      d.exact+' / '+d.scores.length+'</button>']);
  function expand(btn){
    const current=btn.getAttribute('aria-expanded')==='true';
    section.querySelector('.episode-row')?.remove();
    section.querySelector('.episode-count[aria-expanded="true"]')?.setAttribute('aria-expanded','false');
    if(current)return;
    const d=data[+btn.dataset.score];
    const row=document.createElement('tr');
    row.className='episode-row';
    const cell=row.insertCell();
    cell.colSpan=cols.length;
    const label=text(d.game+' · '+input(d)),all=t('All starts','全部起点');
    const builds=tests.includes(d)?[
      [t('Stock','默认安装'),d.exact],
      [t('Fusion allowed','允许乘加融合'),matches(d,0)],
      [t('Fusion off','禁用乘加融合'),matches(d,1)]
    ]:null;
    cell.innerHTML='<div class="episode-head"><strong>'+label+'</strong>'+
      (d.exact===d.scores.length?'':'<label><input type="checkbox"> '+t('Differences only','只看偏差')+'</label>')+
      '<button type="button">'+t('Close','收起')+'</button></div>'+
      (d.agent==null?'':p(t('Earlier RGB search, best of three','前作 RGB 三次搜索最高分')+' · '+number(S.searches[d.game][3])+
        t('　Agent57 mean','　Agent57 均分')+' · '+number(d.agent),'episode-ref'))+
      (builds?'<label class="build-picker">'+t('Local OpenCV','本地 OpenCV')+'<select>'+
        builds.map(([name,n])=>'<option>'+name+' · '+n+' / '+d.scores.length+'</option>').join('')+
        '</select></label>':'')+
      '<div class="episode-scroll" role="region" tabindex="0" aria-label="'+label+' · '+all+'"><table><thead><tr>'+
        [t('Wait','等待帧'),t('Seed','种子'),t('Published','原分'),t('Local','本地'),t('Change','差值')].map(a=>'<th scope="col">'+a+'</th>').join('')+
      '</tr></thead><tbody></tbody></table></div>';
    btn.closest('tr').after(row);
    btn.setAttribute('aria-expanded','true');
    const check=cell.querySelector('input');
    if(check)check.onchange=()=>{
      cell.classList.toggle('diff-only',check.checked);
      cell.querySelector('.episode-scroll').scrollTop=0;
    };
    const picker=cell.querySelector('.build-picker select');
    const showScores=()=>{
      const build=picker?.selectedIndex||0;
      cell.querySelector('tbody').innerHTML=d.scores.map(([seed,a,stock],i)=>{
        const b=build?S.resize[d.game][i][build-1]:stock;
        return '<tr'+(a!==b?' class="differs"':'')+'><th scope="row">'+i+'</th><td>'+seed+'</td><td>'+number(a)+'</td><td>'+number(b)+'</td><td>'+
               (b>a?'+':'')+number(b-a)+'</td></tr>';
      }).join('');
      if(check){
        check.disabled=builds?.[build][1]===d.scores.length;
        if(check.disabled){check.checked=false;check.onchange()}
      }
    };
    if(picker)picker.onchange=showScores;
    showScores();
    cell.querySelector('button').onclick=()=>{expand(btn);btn.focus()};
    cell.onkeydown=e=>{if(e.key==='Escape'){expand(btn);btn.focus()}};
    cell.scrollIntoView({block:'nearest'});
  }
  section.addEventListener('click',event=>{
    const button=event.target.closest('.episode-count');
    if(button)expand(button);
  });
}

function vision(){
  const {refs,programs}=S.article;
  const rows=programs.map(([key,bytes,val,test,j])=>[
    key==='pairs1024'?key:link(key,refs[j]),bytes.toLocaleString('en-US'),val,test
  ]);
  // Keep all 23 occurrences in the article index. Show each source once.
  const used=new Set(programs.map(row=>refs[row[4]]));
  const sources=[];
  for(const [i,label] of [
    [0,'SqueezeNet'],[1,'Wenhao Chai · SWE-bench'],[2,'Dmitry Rybin · CIFAR challenge'],
    [3,'CIFAR-100 dataset'],[4,t('Results without training photos','不带训练图的成绩')],
    [5,'ResNet-20'],[6,t('Results with training photos','带训练图的成绩')],
    [7,'Wide ResNet-28-10 · dropout'],[8,t('Published figure','原图')],
    [9,t('CIFAR-100 appendix','CIFAR-100 附录')],[18,'ResNet-164'],
    [21,'Wide ResNet and PyramidNet · AutoAugment + SAM']
  ]){
    if(used.has(refs[i]))continue;
    used.add(refs[i]);
    sources.push(link(label,refs[i]));
  }
  $('#vision').innerHTML=h('CIFAR-100')+
    p(t('The rules program gets ','规则程序把')+run(t('forest #1','森林图 #1'),'cifar100','example=1')+
      t(' right. On ','分对了，却把')+run(t('mountain #0','山景图 #0'),'cifar100','example=0')+
      t(' it chooses bridge. Inspect the last votes to see how the two scores differ.','认成了桥梁。打开最后一页投票，能看到两类分数的差距。'))+
    p(t('The 1,624,148-byte program scored 72.07% on the test set. Under Node, the browser port matched the published predictions on all 10,000 images, including the mistakes. Chrome checked 36 gallery photos and 14 close calls. All 5,000 class scores matched Node. ',
        '1,624,148 字节的程序在测试集上准确率为 72.07%。网页实现用 Node 复算了全部 10,000 张图片，预测类别与作者记录逐张一致，包括错例。Chrome 另测 36 张图库照片和 14 张比分接近的图片，5,000 个分类分数与 Node 完全相同。')+
      link(t('Verification','复核方法'),docs.replace('/lbg/','/cifar100/book/')),'muted')+
    '<details><summary>'+t('Eight published results and their sources','原文的八组成绩和出处')+'</summary>'+
    p(t('In ','在 ')+link('Beyond Model, Neural Network and LLM',published('bnn')+'-llms')+
      t(', Weng counts the bytes needed for inference, including learned weights. The photos model also carries training examples. The two pairs models use the same source file. Only the rules model runs in this gallery.',
      ' 一节里，翁家翌统计推理所需的字节数，其中包括学到的权重。photos 还携带训练样本。两个 pairs 版本共用一份代码。本站演示运行的是 rules 版本。'))+
    table([t('Program','程序'),t('Bytes','字节'),t('Validation','验证集'),t('Test','测试集')],rows,'numbers')+
    '<ul>'+sources.map(source=>'<li>'+source+'</li>').join('')+'</ul></details>';
}
function files(){
  const data=Object.entries(S.files).flatMap(([key,list])=>list.map(path=>[key,path]));
  const label={bnn:'BNN',lbg:'LBG',ep:'EnvPool'};
  $('#files').innerHTML=h(nav.files)+
    p(t('Browse the full paths in the two repositories. BNN stands for Beating Neural Nets with Code. LBG stands for Learning Beyond Gradients. The video filter includes both encodings of the same Montezuma run.','按路径查询两个仓库中的所有文件。BNN 代表 Beating Neural Nets with Code，LBG 代表 Learning Beyond Gradients。视频筛选中包含同一次 Montezuma 运行的两种编码。'))+
    '<div class="revs">'+['lbg','bnn','ep'].map(k=>link(label[k]+' · '+S[k].slice(0,7),archive(k,'','tree'))).join('')+'</div>';
  chooser('files',t('Search '+data.length+' file paths','搜索 '+data.length+' 个文件路径'),{all:t('All files','全部文件'),lbg:'LBG',bnn:'BNN',video:t('Videos','视频'),code:t('Code','代码')},
    [t('Repo','仓库'),t('Source file','源文件')],data,
    ([key,path],q,filter)=>path.toLowerCase().includes(q)&&(filter==='all'||filter===key||filter==='video'&&path.endsWith('.mp4')||filter==='code'&&/\.(py|h|c|cpp|hpp|cc|js|ts|s|sh|ipynb|rs)$/i.test(path)),
    ([key,path])=>{
      const m=key==='bnn'&&path.match(/^go\/(6\.[23])\/rounds\/(\d{3})\.(?:h|bin(?:\.xz)?)$/);
      const file=src(path,key,path.split('/').map(encodeURIComponent).join('/'));
      return [label[key],file+(m?' · '+goLinks(m[1],Number(m[2])):'')];
    },18);
}
function discussion(){
  const section=$('#discussion');
  const q='Weng’s quote',normal=['X',q];
  const groups=[
    [t('Robots and physical control','机器人与物理控制'),[
      ['locomotion-challenge',t('Real-world manipulation and locomotion','真机操作与运动控制挑战'),['Challenge','Simulation question'],false,
       t('Which details of the simulator matter when a robot grasps or walks? Weng asks for the first hardware success rate and the number of edits prompted by real runs. The usual target is 90% or better over at least ten independent trials. Failed transfers are welcome.',
         '抓取和行走上真机时，仿真里的哪些细节真正影响结果？翁家翌请大家记录首次迁移成功率和根据真机反馈修改策略的次数。通常要求至少 10 次独立真机试验，成功率不低于 90%，也欢迎分享失败案例。')],
      ['s10piper',t('S10 + PiPER · Wheels, legs and arm','S10 + PiPER · 轮、腿与机械臂'),['X','Challenge reply'],true,
       t('A robot dog takes side steps and moves its arm on the go. The team reports a successful first hardware run. The video pairs real motion with simulated values by phase. The twelve simulation lessons use a continuous loss.',
         '轮足机器狗能横移、边走边伸臂。团队报告首次上机成功。视频把真实动作与仿真数值按阶段配对，12 项仿真任务使用连续损失评分。')],
      ['jethexa',t('JetHexa · Foot speed at touchdown','JetHexa · 换脚时的速度'),['Challenge','Code'],false,
       t('The six-legged robot used to slip backward with each transfer. After a change to the foot path all ten held-out Gazebo runs passed. We matched 108,180 servo targets to the hardware logs. There is no video or independent measure of distance for those ten hardware attempts.',
         '这台六足机器人换脚时会短暂后退。修改足端轨迹后，Gazebo 留出组十次都通过了。我们逐项核对了真机日志的 108,180 个舵机目标。十次真机运行没有录像和独立位移记录。')],
      ['r1',t('Motion tracking · Unitree R1','动作跟踪 · 宇树 R1'),['Challenge reply','Hardware trials'],true,
       t('Jiahui Lei linked an earlier tracking experiment in a reply. The team completed 12 of 26 hardware attempts across four dances, with both attempts at dance 81 ending in a fall. This record does not establish a frozen gait’s first transfer rate.',
         'Jiahui Lei 在回复中给出此前的动作跟踪实验。四段舞蹈在真机共尝试 26 次，完成 12 次。第 81 号两次都摔倒了。这个汇总无法说明冻结步态首次迁移的成功率。')],
      ['codetrack','CodeTrack · Unitree G1',['X','Standing policy'],true,
       t('The G1 keeps both feet planted during an 18.6-second dance. The authors report two hardware completions and explain that a separate trained policy handles standing before and after the dance.',
         'G1 双脚留在原地，跟踪 18.6 秒的舞蹈动作。作者报告真机完成两次，并补充说明舞蹈前后的站立由另一套训练好的策略负责。')],
      ['elf3','BXI · ELF3',['X','Hardware trials'],true,
       t('A person steadies the robot in the early walking footage. The team reports 27 passes in 48 held-out flat-ground simulations. The current controller has no published series of unaided hardware trials.',
         '早期录像里有人扶着机器人。团队报告的 27/48 是单独一组平地仿真成绩，当前策略尚无公开的连续自主真机试验记录。')],
      ['so101','SO-101 · XuyangZz',normal,false,
       t('The arm checks two cameras and joint readings while placing objects. The author reports that the arm completed all 30 round trips between two slots. No public controller has been verified.',
         '机械臂搬运物体时检查两路画面和关节读数。作者报告双槽移杆 30 次往返全部完成。可看真机录像，尚未找到控制程序的公开链接。')],
      ['pen',t('Pen spinning · Unitree Dex5-S','转笔 · Unitree Dex5-S'),['Task video','X'],true,
       t('Unitree posted the task. Weng’s 365-byte solution reads the pen once at release, then cycles through eight hand poses.',
         '宇树发布任务。翁家翌的 365 字节程序只在松笔时读一次笔的状态，选定起点后循环执行八个手势。')],
      ['galaxy-four',t('Industrial assembly · Galaxy Gao','工业装配 · Galaxy Gao'),['Author reply','Weng’s post'],false,
       t('Gao shows four assembly tasks in simulation. The M16 clip is marked as a reenactment. For the bolt and charger, one cost counts successes and the other counts attempts.',
         '四项工业装配均在仿真中演示，M16 片段标为重演。螺栓与充电器的两组成本分别按成功数和尝试数计算。')],
      ['domino',t('One turn before the push · manifrold','只转一张牌 · manifrold'),['Author reply','Weng’s post'],true,
       t('The author mentioned a physics task in the replies. The 467-byte policy makes one change before the push. In 1,000 new layouts it rescued 327 chains and broke 12.',
         '作者在回复里提到了一道物理推理题。467 字节程序只在推动前转一张牌，1,000 个新开局里救回 327 局，也打断了 12 局。')],
      ['rulf',t('Recovering a missed catch · Rulf','Rulf · 失手后怎么救回来'),['Author reply','Weng’s post'],true,
       t('Rulf kept 1,017 successful pairs and rescued three misses in the sixth round. For a pair to pass, the same release must work with both pen diameters. Try the recovery on seed 4024983466.',
         'Rulf 第六轮保住原来的 1,017 对成功，另救回 3 对。一次开局换两种笔径都过关才算成功。可用种子 4024983466 查看救场过程。')],
      ['ball',t('Sphere rotation · Lixin Xu','转球 · Lixin Xu'),normal,true,
       t('Xu’s 103-byte controller reads time alone. Compare it with the one measurement used for the pen.',
         'Lixin Xu 的 103 字节控制器只看时间。可与上面读一次笔状态的策略对照。')],
      ['penscript',t('What moves the pen?','是什么在让笔转？'),['X','Weng’s reply'],false,
       t('In Weihang’s counterexample, a script turns the pen. Changing the finger motions leaves the angle unchanged. The example shows why the code behind environment calls belongs in a policy review.',
         '在 Weihang 的反例中，脚本直接让笔旋转。改掉手指轨迹，笔的角度依然逐帧相同。这说明核查策略时需要看环境接口内部做了什么。')],
      ['deng',t('Five tabletop tasks','五项桌面任务'),['Task video','Challenge'],false,
       t('Weng suggested solving the tasks in the demonstration with code. Jiaxin Deng used a separate simulation. The interactive version by YasinOlin uses another setup.',
         '翁家翌提出用程序解决视频中的任务。Jiaxin Deng 另建仿真环境，本站可运行的 YasinOlin 版本也有独立设置。')],
      ['hl879',t('One call, three tasks · Jason Wen','一次调用，三项连做 · Jason Wen'),['Author reply','Weng’s post'],true,
       t('The 879-byte program sees a point cloud with red intensities. In the fifth test the same call turns a cube, inserts a marker and arranges JEPA. The geometric simulator gives 71,970 passes in 72,000 runs. Try paired trial 9 with HL879 and N5 to see how they place the letters.',
         '879 字节的程序读取带红色强度的点云。第五项在一次调用里转魔方、插笔、排列 JEPA。几何仿真中 72,000 局通过 71,970 局。试试配对第 9 局，用 HL879 和 N5 对照字母落点。')],
      ['jepa4993',t('Five tasks from RGB · Ben Liu','纯 RGB 五任务 · Ben Liu'),['X','Challenge criteria'],false,
       t('In a reply to Weng, Liu reports 7,000 successes in 7,000 simulated trials. The 4,993 bytes include a compressed program and runner. The source before compression takes 9,658 bytes.',
         'Ben Liu 在翁家翌的帖子下报告了 7,000 次仿真全部成功。4,993 字节是附带运行器的压缩包大小，压缩前的程序占 9,658 字节。')],
      ['jepa1827',t('Five tasks from RGB · Gerald','纯 RGB 五任务 · Gerald'),['Author reply','Weng’s post'],true,
       t('Gerald submitted after the deadline. The 2,862-byte policy passed 7,499 of 7,500 starts. The one recorded miss was marker insertion at layout 757. Both of our reruns passed on that start.',
         'Gerald 说明提交时已过期限。2,862 字节的程序通过了 7,500 个开局中的 7,499 个。唯一一次失败在第 757 号笔入杯，本机原生和浏览器复算在这里都通过了。')],
      ['intact5kb',t('Two arms, four letters','双臂拼字'),['Author reply','Weng’s post'],true,
       t('Zhiyao tried all 24 letter orders in each of 16 layouts. Changing which hand picks a letter helped only when the other hand also moved out of the way. With both changes the arms placed all four letters on 378 of 384 starts.',
         'Zhiyao 在 16 组槽位上各试了 24 种排列。改为就近选臂后，只有配合松手后撤臂才能提高通过率。两项改动合用时，384 个开局有 378 个拼好了四个字母。')],
      ['dex5s-keys',t('Two hands at the piano','双手弹琴'),['X','Weng’s post'],false,
       t('Lin’s two simulated hands hit all 69 target notes in Für Elise. Across the 12 held-out pieces they hit 665 of 949 notes. The planner assigns each note to a hand and a finger.',
         '林琉让两只仿真手分担琴谱，逐音符分配指法。《致爱丽丝》的 69 个目标音全部击中。在 12 首留出曲目中，合计击中 949 个目标音中的 665 个。')],
      ['aria7',t('Aria R7.1 · What does feedback change?','Aria R7.1 · 反馈改变了什么？'),['X','Weng’s post'],false,
       t('Nicholas Johnson posted a walking routine. Send a one-second pulse to its third input and eight of the 18 outputs change. That test measures the program’s response. Walking stability still needs a robot model.',
         '给 Nicholas Johnson 发布的步行程序的第三路输入一个持续一秒的脉冲，18 路输出里有 8 路改变。这项测试能验证程序响应。评估行走稳定性还需要机器人模型。')],
      ['rho',t('RHO · How does a failed run change code?','RHO · 一次失败如何改变程序？'),['Discussion','Weng’s post'],false,
       t('Matei Zaharia points to a project in which HELIX reads traces from simulated tasks and edits a robot policy across several files. On CaP-Bench the resulting policy runs on new scenes without calling the language model.',
         'Matei Zaharia 提到 RHO。HELIX 读取仿真轨迹，修改分布在多个文件中的机器人策略。在 CaP-Bench 上，改好的程序直接处理新场景，执行时无需调用语言模型。')],
      ['co-retarget',t('Choosing a robot and its motion together','同时选择机器人构型和动作'),['X','Weng’s post'],false,
       t('Chongxi Meng shared a project where the agent can change how robot modules connect as well as the motion they should follow. A shared controller tests the proposed motion in simulation.',
         'Chongxi Meng 分享的工作里，智能体能同时修改机器人模块的连接方式和动作轨迹。共用的跟踪控制器在仿真里检验动作能否完成。')],
      ['skydio',t('Four flips · Skydio X2','四次前翻 · Skydio X2'),['X','Inspiration'],true,
       t('Randy Chen credits the pen spinner. A timer starts a flip, and pose and velocity feedback bring the quadrotor back to a hover. Try three launch heights in simulation.',
         'Randy Chen 从转笔程序得到启发。定时器启动前翻，姿态和速度反馈让无人机重新悬停。可在仿真里切换三种起飞高度。')],
      ['flow',t('Flow control · Garnier et al.','流体控制 · Garnier 等'),normal,true,
       t('Try four tasks from the paper. Change the mixing interval, time five jets to smooth a film, check the moving tank’s height limit or drive a vibrating cylinder.',
         '论文的十三项流体任务中有四项可运行。改变染料箱换向间隔，调整五个喷口的响应时机，检查水箱何时越界，或观察受激振动的圆柱。')]
    ]],
    [t('Recognition','识别'),[
      ['segment-classical',t('Segmentation with classical methods','经典方法做图像分割'),['Discussion','Weng’s post'],false,
       t('One reply links a study where agents compared predicted regions with labeled images. In the classical setting, the best programs across nine 2D tasks reached 84% of the reference network’s mean Dice score.',
         '一条回复提到用标注图像检验分割程序的研究。限用经典方法时，九项二维任务中最佳程序的平均 Dice 为参照网络 nnU-Net 的 84%。')],
      ['mnist','MNIST · Miles Cranmer',['154 B',q],true,
       t('Cranmer shared a 154-byte digit classifier. We run it on the same handwritten digits as the other entries. The post does not specify how the packed key was fitted.',
         'Cranmer 的 154 字节程序和其他版本可在同一批手写数字上比较。原帖未说明怎样拟合压缩参数。')],
      ['cifar100','CIFAR-100 · Jiayi Weng',['Inspiration',q],true,
       t('Weng shared a Python entry that imports no libraries in response to a discussion of short image classifiers.',
         '在关于短程序分类器的讨论里，翁家翌贴出了自己无需导入库的 Python 版本。')],
      ['hlimage','HL-ImageNet · Xisen Wang',['Correction',q],true,
       t('Wang corrected the early result. The interactive example runs the later Phase 2 release on ten classes. Compare a rule that helped on training images and hurt on validation images.',
         '作者更正了早期结果。演示运行后来公开的第二阶段十分类程序，可看同一条规则如何在训练集改对、在验证集改错。')],
      ['langid','micro-langid · @heydengai',['X','Comment'],true,
       t('A 497-byte program recognizes twenty languages. Edit one letter to see how the votes change.',
         '497 字节的程序识别 20 种语言。改一个字母，看看哪些语言多得一票。')],
      ['commands','Speech Commands · LotusDecoder',['X','Comment'],true,
       t('A one-second recording gets one of twelve labels. Try a wrong prediction to hear which commands the program confuses.',
         '从一秒录音中选出十二个标签之一。播放一个错例，就能听到程序容易混淆的口令。')]
    ]],
    [t('Dialogue','对话'),[
      ['pybot','PyBot · Hugging Face',['Code','Second reply'],true,
       t('Weng mentioned a separate experiment in two replies. Run the public Hugging Face program and watch several Python modules compete to answer your message.',
         '翁家翌在两条回复里谈到另一次实验。这里运行 Hugging Face 的公开程序，可以看多个 Python 模块为同一条消息提出不同回答。')]
    ]],
    [t('Related discussions','延伸讨论'),[
      ['functional-choice',t('Which density functional fits this complex?','怎样给配合物挑选密度泛函？'),['X','Weng’s question'],false,
       t('Duan reports that after five rounds the rule beat a neural recommender on the familiar split, then lost on experimental structures. Weng asks which published results a coding agent could tackle next.',
         'Duan 报告，经过五轮迭代，规则在原分布上胜过神经网络推荐器，换成实验测得的结构后落后。翁家翌据此提问，还有哪些论文里的任务可以交给编程智能体？')],
      ['vercel-racing',t('Vercel Racing Club · Writing a driver','Vercel Racing Club · 编写赛车程序'),['Discussion','Weng’s post'],false,
       t('JZ links to a racing experiment. Eight models write Rust drivers, run test races and use telemetry to improve when to brake or overtake. You can race the resulting drivers on Vercel’s site.',
         'JZ 提到一项赛车实验。八个模型各自编写 Rust 驾驶程序，试跑后用遥测记录改进刹车和超车时机。在 Vercel 的网站上可以和这些程序同场比赛。')],
      ['go',t('Go · who plays the moves?','围棋 · 谁在落子？'),['Teacher vs program','Independent analysis'],true,
       t('Who gets to search? Edward reports 31 wins in 32 games for standalone Pachi search. His code player’s 22 wins are from games 1–32 of Weng’s archive. The full record is 384/512. Our rematch won 20/32 on those starts and 358/512 overall.',
         '谁可以搜索？Edward 单用 Pachi 搜索赢了 31/32 局。他列出的代码加搜索组 22 胜来自翁家翌原档案第 1 至 32 局，完整档案为 384/512。本站同组开局重赛 20/32，全场 358/512。')],
      ['penlogic','PenLogic · BIG-Bench Hard',['X','Code'],true,
       t('Can a program still track an object when two people change names? Run the original solver and its revision on the same swaps. The frozen program answered 698 of 1,080 questions correctly, counting abstentions as misses.',
         '只换掉两个人的名字，程序还能跟住物体吗？在同一组交换操作上运行原版和修订版。把弃答计为错误后，冻结版在 1,080 道题里答对了 698 道。')],
      ['lambda-star','λ-Star · Code as Policy',['X','Code'],true,
       t('A reply to the essay links a policy that changes between matches. On a fixed log, you can check the orders the program would issue. Its author measured win rates in separate matches.',
         '原文下的一条回复给出了在对局间改写的策略。固定观测记录可核对每步发出的指令。胜率来自作者另行进行的实战测试。')],
      ['wukong-hl',t('Reading the screen · Wukong','从画面决策 · 悟空'),['X','Code'],false,
       t('A reply in the hardware thread describes how an agent revised movement rules after missed turns in a game. The repository documents the revisions. There are no physical robot trials.',
         '真机挑战下的一条回复记录了智能体如何根据游戏里转错弯的现象修改移动规则。仓库可查迭代记录，未涉及真机试验。')],
      ['render',t('Computer graphics','图形学'),['Inspiration','X'],false,
       t('Weng linked to rendering examples. The public material does not establish how feedback changed the program.',
         '翁家翌给出了渲染示例。公开材料不足以说明评测反馈如何改变了程序。')],
      ['life','life.zip',['Weimin Wu','Weng on Wu'],false,
       t('Two posts refer to different versions of one project. The short example and the repository have separate sources.',
         '两条帖子指向同一项目的不同版本。简短示例与仓库版本分开标注。')]
    ]]
  ];
  section.innerHTML=h(nav.discussion)+p(t(
    'Follow Jiayi Weng’s posts and replies, then check the projects other authors shared in the discussion. Each result belongs to the experiment linked beside it.',
    '从翁家翌的发帖与回复，追到讨论中其他作者分享的项目。每项结果都可回到相应的实验记录查看。'))+
    '<label class="thread-toggle"><input type="checkbox"> '+t('Show only programs I can run here','只看本站可运行的程序')+'</label>';
  const list=document.createElement('div');
  section.append(list);
  function render(){
    const runnable=section.querySelector('input').checked;
    list.innerHTML=groups.map(([heading,projects])=>{
      const threads=projects.filter(p=>!runnable||p[3]).map(([id,name,keys,live,summary])=>{
        const urls=window.postLinks[id];
        const pair=(post,comment,label,reply)=>[link(label,urls[post]),link(reply,urls[comment])];
        const original=id==='hlimage'?t('Correction','原作者更正'):
          id==='pybot'?t('Public code','公开代码'):id==='life'?'Weimin Wu':
          keys[0]==='Task video'?t('Task video','原任务视频'):t('Original post','原帖');
        const reply=id==='pybot'?t('Weng’s first reply','翁家翌回复一'):
          id==='life'?t('Weng on Wu','翁家翌引用 Wu'):t('Weng’s quote','翁家翌引用');
        const refs=id==='locomotion-challenge'?
          [...pair(...keys,t('Revised rules','新版规则'),t('Question about simulation','关于仿真的提问')),
            link(t('Hardware roundup','真机案例汇总'),urls['Hardware roundup']),
            link(t('Meta-HL for sim-to-real transfer','用 Meta-HL 研究仿真到真机的差距'),urls['Transfer question']),
            link(t('Weng on simulation','翁家翌谈仿真'),urls['Weng’s reply']),
            ...pair('Hardware question','On hardware safeguards',t('Hardware safeguards','真机保护提问'),t('Weng’s reply','翁家翌回复'))]:
          id==='s10piper'?[...pair(...keys,t('Robot video','实机视频'),t('Huang’s reply','Huang 的回复')),link(t('Current rules','现行规则'),urls.Challenge),link(t('Code','代码'),urls.Code)]:
          id==='jethexa'?[link(t('Hardware post','实机帖'),urls.X),...pair(...keys,t('Current rules','现行规则'),t('Gait code','步态代码')),link(t('Hardware logs','真机日志'),urls['Hardware trials'])]:
          id==='r1'?pair(...keys,t('Lei’s reply','Lei 的回复'),t('Hardware trials','真机试验')):
          id==='codetrack'?[...pair(...keys,original,t('Standing policy','站立策略')),
            link(t('Hardware setup','真机设置'),urls['Hardware trials'])]:
          id==='elf3'?pair(...keys,original,t('Hardware footage','真机录像')):
          keys[1]==='Weng’s post'?pair(...keys,t('Reply','回复'),t('Weng’s post','翁家翌原帖')):
          id==='functional-choice'?[...pair(...keys,t('Duan’s experiment','Duan 的实验'),t('Weng’s question','翁家翌的提问')),link(t('Duan’s reply','Duan 的回复'),urls['Duan’s response'])]:
          id==='skydio'?pair(...keys,original,t('Weng’s pen spinner','翁家翌的转笔程序')):
          id==='jepa4993'?pair(...keys,t('Liu’s reply','Liu 的回复'),t('Weng’s criteria','翁家翌的评测条件')):
          id==='penscript'?pair(...keys,original,t('Weng’s reply','翁家翌回复')):
          id==='go'?pair(...keys,t('Weng on direct play','翁家翌谈模型对弈'),t('Independent analysis','独立分析')):
          ['lambda-star','wukong-hl','penlogic'].includes(id)?pair(...keys,t('Author’s reply','作者回复'),t('Code','代码')):
          pair(...keys,original,reply);
        if(id==='render')refs.push(link(t('Matching noise levels','相同噪声水平'),urls['Noise comparison']));
        if(id==='go')refs.push(link(t('Chen’s post','Chen 的原帖'),urls['Analysis post']),
          link(t('Edward’s comparison','Edward 的搜索对照'),urls['Follow-up']),
          link(t('32 game matches','32 局对照表'),urls['Game matches']),
          run(t('Recompute move 147','现算第 147 手'),'go-check','player=63-selected&rival=pachi&game=1&move=147'));
        if(id==='pybot')refs.push(link(t('Second reply','回复二'),urls['Weng’s reply']));
        if(id==='life')refs.push(...pair('Yibo Wen','Weng on Wen','Yibo Wen',t('Weng on Wen','翁家翌引用 Wen')));
        if(id==='deng')refs.push(link(t('Unseen starts','未见开局'),urls['Holdout advice']),
          link(t('Submission rules','投稿条件'),urls['Submission rules']),link(t('Deng’s simulation','Deng 的仿真'),urls.X),
          link(t('Separate setup by YasinOlin','YasinOlin 的独立环境'),back+'#fivedemos'),
          link(t('Compare the nine submissions','对比九份投稿'),'../jepa/'+(zh?'?lang=zh':'')));
        if(id==='so101')refs.push(link(t('Code status','代码发布说明'),urls['Code status']),
          notes(t('30 round trips','30 次往返'),'so101/slots/rounds30'),
          notes(t('Three failures','三次失败'),'so101/rings/fails'));
        if(id==='pen')refs.push(link(t('Learning vs execution','学习与执行'),urls['Weng on feedback']),
          link(t('A thicker pen','更粗的笔'),urls['Pen diameter']));
        if(id==='mnist')refs.push(link(t('Rules','规则'),urls.Rules));
        if(id==='hlimage')refs.push(link(t('Phase 2','第二阶段'),urls['Phase 2']));
        if(id==='hl879')refs.push(link(t('Author’s video','作者视频'),urls.X),link(t('Hardware plans','真机计划'),urls['Hardware plans']));
        if(id==='galaxy-four'||id==='domino')refs.push(link(t('Video','视频'),urls.X));
        if(id==='rulf')refs.push(link(t('Development notes','开发过程'),urls.Development));
        const label=(id==='lambda-star'?t('Check','核对'):t('Run','运行'))+' ↗';
        const target=!live?'':
          id==='intact5kb'?run(label,'jepa-jiufeng','task=swap&revision=reset&layout=01-PAJE'):
          id==='rulf'?run(label,'pen','grip=rulf&seed=4024983466'):
          id==='jepa1827'?run(label,id,'task=marker_insertion&revision=robust&layout=757'):
          run(label,id==='go'?'go63':id);
        return '<li data-project="'+id+'"><div>'+notes(name,id)+target+'</div>'+
          p(text(summary))+'<div class="thread-posts">'+refs.join(' · ')+'</div></li>';
      });
      return threads.length?h(heading,3)+'<ul class="thread-list">'+threads.join('')+'</ul>':'';
    }).join('');
  }
  render();
  section.querySelector('input').onchange=render;
}
locale();
studies();
hardware();
grips();
rounds();
controls();
searches();
arcade();
vision();
discussion();
files();
const section=location.hash.slice(1);
if(section==='search57'||Object.hasOwn(nav,section))document.getElementById(section).scrollIntoView();
