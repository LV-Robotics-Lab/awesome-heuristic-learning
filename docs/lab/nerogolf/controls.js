import {menus,inset} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {inspection} from './inspection.js';

const starts={
  'reserve-47':['Impeller','叶轮'],'held-92':['Padlock','挂锁'],'held-142':['Ribbon','带子'],
  'held-115':['Crystal','晶体'],'held-0':['Anchor','锚'],'held-1':['Harp','竖琴'],
  'held-2':['Bobbin','线轴'],'held-3':['Crystal','晶体'],'held-4':['Padlock','挂锁'],
  'held-5':['Goblet','高脚杯'],'held-6':['Trident','三叉戟'],'held-7':['Cleat','系缆桩']
};
const phases={settle:'等待静止',approach:'接近',align:'对齐',look:'环视',descend:'下探',
  close:'闭爪',extract:'提取',lift:'抬升',transfer:'搬运',release:'松手',home:'归位',
  clear:'抬高',slide:'推开',rescan:'重新扫描',settling:'等待落稳',done:'结束'};
export function settings(params){
  const id=params.get('task'),n=Number(params.get('cue'));
  return {task:Object.hasOwn(starts,id)?id:'reserve-47',rule:params.get('rule')==='13'?13:20,
          cue:Number.isInteger(n)&&n>0&&n<=4?n:0};
}
export function controls(ctx){
  const {panel,t,options,send,reload}=ctx,{task,rule}=options;
  const mark=sourceTrace(panel,t,rule===20?'golf.py':'one.py');
  const sensor=inset(panel,t,480,270);
  const name=k=>t(k,starts[task][1]);
  const start=(key,n=20,chosen=0)=>{
    const u=new URL(location.href);
    u.searchParams.set('task',key);
    if(n===13)u.searchParams.set('rule','13');else u.searchParams.delete('rule');
    if(chosen){u.searchParams.set('cue',chosen);panel.scrollIntoView({block:'start'})}
    else u.searchParams.delete('cue');
    u.searchParams.delete('line');u.searchParams.delete('layout');
    history.replaceState(null,'',u);reload();
  };
  const pick=menus(ctx,(key,value)=>key==='rule'?start(task,+value):start(value,rule));
  pick('task',t('Original scenes','原始场景'),Object.entries(starts).map(([id,part])=>
    [id,t(...part)+' · '+id.split('-')[1]]),task);
  pick('rule',t('Ranking expression','排序表达式'),[
    [20,t('20 B · Depth','20 B · 计深度')],[13,t('24 B · Earlier','24 B · 旧版')]],rule);
  for(const [id,url] of [['nero-style','../nero/style.css'],['one-style','../nerone/style.css']]){
    if(document.getElementById(id))continue;
    const link=document.createElement('link');
    link.id=id;link.rel='stylesheet';link.href=new URL(url,import.meta.url);document.head.append(link);
  }
  const bench=panel.querySelector('.bench');
  bench.classList.add('nero','nerone');
  panel.querySelector('.program-size').textContent=rule===20?'7,940 B':'8,717 B';
  panel.querySelector('.blurb').textContent=(rule===20?
    t('The 20 B score rewards a deeper grip, up to half the part’s height. ',
      '20 B 评分偏好下探更深的夹取，最多计入物体高度的一半。'):
    t('The earlier 24 B score uses distance and support alone. ',
      '旧版 24 B 评分仅考虑距离与支撑点数。'))+
    t('Switch programs to rerun this start. Inspect both contacts below.',
      '切换程序可从同一开局重算。下方可查看两个接触点。');
  const inspector=inspection(bench,t,options,start,name);
  const badge=document.createElement('div'),jump=document.createElement('button');
  badge.className='nero-phase';jump.type='button';jump.className='nero-jump';
  let seek=options.cue>0;
  jump.textContent=seek?t('Attempt #','第 ')+options.cue+t('',' 次尝试'):t('See score','查看评分');
  jump.title=seek?t('Run from reset to that proposal','从头计算到这次尝试'):t('Run to the first score','从当前开局重新计算到第一次评分');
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
