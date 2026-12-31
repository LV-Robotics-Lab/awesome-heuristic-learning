import {menus,inset} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {inspection} from './inspection.js';

// The 48 columns in results/search.csv. "unseen" was used in development.
const dev=['aperture','reserve','handle','unseen'].flatMap((name,i)=>
  [[0,1,2,3,4,5,6,7,8,16,24,32],[0,1,2,3,4,5,6,7,20,23,47,18],
   [0,1,2,3,4,5,8,11,18,19,22,27],[0,1,2,3,4,5,6,7,8,9,10,11]][i].map(k=>name+'-'+k));
const fresh=Array.from({length:120},(_,i)=>'fresh-'+i);
const paired={
  impact:['Impact · 4','撞击 · 4 件'],test:['Test #42 · 5','测试 #42 · 5 件'],
  difficult:['Obstacles · 7','障碍 · 7 件'],stream:['Arrivals · 12','陆续落下 · 12 件'],
  live:['Mixed · 8','混合 · 8 件'],desk:['Desk · 8','桌面 · 8 件'],
  tight:['Tight · 8','紧凑 · 8 件'],dev:['Dev #42 · 5','开发 #42 · 5 件']
};
const families=['PiFrame','Keyhole','Ratchet','Trestle','Eccentric','Switchback'];
const probes=['Scissors','Knife','Ribbon','Tissue'];
const parts={Nut:'螺母',Key:'钥匙',Eraser:'橡皮',Cell:'电池',Scrap:'纸片',Clip:'夹子',Cap:'瓶盖',Tile:'薄片',
  Spool:'线轴',Ring:'环',Badge:'徽章',Card:'卡片',Book:'书',Ball:'球',Bobbin:'绕线轴',PiFrame:'π 形架',Keyhole:'锁孔环',Ratchet:'棘轮',Trestle:'三角架',Eccentric:'偏心环',
  Switchback:'折线架',Knife:'刀',Scissors:'剪刀',Tissue:'纸巾',Ribbon:'带子',Rake:'耙子',Crank:'曲柄',
  Bow:'弓形件',Bridge:'桥架',Buckle:'搭扣',Bulldog:'长尾夹',Butterfly:'蝶形件',
  Cross:'十字件',Die:'骰子',Drive:'驱动件',Dumbbell:'哑铃',Egg:'蛋形件',Elbow:'弯头',FanKey:'扇形键',
  Fork:'叉形件',Frame:'框架',Gasket:'垫圈',Gear:'齿轮',Hanger:'挂架',Impeller:'叶轮',
  Ladder:'梯形架',Lid:'盒盖',Opener:'开瓶器',Pulley:'滑轮',Punnet:'托盘',Rosette:'花盘',
  Scroll:'卷形件',Shuttle:'梭形件',Spectacles:'眼镜框',Spoon:'勺子',Star:'星形件',Stick:'短棒',
  Tee:'T 形件',TwinLoop:'双环',Wrench:'扳手',Slotted:'槽板',Carabiner:'登山扣',Rotor:'转子',Flange:'法兰',Serpentine:'蛇形件',ClipRail:'夹轨',
  Tripod:'三脚架',Crown:'冠形件',Keyplate:'钥匙板',Link:'连杆',Clamp:'夹钳',Anvil:'砧块',Caliper:'卡尺'};
const phases={settle:'等待静止',approach:'接近',align:'对齐',look:'环视',descend:'下探',
  close:'闭爪',extract:'提取',lift:'抬升',transfer:'搬运',release:'松手',home:'归位',
  clear:'抬高',slide:'推开',rescan:'重新扫描',settling:'等待落稳',done:'结束'};
