import {sourceTrace} from '../jepa2265/trace.js';
import {menus} from '../jepa2265/controls.js';
const tasks=['letters','push','cube','marker','bud'];
export function sensorOptions(params){
  const id=params.get('task'),i=Number(params.get('layout'))-1;
  return {fixture:'probe',task:tasks.includes(id)?id:'push',
    index:Number.isInteger(i)&&i>=0&&i<100?i:0};
}
export function sensorControls(ctx){
  const {t,panel,options,reload}=ctx;
  const {task,index}=options;
  const mark=sourceTrace(panel,t,'play.py');
  panel.querySelector('.bench').classList.add('cheng-sensor');
  const select=menus(ctx,(k,v)=>{
    const u=new URL(location.href);
    u.searchParams.set(k,v);u.searchParams.delete('line');
    history.replaceState(null,'',u);reload();
  });
  const labels=[t('Letters','字母'),t('Push','推移'),t('Cube','魔方'),t('Marker','插笔'),t('Earbuds','耳机')];
  select('task',t('Input','输入'),tasks.map((n,i)=>[n,labels[i]]),task);
  select('layout',t('Input pair','输入样本对'),Array.from({length:100},(_,i)=>[i+1,t('Pair ','样本对 ')+(i+1)]),index+1);
  const u=new URL(location.href);
  for(const k of ['fixture','layout','line','offset'])u.searchParams.delete(k);
  const back=document.createElement('a');back.href=u.href;back.className='contact-probe';
  back.textContent=t('Return to contact simulation ↗','返回接触仿真 ↗');
  panel.querySelector('.blurb').replaceChildren(t(
    'Each dot is one synthetic surface sample. B shifts the movable objects by 10 mm. The crosshair shows where the program asks the gripper to go. ',
    '每个点是一条合成的表面采样。B 组把活动物体平移 10 毫米，十字标示程序要求夹爪接近的位置。 '),back);
  const tag=document.createElement('div'),legend=document.createElement('div');
  tag.className='probe-status';
  legend.className='probe-deltas';
  const format=p=>p.map(x=>x.toFixed(2)).join(', ')+' mm';
  const arrow=(name,d,ink)=>{
    const row=document.createElement('div'),label=document.createElement('small'),num=document.createElement('b'),dir=document.createElement('span');
    label.textContent=name;num.textContent=d?format(d):'…';
    if(d){
      dir.textContent='➜';dir.style.color=ink;
      dir.style.transform='rotate('+(-Math.atan2(d[1],d[0]))+'rad)';
    }
    row.append(label,dir,num);return row;
  };
  return {
    liveSource:true,
    mount(){panel.querySelector('.viewport').append(tag,legend)},
    hide(){},
    paint({probe:v}){
      mark(v.visits,v.line);
      const wide=task==='push'&&!v.shifted;
      tag.textContent=v.pass<0?t('10 mm test','10 毫米测试'):
        v.pass?(wide?t('B · before rescan','B · 复查前'):t('B · shifted','B · 平移后')):t('A · reference','A · 原始');
      legend.replaceChildren(arrow(t('Input','输入'),v.delta,'#f5c270'),arrow(t('Approach','接近'),v.measured,'#8de5cd'));
    }
  };
}
