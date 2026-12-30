import {sourceTrace} from '../jepa2265/trace.js';
import {menus} from '../jepa2265/controls.js';
const tasks=['jepa','cube','pen','airpods'];
const external=['clean','mild','strong'];
const protocols=task=>[...(task==='jepa'?['push','replay']:[]),'control',...external];
export function settings(params){
  const task=tasks.includes(params.get('task'))?params.get('task'):'jepa';
  const options=protocols(task),condition=options.includes(params.get('revision'))?params.get('revision'):options[0];
  const n=Number(params.get('layout')),max=external.includes(condition)?80:300;
  return {task,condition,max,layout:Number.isInteger(n)&&n>0&&n<=max?n:1};
}
export function controls(ctx){
  const {options,panel,t,reload,send}=ctx;
  const {task,condition,layout,max}=options;
  const mark=sourceTrace(panel,t,'controller.py');
  const labels={jepa:t('Letters','字母'),cube:t('Cube','魔方'),pen:t('Markers','插笔'),airpods:t('Earbud','耳机'),
    push:t('Push ×2 · feedback','双推 · 反馈'),replay:t('Push ×2 · replay','双推 · 重放'),
    control:t('No push','无推力'),clean:t('ACT · clean','ACT · 无扰动'),
    mild:t('ACT · mild','ACT · 轻扰动'),strong:t('ACT · strong','ACT · 强扰动')};
  const select=menus(ctx,(key,value)=>{
    const u=new URL(location.href);
    u.searchParams.set('task',task);u.searchParams.set('revision',condition);
    u.searchParams.set(key,value);u.searchParams.delete('line');
    const next=settings(u.searchParams);
    u.searchParams.set('revision',next.condition);
    if(key!=='layout')u.searchParams.set('layout',String(max===next.max?layout:1));
    history.replaceState(null,'',u);reload();
  });
  select('task',t('Task','任务'),tasks.map(k=>[k,labels[k]]),task);
  select('revision',t('Test and controller','测试和策略'),protocols(task).map(k=>[k,labels[k]]),condition);
  select('layout',t('Start','开局'),Array.from({length:max},(_,i)=>[i+1,'#'+(i+1)]),layout);
  panel.querySelector('.bench').classList.add('kori');
  const isPair=['push','replay'].includes(condition);
  panel.querySelector('.blurb').textContent=isPair?t(
    'Switch feedback and replay on the same start. The letters belong in the dashed boxes. Feedback reads the new letter poses. Replay takes its commands from a second simulation with no pushes.',
    '目标是把四个字母放入虚线框。选同一开局切换反馈与重放。反馈模式读取推移后的字母位姿，重放模式只执行另一个无扰动仿真产生的指令。'):max===80?t(
    'The original stress test changes force schedules and sometimes which object is pushed. Keep the same start number across the three ACT conditions.',
    '原压力测试会改变受力时刻，有时还会更换受力物体。切换三种 ACT 测试时可保持相同开局。'):t(
    'Two PiPER arms read simulator poses and update their 16 joint targets every 50 ms. The final ten decisions must all meet the goal.',
    '两台 PiPER 直接读取仿真位姿，每 50 毫秒更新 16 个关节目标。最后十次决策均须达标。');
  const jump=document.createElement('button'),indicator=document.createElement('span');
  jump.className='kori-jump';jump.type='button';
  jump.textContent=t('Jump to push','跳到扰动前');
  jump.onclick=()=>{jump.disabled=true;send('checkpoint')};
  indicator.className='kori-indicator';
  return {
    liveSource:true,
    mount(){
      const box=panel.querySelector('.viewport');
      box.append(indicator);
      if(isPair||['mild','strong'].includes(condition))box.append(jump);
    },
    hide(){},
    paint(s){
      const a=s.act;
      mark(a.lines,a.line);
      jump.hidden=!a.kick||a.at>=a.kick-8;
      if(s.reset||s.checkpoint)jump.disabled=false;
      if(!a.kick)indicator.hidden=true;
      else{
        const distance=a.mm===undefined?'':a.mm.toFixed(1)+' mm';
        indicator.hidden=false;
        indicator.classList.toggle('hit',a.active);
        indicator.textContent=a.active?t('Push ','推移 ')+a.focus+' ×'+a.count:
          a.count?a.focus+' · '+(isPair?(a.mm===undefined?'':t('shift ','推移 '))+distance||t('moving','移动中'):t('release','撤力')):
          t('Push in ','距扰动 ')+((a.kick-a.at)/20).toFixed(1)+' s';
      }
    }
  };
}
