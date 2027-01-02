(()=>{
  const {t,pick,params,q,el,anchor,links,local,update,init,filterBar,reveal}=window.guide;
  const {repository,commit,experiments}=window.experimentStudy;
  const file=path=>repository+'/blob/'+commit+'/'+path.split('/').map(encodeURIComponent).join('/');
  const groups=[
    ['hands',['Manipulation','灵巧操作和双臂控制']],['motion',['Locomotion and coordination','运动控制和多智能体协作']],
    ['planning',['Planning and search','规划和搜索']],['reason',['Reasoning and games','推理和游戏']],
    ['online',['Recognition and online learning','识别和在线学习']],['optim',['Combinatorial optimization','组合优化']]
  ];
  init('experiments',['When the conditions change','当条件发生变化'],
    ['BIGPINE6000 / Experiments','BIGPINE6000 / 实验'],
    ['What happens when the pen gets heavier, or a letter moves after the robot sets it down? Explore 39 tasks, from robot control to search. Each entry identifies the part of the solution that the experiment tests.',
    '笔变重了，或者刚摆好的字母又被推走了，原来的程序还能奏效吗？这里按原实验整理了 39 个任务，逐项说明测试的是哪一部分，从机器人控制到搜索算法。'],
    [[repository+'/tree/'+commit,['Repository ↗','原仓库 ↗']],[file('EXPERIMENTS.md'),['Experiment guide ↗','实验说明 ↗']],
    ['https://x.com/ShuaizhiC54843/status/2138211236999512437',['Author’s post ↗','作者原帖 ↗']],['#tasks',['Browse tasks ↓','浏览任务 ↓']]]);
  const changes={
    letters:{
      label:['Displaced letter','推走字母'],title:['A second push knocks the J out of place','J 又被推离了目标'],
      text:['All 24 starts work without a push. After two pushes, replaying those same motor commands fails every time. Reading the new poses lets the arms pick up the J again. This controller sees simulator poses directly.',
        '无外力时，24 个开局全部通过。将 J 推走两次后，重放原指令全部失败。重新读取物体位姿后，双臂可以再次抓回 J。控制器直接读取仿真位姿。'],
      guide:'five/USAGE.md',total:24,
      labels:[['No pushes','无扰动'],['Two pushes · replay','推两次 · 重放指令'],['Two pushes · feedback','推两次 · 位姿反馈']],scores:[24,0,24]
    },
    load:{
      label:['Pen mass','笔重'],title:['Smoothing helps the light pen and hurts the heavy one','平滑动作对轻笔和重笔的影响相反'],
      text:['Each mass uses the same 64 releases. Smoothing blends adjacent commands. The selector decides whether to smooth from finger motion. Across masses its gain over always moving slowly is uncertain.',
        '三种重量各用同一组 64 次释放。平滑会混合相邻动作，选择器则根据手指运动决定是否平滑。合计三种笔重后，相比始终慢速转动，选择器的收益尚不确定。'],
      guide:'extensions/pen_load/USAGE.md',total:64,weights:['17.5','35','70'],
      labels:[['Slow','慢速'],['Slow + smoothing','慢速加平滑'],['Finger-based selection','按手指运动选择']],scores:[[46,55,53],[60,59,59],[57,47,56]]
    },
    friction:{
      label:['Friction','摩擦'],title:['Grip changes during a spin','转到一半，摩擦变了'],
      text:['Each of 32 releases is tested twice, with friction increased or decreased. A detector reads noisy finger angles. Slowing down helps on this set. The extra benefit of changing finger targets remains uncertain.',
        '32 个开局分别测试摩擦增大和减小。检测器只读带噪声的手指角度。检测后降速在这组试验中有帮助，额外调整手指角度的收益还不确定。'],
      guide:'extensions/pen_switch/USAGE.md',total:64,
      labels:[['Original cycle','原动作'],['Slow at detection','触发后降速'],['Also change targets','再调整手指角度']],scores:[18,27,30]
    },
    gate:{
      label:['Drone gates','无人机门位'],title:['A gate is somewhere else on the map','门偏离了地图上的位置'],
      text:['The drone sees the true gate center within 70 cm. Updating ten waypoints helps it finish the lap. The trained PPO pilot and clock stay fixed. This tests a planning rule on top of a neural controller.',
        '无人机在 70 厘米内才看到门的实际中心。修正十个航点后，完赛次数上升。训练好的 PPO 飞控和时钟保持不变，检验的是神经控制器上层的一条规划规则。'],
      guide:'extensions/drone/USAGE.md',total:32,
      labels:[['Map only','原地图'],['Updated waypoints','修正航点']],scores:[3,26]
    }
  };
  const section=el('section','comparison'),switches=el('div','choices'),panel=el('div','panel');
  panel.setAttribute('aria-live','polite');
  section.append(el('p','eyebrow',['Successful trials · published experiments','成功次数 · 原作者实验']),switches,panel);
  q('main').append(section);
  const view=Object.hasOwn(changes,params.get('test'))?params.get('test'):'letters';
  let mass=Math.max(0,changes.load.weights.indexOf(params.get('grams')));
  function render(key){
    const test=changes[key],left=el('div'),right=el('div','values');
    for(const b of switches.children)b.setAttribute('aria-pressed',String(key===b.value));
    left.append(el('h3',null,test.title),el('p',null,test.text));
    if(test.weights){
      const select=el('select');select.id='weight';select.setAttribute('aria-label',t('Mass','重量'));
      for(const [i,w]of test.weights.entries())select.add(new Option(w+t(' g',' 克'),i));
      select.selectedIndex=mass;
      select.onchange=()=>{mass=select.selectedIndex;update({grams:test.weights[mass]});draw();if(penLink)penLink.href=weightTarget()};
      left.append(select);
    }
    function draw(){
      right.replaceChildren();
      const nums=test.weights?test.scores[mass]:test.scores;
      for(const [i,n]of nums.entries()){
        const track=el('div','track'),bar=el('span',i===nums.length-1?'main':'');
        bar.style.width=(100*n/test.total)+'%';track.append(bar);
        right.append(el('span',null,test.labels[i]),el('span','metric',n+' / '+test.total),track);
      }
    }
    draw();
    const ref=[[file(test.guide),['Read the protocol ↗','查看实验设置 ↗']]];
    const weightTarget=()=>local('','kori-load','mass='+test.weights[mass]);
    if(key==='load'&&window.labCases['kori-load'])ref.unshift([weightTarget(),['Spin this pen →','试试这支笔 →']]);
    if(key==='letters'&&window.labCases['kori-five'])ref.unshift([local('','kori-five'),['Run the arms →','运行双臂 →']]);
    left.append(links(ref));panel.replaceChildren(left,right);
    const penLink=left.querySelector('a[href$="#kori-load"]');
  }
  for(const [k,change]of Object.entries(changes)){
    const b=el('button',null,change.label);b.value=k;
    b.onclick=()=>{update({test:k,grams:k==='load'?change.weights[mass]:null});render(k)};
    switches.append(b);
  }
  render(view);
  const title=el('h2',null,['Task index','任务索引']);title.id='tasks';
  q('main').append(title,el('p','note',['This index includes baselines, task-specific solvers and hybrids. Some tests change a single rule while a trained model stays in the loop. Search a task to see its inputs and implementation.',
    '索引包含基线、针对单个任务的解法和混合方法。有些试验只修改一条规则，仍在调用训练过的模型。可按任务查阅输入和实现。']));
  const bind=filterBar(['Subject','领域'],[['',['All tasks','全部任务']],...groups],['Find a task, e.g. Adroit or ARC','搜索任务，例如 Adroit 或 ARC']);
  const rows=[],sections=[];
  for(const [group,name]of groups){
    const box=el('section'),list=el('div','rows');box.id=group;
    box.append(el('h2',null,name),list);sections.push(box);
    for(const e of experiments.filter(e=>e.group===group)){
      const row=el('article','entry'),heading=el('h3'),detail=el('div');
      row.id=e.id;row.dataset.group=group;row.dataset.search=[...name,...e.name,...e.detail,e.id,...e.files].join(' ').toLowerCase();
      heading.append(anchor('#'+e.id,e.name));
      const ref=[[file(e.guide),['Protocol ↗','实验设置 ↗']],...e.files.filter(f=>f!==e.guide).map(f=>[file(f),f.split('/').pop()])];
      if(window.labCases['kori-load']&&e.id==='pen')ref.unshift([local('','kori-load'),['Change pen mass →','换笔重 →'],'run']);
      if(window.labCases.classic&&e.id==='walker')
        ref.unshift([local('','classic','env=walker&policy=feedback&start=141573682'),
          ['Test foot placement →','对比落脚方式 →'],'run']);
      if(window.labCases['kori-locomotion']&&e.id==='drone')
        ref.unshift([local('','kori-locomotion','control=drone&policy=live&seed=250000'),
          ['Fly racer.py →','运行竞速飞控 →'],'run']);
      if(window.labCases['kori-locomotion']&&['swimmer','quad'].includes(e.id))
        ref.unshift([local('','kori-locomotion','control='+(e.id==='swimmer'?'swim':'kori-quad')),
          e.id==='quad'?['Test the restart →','测试恢复方式 →']:['Try steering →','测试转向 →'],'run']);
      if(window.labCases['kori-transport']&&e.id==='transport')
        ref.unshift([local('','kori-transport'),['Run Transport →','协作搬箱 →'],'run']);
      if(window.labCases['kori-fetch']&&['slide','push','pick'].includes(e.id))
        ref.unshift([local('','kori-fetch','task='+e.id),['Run Fetch →','运行机械臂 →'],'run']);
      if(window.labCases['kori-adroit']&&['hammer','relocate'].includes(e.id))
        ref.unshift([local('','kori-adroit','task='+e.id),
          e.id==='hammer'?['Swing the hammer →','挥锤 →']:['Lift the ball →','搬球 →'],'run']);
      if(window.labCases['kori-digits']&&e.id==='digits')
        ref.unshift([local('','kori-digits','shiftIndex=167&shiftDir=right'),['Center the ink →','居中笔迹 →'],'run']);
      if(window.labCases['kori-racing']&&e.id==='racing')
        ref.unshift([local('','kori-racing','raceSeed=957407521&raceMode=4'),['Race the same track →','对比同一赛道 →'],'run']);
      if(window.labCases['kori-language']&&e.id==='language')
        ref.unshift([local('','kori-language',''),['Try a message →','试试一段文字 →'],'run']);
      if(window.labCases['kori-metaworld']&&e.id==='meta')
        ref.unshift([local('','kori-metaworld','kmTask=stick-push'),['Try Meta-World →','运行 Meta-World →'],'run']);
      if(window.labCases['kori-recommend']&&e.id==='recommend')
        ref.unshift([local('','kori-recommend','recWorld=hidden'),['Try the feed →','试用推荐系统 →'],'run']);
      if(window.labCases['kori-routes']&&e.id==='cvrp')
        ref.unshift([local('','kori-routes','routeTask=cvrp'),['Dispatch the trucks →','派出车队 →'],'run']);
      if(window.labCases['kori-routes']&&e.id==='tsp')
        ref.unshift([local('','kori-routes','routeTask=tsp&routeCase=a280'),['Plan a tour →','规划行程 →'],'run']);
      if(window.labCases['kori-sets']&&e.id==='cover')
        ref.unshift([local('','kori-sets','setTask=cover&setCase=scp42&setMode=5&setSeed=431'),['Cover the requirements →','覆盖所有要求 →'],'run']);
      if(window.labCases['kori-sets']&&e.id==='cut')
        ref.unshift([local('','kori-sets','setTask=cut&setCase=G22&setMode=4&setSeed=401'),['Split the graph →','试试图划分 →'],'run']);
      if(window.labCases['kori-falkenauer']&&e.id==='packing')
        ref.unshift([local('','kori-falkenauer'),['Pack the boxes →','试试装箱 →'],'run']);
      if(window.labCases['kori-graphs']&&e.id==='color')
        ref.unshift([local('','kori-graphs','kgTask=color&kgGraph=queen12_12&kgMode=6'),['Color a graph →','给图着色 →'],'run']);
      if(window.labCases['kori-graphs']&&e.id==='clique')
        ref.unshift([local('','kori-graphs','kgTask=clique&kgGraph=brock200_1&kgMode=3'),['Find a clique →','寻找最大团 →'],'run']);
      if(window.labCases['kori-shop']&&e.id==='shop')
        ref.unshift([local('','kori-shop'),['Schedule the shop →','安排工序 →'],'run']);
      if(window.labCases['kori-blocks']&&e.id==='blocks')
        ref.unshift([local('','kori-blocks'),['Build a tower →','搭建积木塔 →'],'run']);
      if(window.labCases['kori-puzzle15']&&e.id==='puzzle15')
        ref.unshift([local('','kori-puzzle15'),['Solve a puzzle →','解一道滑块题 →'],'run']);
      if(window.labCases['kori-bandit']&&e.id==='bandit')
        ref.unshift([local('','kori-bandit'),['Run the bandits →','比较多臂策略 →'],'run']);
      if(window.labCases['kori-cache']&&e.id==='cache')
        ref.unshift([local('','kori-cache'),['Compare evictions →','对比缓存淘汰 →'],'run']);
      if(window.labCases['kori-grid']&&e.id==='minigrid')
        ref.unshift([local('','kori-grid','gridTask=box&gridV=4'),['Fetch the box →','取回箱子 →'],'run']);
      if(window.labCases['kori-grid']&&e.id==='babyai')
        ref.unshift([local('','kori-grid','gridTask=blocked&gridV=3'),['Clear the doorway →','移开门前障碍 →'],'run']);
      if(window.labCases['kori-mapf']&&e.id==='mapf')
        ref.unshift([local('','kori-mapf','fleet=210&priority=risk'),['Route 210 robots →','规划 210 台机器人 →'],'run']);
      if(e.id==='act')ref.unshift([local('',window.labCases['kori-five']?'kori-five':'notes-kori-five'),['Two pushes →','双次扰动 →'],'run']);
      detail.append(el('p',null,e.detail),links(ref));
      row.append(heading,detail);list.append(row);rows.push(row);
    }
    q('main').append(box);
  }
  bind(rows,sections);reveal();
})();
