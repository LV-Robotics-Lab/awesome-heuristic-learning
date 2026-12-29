// Only the selected recording is requested. Filenames follow the authors'
// project media index and RoboTwin viewer. Counts are the published outcomes.
window.pixelArchive = function pixelArchive(entry, metadata, tr) {
  const groups = [];
  const title = id => id.replaceAll('_',' ').replace(/\b(rgb|jepa|usb|cd)\b/gi,w=>w.toUpperCase()).replace(/^./,c=>c.toUpperCase());
  const base=entry.links.Project, lab=new URL('./',entry.links.RoboTwin).href;
  const add=(group,url,label,source=base,note='')=>{
    const media={kind:'video',url,label:[label,label],source,note};
    const idx=entry.films.push(media)-1;
    let g=groups.find(x=>x.name===group);
    if(!g){g={name:group,clips:[]};groups.push(g)}
    g.clips.push({idx,label});
  };
  const names={
    insert:['Small pin','插针'],battery:['Battery','装电池'],mahjong:['Mahjong','配对麻将'],erase:['Erase a whiteboard','擦白板'],
    knot:['Tie a knot','打结'],towel:['Fold a towel','叠毛巾'],clothes:['Fold a garment','叠衣服'],cube:['Turn a cube','转魔方'],
    screw:['Pass a screwdriver','递螺丝刀'],dolls:['Nested dolls','套娃'],pack:['Pack toys','装玩具'],reveal:['Find the ball','找球'],
    digit:['Draw a digit','写数字'],replan:['Pick up a toy again','重新抓玩具'],coffee:['Coffee','准备咖啡'],toast:['Toast','准备吐司'],
    memory:['Memory','记忆'],regrasp:['Regrasp','重新抓取'],digits:['Digits','数字'],letters:['Letters','字母'],
    generate:['Policy generation','策略生成'],drone:['Drone race','无人机竞速'],dexterous:['Dexterous hands','灵巧手与动态任务'],
    p_track:['Tracking','追踪'],p_peg:['Locate pin','插针定位'],p_batt:['Find battery','电池定位'],p_doll:['Find doll','套娃定位'],
    p_cube:['Find cube','魔方定位'],p_fold:['Estimate fold','折叠位置'],m_peg:['Pin motion','插针运动'],m_cube3p:['Cube motion','魔方运动'],
    m_erase:['Wipe','擦除'],m_towel:['Fold','折叠'],m_batt:['Insert battery','电池插入'],m_cup:['Cup motion','杯子运动'],
    d9_toy_missed:['Missed grasp','漏抓'],d9_toy_replan:['Replan','重新规划'],d9_toy_in:['Placement','放置'],
    d9_dig_wait:['Wait for input','等候输入'],d9_dig_read:['Read a digit','读取数字'],d9_dig_drawn:['Draw','写数字'],
    pcp_dexs0_spray:['Spray painting','喷漆'],pcp_drone_racing:['Drone racing','无人机竞速'],pcp_juggle_pen:['Juggling and pen spinning','颠球与转笔'],
    pcp_leap_rotate:['LEAP · Cube rotation','LEAP · 方块掌内旋转'],pcp_pusht:['Push T','推 T 形块']
  };
  const slugName=id=>names[id]?tr(...names[id]):title(id);
  const {clips,tasks}=metadata;
  entry.films=[];
  const intro=tr('Overview','概览');
  add(intro,base+'assets/video/teaser.mp4',tr('Project film','项目短片'));
  add(intro,lab+'assets/highlights_grid.mp4?v=5',tr('RoboTwin montage','RoboTwin 集锦'),lab);
  for(const [kind,en,cn] of [['uncut','Real robot · Full runs','真机 · 完整实验'],['card','Real robot · Short clips','真机 · 短片'],
      ['update','Simulation · Updates','仿真 · 新任务'],['dive','Task walkthroughs','任务详解'],['feat','Memory and retries','记忆与重试'],
      ['gen','Generating a policy','生成策略'],['method','Perception and motion','感知与动作'],['adapt','Adaptation','环境变化']]){
    for(const [id,speed] of Object.entries(clips[kind])){
      const name=slugName(id.replace(/_code$/,''))+(id.endsWith('_code')?tr(' · code',' · 代码'):'');
      add(tr(en,cn),base+'assets/video/'+kind+'/'+id+'.mp4',name+(speed===1?'':' · '+speed+'×'));
    }
  }
  for(const id of Object.keys(names).filter(x=>x.startsWith('pcp_'))){
    const file='assets/news/'+id+'.mp4';
    add(tr('Repository clips','代码库原片'),'https://raw.githubusercontent.com/Jianghanxiao/PixelCodePolicy/'+entry.release+'/'+file,
        slugName(id),entry.links.Code+'/blob/'+entry.release+'/'+file);
    const film=entry.films.at(-1);
    if(id==='pcp_leap_rotate'){
      film.policy=entry.links['LEAP cube'];
      film.note=tr(
        'The LEAP hand turns a cube using two RGB cameras and 16 measured joint angles. It executes four targets at 20 Hz before checking again, about five decisions per second. The authors report 179 successes in 200 simulation trials and 195 for their RL expert. The 103 B Revo3 program turns a sphere using time alone.',
        'LEAP 手读取两路 RGB 图像和 16 个关节实测角度，转动方块。每秒发出 20 组关节指令，每执行 4 组重新决策一次，约每秒 5 次。作者报告仿真成功 179/200，强化学习专家为 195/200。103 B 的 Revo3 则只读时间，转的是球。');
    }else if(id==='pcp_juggle_pen'){
      film.policy=entry.links['Pen spinning'];
      film.note=tr(
        'In the pen task, two RGB views and 20 joint angles guide a 19-second routine. The hand executes four of 16 targets at 50 Hz before observing again. The authors report 170 successes in 200 simulation trials and 194 for the RL policy.',
        '视频中的转笔任务持续 19 秒。策略读取两路 RGB 图像和 20 个手指关节角，每次给出 16 组目标，以 50 Hz 执行前 4 组后重新观测。作者报告仿真成功 170/200，强化学习策略为 194/200。');
    }
  }
  const community=tr('Independent trials','独立实验');
  const towel=tr('Sambhav Gupta · Fold towels','Sambhav Gupta · 叠毛巾');
  groups.push({name:community,clips:[{idx:entry.films.length,label:towel}]});
  entry.films.push({kind:'x',source:entry.links['Folding towels'],label:[towel,towel],
    note:tr('Sambhav Gupta compares direct control and a program written from a single demonstration. The author sped up the footage 60×.','Sambhav Gupta 比较了直接控制与参考一次示范写出的程序。原帖录像为 60 倍速。')});
  for(const id of Object.keys(tasks).sort()){
    const task=tasks[id], group='RoboTwin · '+title(id);
    for(const [num,seed,ok] of task.scenes){
      const track='assets/videos/'+id+'/policy-a/test-'+String(num).padStart(3,'0')+'.mp4';
      const label=tr('Test ','测试 ')+num+' · '+(ok?tr('Pass','成功'):tr('Fail','失败'));
      const note=tr('Author’s test','作者测试')+' · '+task.passed+'/100 · seed '+seed;
      add(group,lab+track,label,entry.links.RoboTwin+'#task-'+id,note);
      entry.films.at(-1).policy=entry.links.Code+'/tree/'+entry.release+'/robotwin/'+id+'/policy';
    }
  }
  return groups;
};
window.pixelSelector = function pixelSelector(host,groups,select,tr){
  const group=document.createElement('select'),clip=document.createElement('select');
  group.ariaLabel=tr('Recording group or RoboTwin task','演示分组或 RoboTwin 任务');
  clip.ariaLabel=tr('Recording','录像');
  const first=groups.findIndex(g=>g.name.startsWith('RoboTwin · '));
  for(const [i,groupTitle] of [[0,tr('Project videos','项目视频')],[first,'RoboTwin · 50 '+tr('tasks','个任务')]]){
    const section=document.createElement('optgroup');section.label=groupTitle;
    for(let k=i;k<(i===first?groups.length:first);k++)section.append(new Option(groups[k].name,String(k)));
    group.append(section);
  }
  const go=()=>select('film-'+clip.value);
  function fill(){
    clip.replaceChildren(...groups[+group.value].clips.map(c=>new Option(c.label,String(c.idx))));
  }
  group.onchange=()=>{fill();go()};
  clip.onchange=go;
  host.append(group,clip);
  fill();
};
