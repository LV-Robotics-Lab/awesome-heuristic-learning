(()=>{
  const {q,el,t,anchor,local,links,init,filterBar,reveal,pick}=window.guide;
  const entries=window.catalog.entries.filter(e=>e.topic==='solved-jepa');
  const variant=id=>window.catalog.variants[id];
  const direct=id=>Object.hasOwn(window.labCases,variant(id)?.demo||id);
  const sets=[
    ['jepa2265',2265,['RGB, no task name','RGB，无任务名'],'≥99%','≥99%'],
    ['myjepa',4335,['RGB + task','RGB 加任务名'],'≥99%','≥99%'],
    ['jepa4948',4948,['RGB, no task name','RGB，无任务名'],'≥99%','≥99%'],
    ['jepa-jiufeng',6287,['RGB on the manipulation tasks','操作任务使用 RGB'],'≥99%','≥99%'],
    ['jepa-fivecpu',4918,['Overhead RGB','俯视 RGB'],'96.67%','96%',['Earbuds','耳机']],
    ['jepa-copula',5099,['Simulator state, early version','仿真状态，早期版'],'—','0%',['Cube','魔方']],
    ['jepa999',999,['Point clouds + helpers','点云及外部函数'],'100%','99.8%'],
    ['code2jepa',3517,['Object and gripper state','物体和夹爪状态'],'100%','100%'],
    ['jepa4868',4868,['RGB + robot joints','RGB 和关节读数'],'100%','100%']
  ];
  const challenge='https://x.com/Trinkle23897/status/2137792253796175998';
  const criteria='https://x.com/Trinkle23897/status/2138333168549929306';
  const entry=id=>entries.find(x=>x.id===id);
  const post=id=>entry(id).links['Weng’s reply'];
  const notes=id=>local('','notes-'+id);
  const action=id=>{
    if(!direct(id))return [notes(id),['Details','详情']];
    if(variant(id))return [local('',variant(id).demo,variant(id).query),['Run →','运行 →'],'run'];
    if(id==='jepa4868')return [local('',id),['Approach →','测接近 →'],'run'];
    if(id==='jepa-copula')return [local('',id),['Compare →','对比 →'],'run'];
    return [local('',id),['Run →','运行 →'],'run'];
  };
  init('jepa',['Five tabletop tasks','五个桌面操作任务'],
    ['Solved JEPA / Robot manipulation','Solved JEPA / 机器人操作'],
    ['Arrange four letters, turn a cube face, put markers in a cup, pack earbuds, then recover after a push. The programs solve different reconstructions of these scenes. What can each one see, and when can it look again?',
     '排列四个字母、转动魔方一面、把笔插进杯子、放好耳机，再测试字母被推走后能否恢复。各个程序使用不同的重建环境。它们能看到什么，又能在什么时候重新观察？'],
    [[challenge,['Original challenge ↗','挑战原帖 ↗']],[local('','jepa2265'),['Try two RGB controllers →','对比两种 RGB 策略 →']],['#browse',['All projects ↓','全部项目 ↓']]]);
  const section=el('section','manifest');
  section.append(el('h2',null,['Nine submissions tested by Jiayi Weng','翁家翌复测的九份程序']),
    el('p','note',['In the shifted test the objects start in new positions. The push during a trial is a separate task. Weng measured the sizes and success rates below in his own simulations. The links on the right open the browser implementations or their source notes.',
    '「换开局」表示改变物体初始位置。运行中推走字母是另一项任务。表中大小和成功率来自翁家翌在自建仿真中的复测。右侧链接进入浏览器实现或资料说明。']));
  const head=[['Author','作者'],['Bytes','字节'],['Input or scope','输入或范围'],['Usual start','常规'],['Shifted start','换开局'],['Here','本站']];
  const wrap=el('div','table-wrap'),table=el('table'),header=table.createTHead().insertRow(),body=table.createTBody();
  table.setAttribute('aria-label',t('Weng’s independent tests','翁家翌独立复测'));
  for(const h of head){const th=el('th',null,h);th.scope='col';header.append(th)}
  for(const [id,size,input,before,after,task]of sets){
    const e=entry(id),url=e.links.X;
    const row=body.insertRow(),author=el('th');
    author.scope='row';author.append(anchor(url,'@'+new URL(url).pathname.split('/')[1]));
    row.append(author,el('td',null,size.toLocaleString('en-US')),el('td',null,input));
    for(const [i,score]of [before,after].entries()){
      const cell=el('td',null,score);cell.dataset.label=pick(head[i+3]);
      if(task)cell.append(el('small',null,task));row.append(cell);
    }
    row.insertCell().append(anchor(...action(id)));
  }
  wrap.append(table);
  const refs=el('div','references');
  refs.append(el('p','note',[
    'The earbud and cube rows isolate the exceptions Weng reported. He gave no separate nominal cube figure. The early 5,099-byte policy used a fixed cube position. The browser also includes a revised 5,081-byte policy. Sizes exclude different helpers and environments.',
    '耳机、魔方两行只列翁家翌报告的例外，常规魔方成绩未单列。早期 5,099 字节版写死了魔方位置，网页另提供修复后的 5,081 字节版。各程序对辅助函数、环境的计量口径不同。']),
    links([[post('jepa2265'),['First six results ↗','首批六人复测 ↗']],[post('jepa999'),['Three more results ↗','补充三人复测 ↗']]]));
  const scope=el('p','note',[
    'Weng’s invitation asked for all five tasks within a day, about 5 KB of code, 99% success and some generalization. He later specified public code and a post that mentioned him or quoted his essay. These are the goals of the challenge. The table includes near misses and covers only the submissions he reported testing.',
    '翁家翌的挑战目标是一天内用约 5 KB 代码完成五项任务，成功率达到 99%，并能泛化。他后来补充了公开代码、发帖提及他或引用文章等要求。表中保留了接近目标的结果，范围仅限于他公开复测的九份程序。']);
  scope.append(' ',anchor(criteria,['Submission criteria ↗','征集说明 ↗']));
  section.append(wrap,refs,scope);q('main').append(section);
  const h=el('h2',null,['Programs and environments','程序和实验环境']);h.id='browse';
  q('main').append(h,el('p','note',[
    'The counts in this section use each project’s own tests unless stated otherwise. Open a program’s verification notes to see which trials were run here. An approach test ends before contact, so it cannot measure grasp success.',
    '下方成绩如无特别说明均按各项目自己的测试。打开程序的验证说明可查看本站实际运行范围。接近测试在接触前结束，无法衡量抓取成功率。']));
  const bind=filterBar(['Availability','查看范围'],[['',['All projects','全部项目']],['runs',['Runs here','本站可运行']],['first',['Approach only','仅测试接近']],['source',['Further reading','资料与外部实验']]],['Find a policy, author or sensor','搜索策略、作者或传感器']);
  const list=el('div','rows'),rows=[];list.id='field';q('main').append(list);
  for(const e of entries){
    const id=e.id,which=sets.find(a=>a[0]===id);
    const row=el('article','entry'),heading=el('div'),name=el('h3'),info=el('div');
    row.id=id;
    row.dataset.group=!direct(id)?'source':id==='jepa4868'?'first':'runs';
    row.dataset.search=[e.id,e.author,...e.name,...e.summary,...e.detail,...(which?.[2]||[]),which?.[1]||'',...Object.values(e.links)].join(' ').toLowerCase();
    name.append(anchor('#'+id,e.name));
    heading.append(name,el('div','by',e.author));
    const linkset=[action(e.id)];
    if(id==='jepa-copula')linkset.push(
      [local('',id,'task=disturb&push=2&layout=20000'),['Reverse a push →','反向推力 →'],'run'],
      [local('',id,'task=shuffle&layout=27'),['Solve the cube →','六面复原 →'],'run']);
    if(id==='richard')linkset.push(
      [local('','jepa-copula','task=disturb&revision=richard&push=2r&layout=207118928615574724'),['Where the original wins →','看原版胜出的开局 →'],'run']);
    if(id==='jepa1827')linkset.push(
      [local('',id,'layout=plus-5&revision=small'),['Wider starts →','放宽开局 →'],'run'],
      [local('','kori-five','task=cube&revision=gerald-strong&layout=1'),['Pose feedback →','位姿反馈 →'],'run']);
    if(direct(id))linkset.push([notes(id),['Details','详情']]);
    const {Code,Demo,X}=e.links;
    if(Code)linkset.push([Code,['Code ↗','源码 ↗']]);
    if(Demo)linkset.push([Demo,['Author’s demo ↗','原作者演示 ↗']]);
    if(X)linkset.push([X,['Post ↗','原帖 ↗']]);
    if(id==='twintable')linkset.push(
      [local('',id,'task=bud&layout=809&shift=1&revision=after'),['Clear the lid →','越过盒盖 →'],'run'],
      [local('',id,'task=disturbed&layout=20003&shift=1'),['Two pushes →','两次扰动 →'],'run']);
    if(id==='green-j')linkset.push(
      [local('',id,'revision=301&layout=84&paint=EPJA'),['Match the strokes →','按笔画识别 →'],'run'],
      [local('',id,'revision=302&layout=84&paint=EPJA'),['Compare colors →','按色块识别 →'],'run']);
    if(id==='hl879')linkset.push([local('',id,'task=sequence&layout=paired&seed=9'),['Compare trial 9 →','对照开局 9 →'],'run']);
    const boundaries={
      twintable:['On the same earbud start, watch a 120 mm carry collide and a 185 mm carry clear the lid. The two heights pass 10 and 32 of the 32 public stress cases respectively.','同一耳机开局，搬运高度 120 毫米时碰盖，185 毫米时越过盒盖。32 个公开压力测试中分别通过 10 个和 32 个。'],
      'green-j':['Layout 84 keeps the letters in place while you swap their paint. Open First choice to see which region each program picks for J.','开局 84 只换涂色，字母位置不变。查看首次选择，对比两份程序把哪个区域认成了 J。'],
      hl879:['One point cloud program handles the letters, cube, pen and earbud. Its fifth task is a sequence of three. Run paired trial 9, then switch to N5 to see how the final placement changes. The environment checks gripper geometry.', '同一程序看点云排列字母、转魔方、插笔和放耳机。第五项把三项任务连做。在配对组的 9 号开局切换到 N5，观察字母的最终位置。环境按夹爪几何判定。'],
      'jepa3d':["Push two letters out of place on layout 70101. Watch each wrist camera as the arms recheck their grip. Chrome and native MuJoCo both missed J on clean layout 70094.", "试试开局 70101，把两个字母推开，再看双臂如何用腕部相机检查抓取。无扰动的 70094 中，Chrome 和原生 MuJoCo 都没放好 J。"],
      'hl3550':["On Impact, watch the ram move the block. The controller measures its new position from later images. The other four tasks use just the first RGB frame.", "试试撞击恢复。撞杆移开方块后，程序从后续图像重新定位。其余四项任务只用第一帧 RGB。"],
      'piper3658':['Try release 318. A push moves E after placement, so the arms return to it. Browser and native verdicts and durations agreed across 2,500 trials. The controller reads simulator poses.','试试第 318 局。外力推走已经摆好的 E，机械臂会回来纠正。浏览器和原生仿真在 2,500 局的成败与时长上均一致。控制器读取仿真位姿。'],
      'camera4999':["Two arms choose a routine from one noisy overhead image, then use the gap between the fingers to check grasps. Change the seed to see where they lose track of a letter.", "双臂根据带噪声的俯视图选择任务，拼字时还会读取指间距来检查抓取。换个种子可以观察它们什么时候找不到被拨走的字母。"],
      'five4564':["The controller reads joints and object poses. Chrome and native MuJoCo both passed 500/500 normal starts and 499/500 shifted starts. The groups use different seeds. Watch the wrong hand touch a marker on shifted start 13.", "程序读取关节和物体位姿。浏览器和原生 MuJoCo 都通过 500/500 个常规开局和 499/500 个平移开局。两组使用不同种子。留意平移组插笔第 13 局，另一只手碰到了笔。"],
      'evojepa':["Watch the second photo shift from 4.02 to 4.14 seconds. Both versions locate the letters from two RGB frames.", "两版都只从两帧彩色图像定位字母。第二次拍照从 4.02 秒移到 4.14 秒。"],
      'myjepa':['The browser matched the verdicts of 45 selected native trials, including all 20 failures in the 25,000-trial test. The policy uses a wrist image before the final descent.','浏览器复查了 45 个选定开局，全部判定一致，其中包括 25,000 次原生测试里的全部 20 次失败。策略在夹爪最后下落前拍摄腕部图像。'],
      'make-it-miss':['Run all five tasks with the same 4,050-byte program. Compare a single photograph with the later programs on Shoves. The archived trials contain one miss in 50,000.','同一份 4,050 字节程序运行五项任务。选“推移”对比只看一次与多次观察。作者的 50,000 次归档中有一次失败。'],
      'letters1746':['Chrome and native Python agreed on all 32 selected outcomes, including the 15 published misses. Try forcing the gripper open on A in layout 3640007.','Chrome 与原生 Python 在所选 32 次测试中逐次判定一致，包含作者公布的 15 次失败。可选布局 3640007，观察夹取 A 时被强制张开的夹爪。'],
      'demoparty':['The same 12 trials across four tasks passed in Chrome and native Python. Both versions used all 385 camera frames.','四项任务共 12 个本地开局，Chrome 和原生 Python 均通过，取图总数同为 385 帧。'],
      'kori-five':['On 24 paired starts, switching from replay to pose feedback recovered the displaced letter every time. Try both with the same layout.','24 组相同开局中，重放指令均失败，使用位姿反馈均成功。可切换两种模式观察被推走的字母。'],
      'jepa999':['The published program runs with reconstructed point clouds and gripper helpers. It passed 40 local layouts and missed when pushed after the final scan.','原程序由本站重建的点云和夹爪函数驱动。40 个本地布局均通过，最后一次扫描后再推走物体则会抓空。'],
      jepa1827:['Try the wider cube start 5. Small mistakes it for the letter task. Robust chooses the cube routine. The separate push experiment gives both arms simulator poses.','试试放宽开局的方块第 5 局。Small 误选了拼字，Robust 则走转方块的分支。另一个推扰实验直接给双臂提供仿真位姿。'],
      jepa4plus1:['Switch versions on cube #57 from the first set. The same cube pose exposes a difference in how long the two arms grip it.','选择第一组第 57 局，切换程序版本，在相同魔方位姿下比较双爪同时受力时长。'],
      giuliano:['The default run includes two timed pushes on the J. Watch the arms stop for a new image before the next grasp.','默认开局会有两次推扰。观察双臂何时停下、读取新画面，再抓起字母 J。'],
      'jepa-copula':['The revised version passed 5,000/5,000 tests in Chrome. That score covers one layer on a stand. The separate solver can pick up the cube and turn any face.','修复版在 Chrome 中通过 5,000/5,000 次测试。其中魔方只在支架上转动一层。另一个六面复原程序能拿起魔方，换手翻转后转动任意面。'],
      'jepa-fivecpu':['Chrome and native MuJoCo each finished 498/500. The case lid failed to close in two starts.','本站 Chrome 与原生 MuJoCo 各通过 498/500 次。有两次耳机盒盖未关好。'],
      'jepa4868':['Our browser test checks the first approach on synthetic RGB pairs. It tracks a 10 mm shift in 460/500 pairs.','本站浏览器只测合成 RGB 上的首次接近。500 对图中有 460 对跟上了 10 毫米的平移。'],
      'code2jepa':['The original Python policy passed 38/40 trials in our reconstructed gripper scenes. The two misses both involved markers.','原 Python 策略在本站重建的夹爪环境中通过 38/40 次。两次失败都发生在插笔任务。'],
      richard:['Run the same push on both programs. In start 20007 the new gripper plan recovers J at the edge. Reverse the Y component on the linked test case and only the original finishes in time.','用同一推力对比两版。开发例 20007 中，新版能把桌边的 J 拨回。另一个反 Y 测试中，只有原版在规定时间内完成。'],
      'intact5kb':['Try the four arm strategies on PAJE. Change one setting at a time and watch which hand picks up each letter. All 384 layouts use the recorded first image. Restore J also includes the original 4,430-byte timed controller. The earbud task is available in the source.','从 PAJE 开局试四种分工。每次只改一项，观察每个字母由哪只手去抓。384 个布局都使用对应的初始仿真截图。切换到「复位 J」还能运行早期的 4,430 字节定时策略，耳机任务可查原始代码。'],
      'jepa-jiufeng':['The browser runs the Trinkle and INTACT reconstructions. The full seven-task release has a different size.','本站运行 Trinkle 和 INTACT 两套重建环境。完整七任务包的大小另计。'],
      'jepa1593':['Switch programs on the same PiPER start to compare the cameras and recovery decisions.','在同一个 PiPER 开局上切换两套程序，可对比两者的取帧和恢复决策。']
    };
    info.append(el('p',null,e.summary));
    if(direct(id)&&boundaries[id])info.append(el('p','small',boundaries[id]));
    info.append(links(linkset));row.append(heading,info);list.append(row);rows.push(row);
  }
  bind(rows);reveal();
})();
