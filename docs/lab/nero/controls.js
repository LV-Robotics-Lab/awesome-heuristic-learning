import {menus,inset} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';

const scenarios={
  impact:['Impact · 4','撞击 · 4 件'],
  difficult:['Obstacles · 7','障碍 · 7 件'],
  stream:['Arrivals · 12','陆续落下 · 12 件'],
  live:['Mixed · 8','混合 · 8 件'],
  desk:['Desk · 8','桌面 · 8 件'],
  tight:['Tight · 8','紧凑 · 8 件'],
  dev:['Dev #42 · 5','开发 #42 · 5 件'],
  test:['Test #42 · 5','测试 #42 · 5 件']
};
const phases={settle:'等待静止',approach:'接近',align:'对齐',look:'环视',descend:'下探',
  close:'闭爪',extract:'提取',lift:'抬升',transfer:'搬运',release:'松手',home:'归位',
  clear:'抬高',slide:'推开',rescan:'重新扫描',settling:'等待落稳',done:'结束'};
const parts={Nut:'螺母',Key:'钥匙',Eraser:'橡皮',Cell:'电池',Tissue:'纸巾',Scrap:'纸片',Clip:'夹子',
  Cap:'瓶盖',Tile:'薄片',Spool:'线轴',Ring:'环',Badge:'徽章',Card:'卡片',Book:'书',Ball:'球',Bobbin:'绕线轴'};
export function settings(params){
  const id=params.get('task');
  return {task:Object.hasOwn(scenarios,id)?id:'impact'};
}
export function controls(ctx){
  const {panel,t,options,send,reload}=ctx,scene=options.task,impact=scene==='impact';
  const mark=sourceTrace(panel,t,'policy.py');
  const sensor=inset(panel,t,480,270);
  const pick=menus(ctx,(key,value)=>{
    const u=new URL(location.href);
    u.searchParams.set(key,value);u.searchParams.delete('line');
    history.replaceState(null,'',u);reload();
  });
  pick('task',t('NERO scenario and object count','NERO 场景与物件数'),
    Object.entries(scenarios).map(([id,a])=>[id,t(...a)]),scene);
  if(!document.getElementById('nero-style')){
    const link=document.createElement('link');
    link.id='nero-style';link.rel='stylesheet';link.href=new URL('./style.css',import.meta.url);
    document.head.append(link);
  }
  panel.querySelector('.bench').classList.add('nero');
  panel.querySelector('.blurb').textContent=impact?t(
    'A nut knocks the eraser aside. NERO checks the scene again before closing. The orange marks show the planned grip. A mismatch over 16 mm makes the arm retreat.',
    '螺母撞开橡皮。橙色标记是计划夹取点。NERO 在闭爪前再看一次，若点云偏差超过 16 毫米就撤回。点「定位重规划」查看触发这次判断的腕部深度图。'):
    scene==='stream'?t(
    'Ten objects arrive after the first two. The arm scans the desk between picks. Expand the inset to see the depth groups it found.',
    '开局只有两件物体，之后又落下十件。手臂每次抓取后重扫桌面。展开小图查看程序从深度图中分出的区域。'):
    t('The wrist measures depth. The program finds possible grips, checks the path, then reads the gap between the fingers. Expand the sensor view to see the groups it found.',
      '腕部测量深度。程序提出夹取位置，检查路径，闭爪后读取指间距离。展开相机小图查看从深度中分出的区域。');
  const badge=document.createElement('div'),jump=document.createElement('button');
  badge.className='nero-phase';
  jump.type='button';jump.className='nero-jump';
  jump.textContent=impact?t('Find replan','定位重规划'):t('Find grip','定位闭爪');
  jump.title=t('Run from reset and pause at the first matching command','重新运行并暂停在第一次触发这条指令时');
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
        sensor.paint(a.pixels,camera+' · '+a.photo.time.toFixed(2)+' s');
      }
      if(s.reset||s.checkpoint)jump.disabled=false;
      jump.hidden=a.found||!!a.score;
      const word=a.stage[0].toUpperCase()+a.stage.slice(1);
      const name=a.active?t(a.active,parts[a.active]||a.active):'';
      const label=a.note?.includes('>')?t('Replan','重规划'):t(word,phases[a.stage]||word);
      const force=a.pressure?.map(x=>x.toFixed(1)).join(' / ');
      const extra=a.note||(force?force+' N':'');
      badge.textContent=a.score?a.score.carried+' / '+a.score.total+t(' delivered',' 件已送达'):
        [name,label,extra].filter(Boolean).join(' · ');
      badge.classList.toggle('warning',!!a.note?.includes('>'));
      badge.title=force?t('Normal force on each pad','两侧指垫分别承受的法向力'):t('Object names come from the scorer','物体名称来自评测器');
    }
  };
}