export function settings(params){
  const id=params.get('task');
  const shared=Object.hasOwn(paired,id);
  const task=dev.includes(id)||fresh.includes(id)||shared?id:'film';
  const n=Number(params.get('cue')),cue=Number.isInteger(n)&&n>0&&n<=(task==='film'||shared?24:4)?n:0;
  return {task,cue,seekContact:task==='impact'&&params.get('cue')==='contact',seekReplan:task==='impact'&&params.get('cue')==='replan',rule:params.get('rule')==='2'&&(task==='film'||dev.includes(task))?2:13};
}
export function controls(ctx){
  const {panel,t,options,send,reload}=ctx,{task,rule}=options;
  const film=task==='film',scissors=task==='handle-8',newSet=fresh.includes(task);
  const previous=Object.hasOwn(paired,task),impact=task==='impact';
  const mark=sourceTrace(panel,t,rule===2?'one.py Δ':'one.py');
  const sensor=inset(panel,t,480,270);
  const name=k=>t(k,k.replace(/^[a-z]+/i,base=>parts[base]||base));
  const start=(key,n=13,chosen=0)=>{
    const u=new URL(location.href);
    u.searchParams.set('task',key);
    if(n===2)u.searchParams.set('rule','2');else u.searchParams.delete('rule');
    if(chosen){u.searchParams.set('cue',chosen);panel.scrollIntoView({block:'start'})}
    else u.searchParams.delete('cue');
    u.searchParams.delete('line');u.searchParams.delete('layout');
    history.replaceState(null,'',u);reload();
  };
  const pick=menus(ctx,(key,value)=>{
    if(key==='rule')start(task,+value);
    else if(key==='task')start(value==='fresh'?'fresh-63':value==='search'?'aperture-0':value==='previous'?'impact':value);
    else start(value,rule);
  });
  pick('task',t('Starting scenes','起始场景'),[
    ['film',t('Moving · 15','动态 · 15 件')],['handle-8',t('Scissors','剪刀')],
    ['fresh',t('Test · 120','测试 · 120 局')],['search',t('Search · 48','开发 · 48 局')],
    ['previous',t('Earlier · 8','旧场景 · 8 局')]],
    film||scissors?task:newSet?'fresh':previous?'previous':'search');
  if(film||scissors){
    pick('rule',t('Contact score','接触评分'),
      [[13,t('24 B · Rule 13','24 B · 规则 13')],[2,t('Count · Rule 2','点数 · 规则 2')]],rule);
  }else if(previous){
    pick('layout',t('Shared scenario','共用场景'),Object.entries(paired).map(([k,n])=>[k,t(...n)]),task);
  }else{
    const keys=newSet?fresh:dev;
    pick('layout',t('Trial ID','试验编号'),keys.map((key,i)=>[key,newSet?
      '#'+i+' · '+name(i<72?families[i%6]:probes[i%4]):key]),task);
  }
  for(const [id,url] of [['nero-style','../nero/style.css'],['one-style','./style.css']]){
    if(document.getElementById(id))continue;
    const link=document.createElement('link');
    link.id=id;link.rel='stylesheet';link.href=new URL(url,import.meta.url);document.head.append(link);
  }
  const bench=panel.querySelector('.bench');
  bench.classList.add('nero','nerone');
  panel.querySelector('.program-size').textContent=rule===2?t('8,712 B · control','8,712 B · 对照'):'8,717 B';
  const intro=rule===2?t('Rule 2 changes just the ranking line. It favors the stronger minimum point count. ',
    '规则 2 对照仅替换评分行，优先让两侧点数中的较小值尽量大。'):t(
    'Rule 13 weighs each contact’s distance against its own point count. ',
    '规则 13 分别用两侧的支撑点数与距离计算夹取代价。');
  const focus=film?t('Twelve impulses send new objects onto the desk. Pause at a score to inspect the wrist points below.',
    '12 次力脉冲将新物体送到桌面。点击「查看评分」，下方显示腕部相机测到的点。'):
    scissors?t('Compare the two rules on this same pair of hinged scissors. The blade indicator measures contact in simulation only.',
      '在同一把铰接剪刀上比较两种规则。刃部受力只用于仿真诊断。'):
    impact?t('After the nut hits the eraser, look at the wrist view that cancels this grasp. The new test uses a 6 mm depth residual. The earlier test uses 16 mm of 3D separation.',
      '螺母撞开橡皮后，点击「定位重规划」可查看近距离深度图。新版检查投影深度差是否超过 6 毫米，旧版检查三维点间距是否超过 16 毫米。'):
    previous?t('This is a separate comparison on the earlier NERO layouts. The current program controls the arm. Use the link under the scene to run the previous controller at the same start.',
      '在旧场景上单独测试新版程序。使用下方链接可以让旧程序从同一开局重新计算。'):
    newSet?t('This is one of 120 separate test starts. Inspect its actual depth points and final placement below.',
      '这是 120 个独立测试开局之一。下方可查看实际深度点和最终判定。'):
    t('The author used these 48 starts to choose a rule. They include the group called “unseen”.',
      '作者用这 48 个开局筛选规则，其中也包括名为 unseen 的一组。');
  panel.querySelector('.blurb').textContent=intro+focus;
  const inspector=inspection(bench,t,options,start,previous,name);
  const badge=document.createElement('div'),jump=document.createElement('button');
  badge.className='nero-phase';jump.type='button';jump.className='nero-jump';
  let seek=options.cue>0||options.seekReplan||options.seekContact;
  jump.textContent=options.cue?t('Attempt #','第 ')+options.cue+t('',' 次尝试'):options.seekContact?t('First contact','首次碰撞'):impact?t('Find replan','定位重规划'):t('See score','查看评分');
  jump.title=options.cue?t('Run from reset to that proposal','从头计算到这次尝试'):
    options.seekContact?t('Run to the first physical hit','从头算到第一次撞击'):impact?t('Run from reset to the cancellation','从头计算到取消这次夹取'):t('Run from reset to the first score','从当前开局重新计算到第一次评分');
  jump.onclick=()=>{jump.disabled=true;send('checkpoint')};
  return {
    liveSource:true,
    mount(){sensor.mount();panel.querySelector('.viewport').append(badge,jump)},
    hide(){sensor.hide()},
    paint(s){
      const a=s.nero;
      mark(a.path,a.at);
      if(s.reset||!a.photo)sensor.clear();
      if(a.pixels){
        const camera=a.photo.grouped?t('Groups','分组'):t('Depth','深度');
        sensor.paint(a.pixels,camera+' · '+a.photo.time.toFixed(2)+'s');
      }
      if(s.reset||s.checkpoint)jump.disabled=false;
      jump.hidden=a.found||!!a.score;
      const word=a.stage[0].toUpperCase()+a.stage.slice(1);
      const label=a.proposing?t('Rank','排序')+' #'+(a.offer.index+1):
        a.note?.includes('>')?t('Replan','重规划'):t(word,phases[a.stage]||word);
      const force=a.pressure?.map(x=>x.toFixed(1)).join(' / ');
      const extra=a.note||(force?force+' N':'');
      badge.textContent=a.score?a.score.carried+' / '+a.score.total+t(' delivered',' 件已送达'):
        [a.active?name(a.active):'',label,extra].filter(Boolean).join(' · ');
      badge.classList.toggle('warning',!!a.note?.includes('>'));
      badge.title=force?t('Normal force on each pad','两侧指垫的法向力'):t('Names come from the evaluator','名称来自评测器');
      inspector.paint(a,s.reset);
      if(seek&&s.start){seek=false;jump.disabled=true;send('checkpoint')}
    }
  };
}
