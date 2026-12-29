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
const nav={studies:t('Experiments','实验'),grips:t('Pen spinning','转笔'),controls:'MuJoCo',atari:'Atari',vision:'CIFAR-100',files:t('Source files','文件索引')};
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
    [src('HalfCheetah','lbg','mujoco/halfcheetah/heuristic_halfcheetah_v5.py'),t('With MuJoCo 3.6.0 and NumPy 2.2.6 the staged planner reproduced the published mean of 11,836.693 on seeds 100–104. The 3.15.0 and 1.26.4 pair gave 11,628.005.','在种子 100–104 上，MuJoCo 3.6.0 和 NumPy 2.2.6 复现了原文分阶段规划器的平均回报 11,836.693。换用 3.15.0 和 1.26.4，平均回报为 11,628.005。'),link(t('Protocol','实验设置'),docs+'#two-essays')],
    [src('MountainCar','lbg',hl+'mountain_car.py'),t('Momentum took 117.98 steps on average. Planning took 107.64. Both match Python on every action over 50 starts.','顺势加速平均 117.98 步，查表规划 107.64 步。50 个起点上的所有动作与 Python 一致。'),run(t('Run','运行'),'classic','env=mountain')],
    [src('CartPole','lbg',hl+'cartpole.py'),t('Both versions lasted 500 steps on every start. The new guard never fired.','两个版本每次都坚持到 500 步。新增的回中条件从未触发。'),run(t('Run','运行'),'classic','env=cart')],
    [src('Acrobot','lbg',hl+'acrobot.py'),t('Both rules and a PPO tree match all 150 published returns and lengths in Chrome. The revised rule reaches the goal on seed 1033 but times out on 1021.','初版、改进版和 PPO 蒸馏树在 Chrome 中均复现原始 150 局得分和步数。改进版在 1033 成功，在 1021 超时。'),run(t('Try 1033','试 1033'),'classic','env=acro&start=1033')+' · '+run('1021','classic','env=acro&start=1021')],
    [src('LunarLander','lbg',hl+'lunar_lander.py'),t('All 150 flights match the archive. On seed 1009 the initial rule leaves the flight area at −150.92 points. The tuned rule lands at 270.22.','150 局的步数和得分都与原记录一致。种子 1009 上，初版飞出范围，得 −150.92 分。调参版成功着陆，得 270.22 分。'),run(t('Tuned','调参版'),'classic','env=lunar&policy=tuned&start=1009')+' · '+run(t('Initial','初版'),'classic','env=lunar&policy=initial&start=1009')],
    [src('BipedalWalker','lbg',hl+'bipedal_walker.py'),t('Five rules, 50 terrains each. All 250 returns and lengths match. On seed 1025 the second gait falls at step 805. The third stays upright for all 1,600 steps.','5 个版本各跑 50 个地形，250 局得分和步数都与原记录一致。种子 1025 上，步态 2 在第 805 步摔倒，步态 3 坚持到 1,600 步上限。'),run(t('Gait 3','步态 3'),'classic','env=walker&policy=improved&start=1025')+' · '+run(t('Gait 2','步态 2'),'classic','env=walker&policy=gait2&start=1025')]
  ];
  const part2=[
    [src(t('Pen spinning','转笔'),'bnn','unitree/365b.py'),t('Choose a starting phase from a reading at release or use one fixed phase on every drop.','可以在松笔时读取一次笔的状态来选相位，也能给所有初始条件固定同一个相位。'),run(t('Run','运行'),'pen')+' · '+link('48 '+t('phases','相位'),'../essay/#phase-sweep')+' · '+link(t('Grips','握法'),'#grips')],
    [src(t('Go 6.2','围棋 6.2'),'bnn','go/6.2/start/solution.h')+' · '+src('6.3','bnn','go/6.3/selected/solution.h'),t('Choose a starter or a final player from either release. Play as Black or White, or let the program play both sides. The 6.3 final player won 75% against Pachi 500.','6.2 和 6.3 都能选择初版或终版，自弈到终局或任选黑白对弈。75% 是 6.3 终版对 Pachi 500 的胜率。'),run(t('Play','对弈'),'go63')+' · '+run(t('Self-play','自弈'),'go')],
    [src('CIFAR-100','bnn','cifar100/no-imports/README.md'),t('Run six programs from the essay and five more from the repository. Compare two ways to choose texture features on the same photograph.','可运行主表中的六版及仓库中的另外五版。在同一张照片上比较两种纹理取样方法。'),run(t('Run','运行'),'cifar100')+' · '+link(t('All eight','主表八版'),'#vision')],
    [src('ImageNet','bnn','imagenet/evaluate.py'),t('Versions 6.2 and 6.3 extract image features, pool them and score labels. See the training code and evaluation protocol.','6.2 与 6.3 提取并汇聚图像特征，为类别评分。可查训练代码与评测设置。'),notes(t('Sources','资料'),'imagenet')],
    [src(t('Transfer tests','跨任务验证'),'bnn','four-cv-tasks/scores.csv'),t('Fashion-MNIST, Omniglot, CamVid and NYU Depth V2 compare features with a convolutional network.','在 Fashion-MNIST、Omniglot、CamVid 和 NYU Depth V2 上与卷积网络比较。'),link(t('Files','文件'),fileRoute('four-cv-tasks/'))],
    [src('EnvPool','bnn','env/README.md'),t('The Atari and MuJoCo suites use a later set of policies. The scores below keep their evaluation settings separate.','Atari 与 MuJoCo 使用了后续版本的策略，下方分别列出了测试设置。'),link('MuJoCo','#controls')+' · '+link('Atari','#atari')]
  ];
  const labels=[t('Program','程序'),t('What was checked','核对内容'),t('Explore','查看')];
  $('#studies').innerHTML=h(nav.studies)+p(t('A browser link opens a running program. Recordings belong to the authors. Local scores come from the pinned evaluators, even where there is no browser version.','“运行”链接打开浏览器程序。录像来自作者。本地复测使用对应版本的评估程序，部分实验只提供数值复测。')+' '+bench)+
    h(names.lbg,3)+p(src('site/template.html','lbg','site/template.html')+t(' supplies the layout. The ',' 负责排版。')+src(t('renderer','渲染脚本'),'lbg','render_learning_beyond_gradient.py')+
    t(' inserts the article and its appendix from the ','把文章及复现附录填入模板。正文见')+src(t('English','英文'),'lbg','learning-beyond-gradient.en.md')+
    t(' and ','和')+src(t('Chinese sources','中文源码'),'lbg','learning-beyond-gradient.md')+t('. Section A.2 gives the commands.','，命令在附录 A.2。'),'muted')+
    table(labels,rows)+h(names.bnn,3)+table(labels,part2);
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
    p(t('With the wider pen the new grip rescued ten drops and lost five. All 256 pass flags matched the original CPU evaluator. Eleven turn counts differed at two decimal places. The authors used a different set of 1,024 drops.','对粗笔，调整后有 10 次由失败变为成功，也有 5 次由成功变成失败。两组共 256 次判定与原生 CPU 评估器一致，圈数保留两位小数时有 11 次不同。作者视频使用另外 1,024 次落笔。'),'note')+
    p([src('365b.py','bnn','unitree/365b.py'),src('365b-thick.py','bnn','unitree/365b-thick.py'),link(t('All 256 trials','全部 256 次结果'),docs.replace('lbg/README.md','pen/grips.csv')),link(t('Verification','复核方法'),docs.replace('lbg/README.md','pen/README.md#changing-the-grip'))].join(' · '),'muted');
}
function controls(){
  const rows=S.mujoco.map(([name,anchor,author,own,n])=>[
    src(name.replace('-v5',''),'ep','envpool/mujoco/gym/heuristic.py'+anchor),
    String(author),String(own),n+' / 256'
  ]);
  $('#controls').innerHTML=h('MuJoCo · EnvPool 1.4.0')+
    p(t('Each policy ran on seeds 60,040,000 to 60,040,255. An exact episode has the same unrounded return, step count and outcome. Displayed means are rounded. Click a task for the original control law.','每项用种子 60,040,000 至 60,040,255。只有未舍入的回报、步数和终止类型都相同，才计为完全一致。下表均值经舍入，点击任务可读原始控制律。'))+
    p([src(t('Evaluator','评估程序'),'bnn','env/mujoco_eval.py'),src(t('Author episodes','作者逐局数据'),'bnn','results/mujoco-episodes.csv'),link(t('Local scores','本地结果'),docs.replace('README.md','mujoco.txt'))].join(' · '),'muted')+
    p(t('Run a full episode','运行完整一局')+' · '+[
      run(t('Stand up','人形起身'),'envpool','control=stand'),
      run(t('Humanoid','人形奔跑'),'envpool','control=humanoid'),
      run(t('See the fall','看失败样本'),'envpool','control=humanoid&seed=60040211'),
      run(t('Double pendulum','双倒立摆'),'envpool'),
      run(t('Single pendulum','单倒立摆'),'envpool','control=pole'),
      run(t('Reach a target','机械臂触点'),'envpool','control=reach'),
      run(t('Swim','游泳机器人'),'envpool','control=swim')
    ].join(' · '))+
    p(t('The table shows native EnvPool results on Apple silicon. In the browser, the double pendulum uses the normal draw order of libstdc++ for its initial velocities. Chrome 159 matches all 1,536 episode lengths and outcomes and 1,535 published returns. On stand-up seed 60040142, Chrome and native EnvPool both finish 0.00003052 below the archive. Humanoid fell at step 510 on seed 60040211.','表中是 Apple 芯片上直接运行 EnvPool 的结果。浏览器版双倒立摆按 libstdc++ 的正态采样次序生成初速度，Chrome 159 中六项共 1,536 局，步数和结果全部一致，1,535 局的未舍入回报一致。人形起身的种子 60040142 在浏览器和原生环境中都比存档低约 0.00003052 分。人形机器人在种子 60040211 上于第 510 步摔倒。')+' '+link(t('Browser checks','浏览器复核'),docs.replace('/lbg/','/envpool/')),'note')+
    table([t('Task','任务'),t('Published','原文均分'),t('Native','原生均分'),t('Native matches','原生一致局数')],rows,'numbers')+
    p(t('Two HalfCheetah programs run without an online planner. Chrome matches the actions, rewards and observations for 10,000 steps on the same five starts. The mean returns are 4,785.301 and 14,921.292. Tree MPC scores 11,836.693. It chose the same action as Python on all 5,000 steps. Three of 7,545,000 candidate scores differed by less than 6 × 10⁻¹³.','两套 HalfCheetah 程序都不做在线规划。固定相同的五个起点，浏览器中 10,000 步的动作、奖励和观测与原程序逐值一致。两套程序平均回报分别为 4,785.301 和 14,921.292。树搜索 MPC 的五局平均回报为 11,836.693。浏览器和 Python 在 5,000 步里选出的动作完全相同。7,545,000 个候选分数中有 3 个相差不到 6 × 10⁻¹³。')+' '+run('PD–CPG','envpool','control=cheetah&policy=cpg&seed=101')+' · '+run('Gallop','envpool','control=cheetah&seed=101')+' · '+run('Tree MPC','envpool','control=cheetah&policy=staged&seed=101')+' · '+link(t('Step checks','逐步复核'),docs.replace('/lbg/','/mj36/'))+' · '+src(t('Setup','设置'),'bnn','env/halfcheetah.py')+' · '+src(t('Returns','回报'),'bnn','results/halfcheetah.csv'),'note');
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
  const param=id==='files'?'file':'game';
  let page=0;
  const refresh=()=>{
    const needle=input.value.trim().toLowerCase();
    const results=data.filter(a=>match(a,needle,select.value));
    const count=results.length, start=page*n;
    status.textContent=(count?(start+1)+'–'+Math.min(count,start+n):'0')+' / '+count;
    prev.disabled=page===0;
    next.disabled=start+n>=count;
    display.innerHTML=count?table(columns,results.slice(start,start+n).map(row),id==='atari'?'numbers':''):p(t('No matches. Try a shorter search.','没有匹配项。请试试更短的关键词。'),'muted');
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
  input.value=params.get(param)||'';
  const mode=params.get(param+'Mode');
  if(Object.hasOwn(modes,mode))select.value=mode;
  input.oninput=select.onchange=search;
  prev.onclick=()=>{if(page){page--; refresh()}};
  next.onclick=()=>{page++; refresh()};
  refresh();
}
function arcade(){
  const ready=S.atari.every(r=>r[5]!==null);
  const cols=[t('Game · source','游戏与源码'),t('Input','输入'),t('Published','原文均分')];
  if(ready)cols.push(t('Local','本地均分'),t('Exact starts','得分相同'));
  const scored=S.atari.flatMap(r=>r[6]).length;
  $('#atari').innerHTML=h('Atari · EnvPool 1.4.0')+
    p(t('There are 104 games. Eight have an extra policy for raw RGB frames. The standard policy sees four preprocessed frames. Each mean covers 31 starts with 0–30 initial no-ops. Atari-57 is a subset of the standard runs.','共 104 个游戏，其中 8 个另有直接读取 RGB 图像的策略。标准版输入为预处理后的四帧图像。每组在开局先等待 0 至 30 帧，取 31 局平均。Atari-57 是标准配置的子集。'))+
    p([src(t('Evaluation code','评估脚本'),'bnn','env/atari.py'),src(t('Original scores','原始分数'),'bnn','results/atari-openings.csv'),src('Atari-57','bnn','results/atari57.csv'),...(ready?[link(t('Local scores','本地结果'),docs.replace('README.md','openings.csv'))]:[])].join(' · '),'muted')+
    (ready?p(t('The original evaluator reproduced the published score on ','用原始评估程序逐局重跑，')+'<strong>'+(3472-scored).toLocaleString('en-US')+' / 3,472</strong>'+t(' starts. Open a count to compare any differences by starting delay. Matching scores alone do not prove identical actions.',' 局得分完全相同。点击有偏差的数字可以查看起始延迟及两次得分。得分一致并不能保证每一步动作一致。'),'note'):p(t('These means come from the authors’ score file. They are separate from the RAM policies in the earlier essay.','下表均分取自作者成绩文件，与前一篇文章中读取内存的策略分开统计。'),'note'));
  chooser('atari',t('Find a game','查找游戏'),{all:t('All inputs','全部输入'),standard:t('Standard','标准'),raw:'Raw RGB',suite:'Atari-57',...(ready?{changed:t('Differences','有偏差')}: {})},cols,S.atari,
    ([game,mode,,suite,,,dif],q,key)=>game.toLowerCase().includes(q.replace(/\s/g,''))&&
      (key==='all'||key==='standard'&&mode!=='Raw'||key==='raw'&&mode==='Raw'||key==='suite'&&suite&&mode!=='Raw'||key==='changed'&&dif.length>0),
    ([game,mode,path,,reported,local,dif])=>{
      const values=[src(game,'ep',path),mode==='Raw'?'Raw RGB':t('Standard','标准'),String(reported)];
      if(ready){
        const count=(31-dif.length)+' / 31';
        values.push(String(local),dif.length?'<details><summary>'+count+'</summary>'+detail(t('Wait · original → local','等待帧 · 原始 → 本地'))+dif.map(([n,a,b])=>detail(n+' · '+a+' → '+b)).join('')+'</details>':count);
      }
      return values;
    });
}


function vision(){
  const {refs,programs}=S.article;
  const runKeys=['py17','wasm42','py167','cooccur','pairs256','pairs1024'];
  const rows=programs.map(([key,bytes,val,test,j])=>[
    link(key,refs[j]),bytes.toLocaleString('en-US'),val,test,runKeys.includes(key)?run(t('Run','运行'),'cifar100','model='+key):link(t('Report','原表'),refs[key==='photos'?6:4])
  ]);
  const links=['SqueezeNet','Wenhao Chai · SWE-bench','Dmitry Rybin · CIFAR challenge','CIFAR-100 dataset','1.62 MB · no photos','ResNet-20','79.93 MB · with photos','Wide ResNet-28-10 · dropout',t('Published figure','原图'),t('CIFAR-100 appendix','CIFAR-100 附录'),'758 B','1,696 B','4,079 B','16,380 B','21,192 B','69,240 B','ResNet-20','1,624,148 B','ResNet-164','79,925,292 B','Wide ResNet-28-10 · dropout','Wide ResNet-28-10 · AutoAugment + SAM','PyramidNet + ShakeDrop · AutoAugment + SAM'];
  $('#vision').innerHTML=h('CIFAR-100')+
    p(t('In ','在 ')+link('Beyond Model, Neural Network and LLM',published('bnn')+'-llms')+
      t(', the author compares programs by the bytes a fresh process needs to predict a class. The numbers include learned weights. The last program also carries examples. Neural baselines in the article count weights alone.',' 一节里，作者计算一个全新进程为了分类所需的字节，包含学到的权重。最后一版还要带上样本。文中用作对照的神经网络只计算权重。'))+
    table([t('Code','源码'),t('Bytes','字节'),t('Validation','验证集'),t('Test','测试集'),t('Explore','查看')],rows,'numbers')+
    p(t('Rows use the authors’ published scores. Browser versions were checked on all 10,000 test images. Two 1,704-byte programs show the effect of encoding. ','表中数值来自作者的成绩文件。浏览器版本已逐张核对一万张测试图。比较两个同为 1,704 字节的程序，看看编码的影响。')+
      run('py42','cifar100','model=py42')+t(' shares 42 votes with Wasm. ',' 与 Wasm 共用 42 条投票规则。')+run('prefix1704','cifar100','model=prefix1704')+t(' reads 53 complete votes. Also try ',' 读取 53 条完整规则。还可试试 ')+run('py812','cifar100','model=py812')+t(' at 38.15%.','，准确率为 38.15%。')+' '+link(t('Test protocol','测试方法'),docs.replace('/lbg/','/cifar100/')),'muted')+
    p(t('At 69,240 bytes, ','同为 69,240 字节，')+run('columns1024','cifar100','model=columns1024&example=11&rule=1024')+
      t(' predicts crocodile on a skunk, while ',' 把臭鼬认作鳄鱼，')+run('pairs1024','cifar100','model=pairs1024&example=11&rule=1024')+
      t(' gets it right. Their test accuracies are 52.25% and 56.96%. Repeat at 21,192 bytes with ',' 认对了。两者测试准确率分别为 52.25% 和 56.96%。也可比较同为 21,192 字节的 ')+
      run('columns256','cifar100','model=columns256&example=11&rule=256')+' · '+run('pairs256','cifar100','model=pairs256&example=11&rule=256')+t('.','。'))+
    '<details><summary>'+t('All 23 links from this section','查看这一节中的全部 23 处链接')+'</summary>'+
    p(t('Repeated links keep the reading order. The two pairs models share a file. The papers on neural networks provide comparisons.','链接按文中顺序排列，保留重复引用。两个 pairs 版本共用一份文件。神经网络论文是比较基线。'),'muted')+
    '<ol>'+links.map((title,i)=>'<li>'+link(title,refs[i])+'</li>').join('')+'</ol></details>';
}
function files(){
  const data=Object.entries(S.files).flatMap(([key,list])=>list.map(path=>[key,path]));
  const label={bnn:'BNN',lbg:'LBG',ep:'EnvPool'};
  $('#files').innerHTML=h(nav.files)+
    p(t('Browse the full paths in the two repositories. BNN stands for Beating Neural Nets with Code. LBG stands for Learning Beyond Gradients. The video filter includes both encodings of the same Montezuma run.','按路径查询两个仓库中的所有文件。BNN 代表 Beating Neural Nets with Code，LBG 代表 Learning Beyond Gradients。视频筛选中包含同一次 Montezuma 运行的两种编码。'))+
    '<div class="revs">'+['lbg','bnn','ep'].map(k=>link(label[k]+' · '+S[k].slice(0,7),archive(k,'','tree'))).join('')+'</div>';
  chooser('files',t('Search 695 file paths','搜索 695 个文件路径'),{all:t('All files','全部文件'),lbg:'LBG',bnn:'BNN',video:t('Videos','视频'),code:t('Code','代码')},
    [t('Repo','仓库'),t('Source file','源文件')],data,
    ([key,path],q,filter)=>path.toLowerCase().includes(q)&&(filter==='all'||filter===key||filter==='video'&&path.endsWith('.mp4')||filter==='code'&&/\.(py|h|c|cpp|hpp|cc|js|ts|s|sh|ipynb|rs)$/i.test(path)),
    ([key,path])=>[label[key],src(path,key,path.split('/').map(encodeURIComponent).join('/'))],18);
}
locale();
studies();
grips();
controls();
arcade();
vision();
files();
const section=location.hash.slice(1);
if(Object.hasOwn(nav,section))document.getElementById(section).scrollIntoView();
