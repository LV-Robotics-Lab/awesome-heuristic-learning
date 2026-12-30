import {menus} from '../jepa2265/controls.js';
import {settings,suites} from './settings.js';
export {settings};

export function controls(ctx){
  const {panel,options:{task,revision,layout},reload,t,send}=ctx;
  const select=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.delete('line');
    p.set(key,value);
    if(key==='task'){
      p.delete('layout');
      if(value==='practice')p.set('revision','learn');
      else if(revision==='learn')p.set('revision','after');
    }
    history.replaceState(null,'',url);
    reload();
  });
  select('task',t('Throw setup','投掷场景'),[
    ['practice',t('Lesson','练习')],['single',t('One ball','单球')],['pair',t('Two balls','双球')]],task);
  select('revision',t('Release timing','出手策略'),[
    ...(task==='practice'?[['learn',t('Learn & retry','学习再投')]]:[]),
    ['before',t('Original','原版')],['wait','+140 ms'],['after',t('Fitted','拟合版')],['hand',t('Handwritten','手写版')]],revision);
  if(task!=='practice')select('layout',t('Trial','开局'),
    Array.from({length:suites[task]},(_,n)=>[n+1,'#'+String(n+1).padStart(3,'0')]),layout);
  const bench=panel.querySelector('.bench');
  bench.classList.add('throw-lab');
  const jump=document.createElement('button');
  jump.type='button';jump.className='grasp-jump';
  jump.textContent=t('At release','跳到松手');
  jump.title=t('Restart and stop as the fingers open for the red ball','从头运行，在红球松手瞬间暂停');
  jump.onclick=()=>send('checkpoint');
  bench.querySelector('.stage').append(jump);
  const note=panel.querySelector('.blurb');
  note.textContent=task==='practice'?t(
    'The first miss teaches the arm when to throw. Does waiting 140 ms work just as well? ',
    '机械臂用一次失投调整出手时机。固定多等 140 毫秒也能做到吗？'):
    task==='pair'?t('First drop orange in blue. Then throw red into white. The cups can change direction. ',
       '先把橙球放进蓝杯，再把红球投进白杯。杯子可能中途变向。'):
    t('These 96 starts change the speed and starting point of the cup. The fitted rule uses only the practice throw. ',
       '这 96 个开局改变了杯子的速度和起点。拟合只用到练习时的那次投掷。');
  const link=document.createElement('a'),url=new URL(location.href);
  url.searchParams.delete('line');url.searchParams.delete('view');
  const alt=task==='pair'&&layout===12&&revision==='wait'?'after':'wait';
  for(const [k,v] of Object.entries({task:'pair',revision:alt,layout:12}))url.searchParams.set(k,v);
  link.href=url.href;
  link.textContent=alt==='wait'?t('Try +140 ms on two balls, #012','试试双球第 012 局多等 140 毫秒'):t('Try the fitted rule on #012','换成拟合版再试第 012 局');
  // Keep this action inside the existing tabletop tab.
  link.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button)return;
    e.preventDefault();history.replaceState(null,'',url);reload();
  };
  note.append(link);

  const tag=document.createElement('div'),label=document.createElement('b'),value=document.createElement('span');
  tag.className='throw-tag';tag.append(label,value);
  const fit=document.createElement('div');fit.className='throw-fit';fit.hidden=true;
  const title=document.createElement('strong');
  const cells=Array.from({length:6},(_,i)=>{
    const row=document.createElement('div'),name=document.createElement('span'),n=document.createElement('b');
    name.textContent=i===0?t('Original','原版'):t('Order ','阶数 ')+(i+1);
    row.append(name,n);return {row,n};
  });
  fit.append(title,...cells.map(c=>c.row));
  const caption={
    miss:t('Missed · checking flight','未投中 · 分析飞行'),
    launch:t('Measured launch','反推离手状态'),
    amplitude:t('Travel amplitude','杯子振幅'),
    forecast:t('Testing forecasts','比较预测式'),
    fit:t('Chosen forecast','采用预测式'),
    pair:t('Paired checks','成对验证'),
    accept:t('Retrying','重新投掷')
  };
  function paint({shot:s}){
    const {learning:l,prior,frame,offset}=s;
    tag.dataset.result=frame.result?.success?'pass':frame.result?'miss':'';
    tag.hidden=false;
    if(l){
      label.textContent=caption[l.stage];value.textContent=l.value;
    }else if(frame.result){
      label.textContent=frame.result.success?t('Caught','接住'):t('Missed','未接住');
      value.textContent=(prior?(1000*prior.error).toFixed(1)+' → ':'')+
        (offset==null?t('No crossing','未过杯口'):(1000*offset).toFixed(1)+' mm');
    }else{
      label.textContent=prior?t('Retry','重试'):revision==='learn'?t('First throw','第一次投掷'):task==='pair'?(frame.step?'2 / 2':'1 / 2'):'';
      value.textContent=!frame.step&&task==='pair'?t('Orange → blue','橙球 → 蓝杯'):t('Red → white','红球 → 白杯');
    }
    fit.hidden=!l||!s.table.length;
    if(!fit.hidden){
      title.textContent=t('Cup error · mm','杯位预测误差 · 毫米');
      for(const [i,{row,n}] of cells.entries()){
        n.textContent=s.table[i]?.error.toFixed(3)??'—';
        row.classList.toggle('chosen',i===s.chosen);
      }
    }
  }
  return {mount(){panel.querySelector('.viewport').append(tag,fit)},paint};
}
