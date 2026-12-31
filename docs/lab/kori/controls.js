import {sourceTrace} from '../jepa2265/trace.js';
import {menus} from '../jepa2265/controls.js';
const tasks=['jepa','cube','pen','airpods'];
const external=['clean','mild','strong'];
const protocols=task=>[...(task==='jepa'?['push','replay']:[]),'control',...external,...external.map(c=>'gerald-'+c)];
export function settings(params){
  const task=tasks.includes(params.get('task'))?params.get('task'):'jepa';
  const options=protocols(task),revision=options.includes(params.get('revision'))?params.get('revision'):options[0];
  const policy=revision.startsWith('gerald-')?'gerald':'shuai';
  const condition=policy==='gerald'?revision.slice(7):revision;
  const n=Number(params.get('layout')),max=external.includes(condition)?80:300;
  return {task,condition,policy,revision,max,layout:Number.isInteger(n)&&n>0&&n<=max?n:1};
}
export function controls(ctx){
  const {options,panel,t,reload,send}=ctx;
  const {task,condition,revision,policy,layout,max}=options;
  if(policy==='gerald'){
    const size=panel.querySelector('.program-size');
    size.textContent='2,545 B';
    size.title=t('Published file. The expanded Python source is 6,160 B.','原始压缩文件。展开后的 Python 源码为 6,160 字节。');
  }
  const mark=sourceTrace(panel,t,policy==='gerald'?'pose_src.py':'controller.py');
  const labels={jepa:t('Letters','字母'),cube:t('Cube','魔方'),pen:t('Markers','插笔'),airpods:t('Earbud','耳机'),
    push:t('Push ×2 · feedback','双推 · 反馈'),replay:t('Push ×2 · replay','双推 · 重放'),
    control:t('No push','无推力'),clean:t('clean','无扰动'),
    mild:t('mild','轻扰动'),strong:t('strong','强扰动')};
  const select=menus(ctx,(key,value)=>{
    const u=new URL(location.href);
    u.searchParams.set('task',task);u.searchParams.set('revision',revision);
    u.searchParams.set(key,value);u.searchParams.delete('line');
    const next=settings(u.searchParams);
    u.searchParams.set('revision',next.revision);
    if(key!=='layout')u.searchParams.set('layout',String(max===next.max?layout:1));
    history.replaceState(null,'',u);reload();
  });
  select('task',t('Task','任务'),tasks.map(k=>[k,labels[k]]),task);
  const picker=select('revision',t('Test and controller','测试和策略'),[],revision);
  const group=(name,choices)=>{
    const box=document.createElement('optgroup');
    box.label=name;
    for(const [id,title] of choices)box.append(new Option(title,id));
    picker.append(box);
  };
  group('Shuai · 5,035 B',protocols(task).filter(k=>!k.startsWith('gerald-')&&!external.includes(k))
    .map(k=>[k,labels[k]]));
  for(const [name,bytes,prefix] of [['Shuai','5,035',''],['Gerald','2,545','gerald-']]){
    group('11M-ACT · '+name+' · '+bytes+' B',external.map(k=>[prefix+k,name+' · '+labels[k]]));
  }
  picker.value=revision;
  select('layout',t('Start','开局'),Array.from({length:max},(_,i)=>[i+1,'#'+(i+1)]),layout);
  panel.querySelector('.bench').classList.add('kori');
  const isPair=['push','replay'].includes(condition);
  panel.querySelector('.blurb').textContent=isPair?t(
    'Switch feedback and replay on the same start. The letters belong in the dashed boxes. Feedback reads the new letter poses. Replay takes its commands from a second simulation with no pushes.',
    '目标是把四个字母放入虚线框。选同一开局切换反馈与重放。反馈模式读取推移后的字母位姿，重放模式只执行另一个无扰动仿真产生的指令。'):max===80?t(
    'Both policies read simulator poses. Keep the same start and push strength when switching between Shuai and Gerald to compare their responses on an identical 11M-ACT test.',
    '两套策略都直接读取仿真位姿。保持开局和推力等级不变，切换 Shuai 与 Gerald，可在同一项 11M-ACT 测试下比较反应。'):t(
    'Two PiPER arms read simulator poses and update their 16 joint targets every 50 ms. The final ten decisions must all meet the goal.',
    '两台 PiPER 直接读取仿真位姿，每 50 毫秒更新 16 个关节目标。最后十次决策均须达标。');
  const jump=document.createElement('button'),indicator=document.createElement('span');
  jump.className='kori-jump';jump.type='button';
  jump.textContent=t('Jump to push','跳到扰动前');
  jump.onclick=()=>{jump.disabled=true;send('checkpoint')};
  indicator.className='kori-indicator';
  return {
    liveSource:true,
    originals(raw){
      if(policy!=='gerald')return;
      const file=document.createElement('a');
      file.href=new URL('./pose.bin',import.meta.url);
      file.download='pose.py';
      file.textContent=t('Download packed Python','下载压缩的 Python 原件')+' · 2,545 B';
      raw.append(document.createElement('br'),file);
    },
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
