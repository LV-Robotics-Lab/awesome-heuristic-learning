import {menus} from '../../jepa2265/controls.js';
import {sourceTrace} from '../../jepa2265/trace.js';
import {settings,tasks} from './settings.js?v=panda1';
import {groupTasks,variants} from '../../mw-golf/settings.js';
import {mwControls} from '../../mw-golf/controls.js';
import {pandaTasks} from '../../rs-golf/settings.js';
import {pandaControls} from '../../rs-golf/controls.js';
export {settings};

function coefficients(view,t){
  const button=document.createElement('button'),sheet=document.createElement('section');
  button.type='button';button.className='golf-coefficients';
  button.textContent=t('Gait bytes','动作字节');
  sheet.className='golf-gait';sheet.hidden=true;
  const head=document.createElement('strong'),close=document.createElement('button'),table=document.createElement('div');
  close.type='button';close.textContent='×';close.setAttribute('aria-label',t('Close','关闭'));
  const values=document.createElement('output'),intro=document.createElement('p'),notes=document.createElement('p');
  intro.textContent=t('Each column drives one actuator. Pick a column to decode its three bytes.',
    '每列驱动一个执行器。点击任意列，查看三个字节如何解码。');
  table.className='golf-matrix';
  const labels=['bias','cos','sin'],buttons=[];
  for(const [row,label] of labels.entries()){
    const name=document.createElement('span');name.textContent=label;table.append(name);
    for(let i=0;i<20;i++){
      const b=document.createElement('button');b.type='button';b.dataset.col=i;
      b.onclick=()=>{pinned=i;draw()};
      b.setAttribute('aria-label',label+' · '+i);buttons.push(b);table.append(b);
    }
  }
  const follow=document.createElement('button');follow.type='button';follow.className='golf-follow';
  follow.textContent=t('Follow loop','跟随循环');follow.onclick=()=>{pinned=null;draw()};
  sheet.append(close,head,intro,table,values,notes,follow);
  let state,pinned=null,last;
  function draw(){
    if(sheet.hidden||!state)return;
    const {selected:S,joint,phase}=state;
    const index=pinned??joint??0;
    head.textContent=phase==='hold'?t('Wrist correction · gait unused','腕部细调 · 未使用动作表'):
      t('60 bytes · 20 actuators','60 字节 · 20 个执行器');
    if(!S){values.textContent=t('Waiting for S','等待选择动作表');return}
    for(const [j,b] of buttons.entries()){
      if(last!==S){b.textContent=S[j];b.title='S['+j+'] = '+S.charCodeAt(j)}
      b.classList.toggle('on',j%20===index);
    }
    last=S;
    values.textContent='i = '+index+'    ['+[index,index+20,index+40].map(j=>S.charCodeAt(j)+' − 79').join(', ')+'] / 25';
    notes.textContent='[bias, cos, sin] = ['+[index,index+20,index+40].map(j=>((S.charCodeAt(j)-79)/25).toFixed(2)).join(', ')+']';
    follow.disabled=pinned==null;
  }
  button.onclick=()=>{sheet.hidden=false;draw();close.focus({preventScroll:true})};
  close.onclick=()=>{sheet.hidden=true;button.focus({preventScroll:true})};
  sheet.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close.click()}};
  view.append(button,sheet);
  return s=>{state=s;draw()};
}
function addStyle(id,path){
  if(document.getElementById(id))return;
  const tag=document.createElement('link');
  tag.rel='stylesheet';tag.href=new URL(path,import.meta.url);tag.id=id;document.head.append(tag);
}
export function controls(ctx){
  const {panel,t,options,reload,send}=ctx;
  const {task,seed,tag,revision}=options,hand=task==='hand';
  addStyle('fetch-style','../style.css');addStyle('golf-arm-style','./style.css');
  panel.querySelector('.bench').classList.add('fetch-arm','golf-arm');
  panel.querySelector('.program-size').textContent=revision+' B';
  const mark=sourceTrace(panel,t,tag+'.py');
  const pick=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.set('seed',String(seed));p.set('task',task);p.set('revision',revision);p.delete('line');
    if(Object.hasOwn(pandaTasks,task))p.delete('revision');
    if(key==='task'){
      if(![variants,pandaTasks].some(f=>Object.hasOwn(f,task)&&Object.hasOwn(f,value)))p.delete('seed');
      if(!Object.hasOwn(pandaTasks,value))p.delete('servo');
      p.delete('revision');
    }
    p.set(key==='layout'?'seed':key,value);history.replaceState(null,'',url);reload();
  });
  const select=pick('task',t('Robot task','机器人任务'),Object.entries(tasks).map(([k,c])=>[k,t(...c.label)]),task);
  groupTasks(select,tasks);
  if(Object.hasOwn(pandaTasks,task))return pandaControls(ctx,pick,mark);
  if(Object.hasOwn(variants,task))return mwControls(ctx,pick,mark);
  if(task==='reach')pick('revision',t('Position gain','位置增益'),[['26','26 B · 1×'],['30','30 B · 9×']],revision);
  pick('layout',t('Held-out seed','测试种子'),Array.from({length:500},(_,i)=>[300000+i,'#'+(300000+i)]),seed);
  const info={
    hand:['Match the white arrow on the block to the mint arrow. Two 60-byte gaits turn the block. The wrist corrects the last few degrees. Step 100 must end within 0.1 rad.',
      '把方块的白色箭头转向薄荷绿箭头。两张 60 字节的动作表负责旋转，腕部细调最后几度。第 100 步姿态误差须小于 0.1 弧度。'],
    pick:['Watch the fingers. Below a 30 mm opening on one side, the arm switches its aim from the block to the green goal. The block must finish within 50 mm.',
      '观察手指。单侧开度小于 30 毫米，瞄准点就从方块切换到绿色目标。第 50 步方块中心须距目标小于 50 毫米。'],
    reach:['Compare 26 B and 30 B on the same start. Both steer by position error. Multiplying it by nine changes how soon the gripper enters the 50 mm goal.',
      '同一开局对比 26 与 30 字节版。两者都按位置误差控制，放大九倍会改变夹爪首次进入 50 毫米目标区的时间。'],
    push:['The gripper circles behind the block before pushing. When the two directions line up within about 18°, the aim switches to the goal.',
      '夹爪先绕到方块后方。夹爪指向方块、方块指向目标的两条方向夹角小于约 18° 时，才开始推。'],
    slide:['The arm aims behind the puck and strikes when it is low enough and aligned. A hit counts only if the puck ends within 50 mm at step 50.',
      '机械臂先绕到滑盘后方，降低夹爪、对齐后击打。第 50 步结束时，滑盘中心须距目标小于 50 毫米。']
  };
  panel.querySelector('.blurb').textContent=t(...info[task]);
  const status=document.createElement('span'),jump=document.createElement('button');
  status.className='fetch-state';jump.className='fetch-jump';jump.type='button';
  const labels={ready:['Ready','就绪'],turn:['Rotate','旋转'],hold:['Adjust','细调'],align:['Align','对准'],
    push:['Push','推动'],strike:['Strike','击打'],carry:['Aim at goal','瞄准目标'],approach:['Aim at block','瞄准方块'],reach:['Reach','伸手']};
  jump.textContent=t(...({pick:['Find lift','定位提起'],reach:['First hit','首次达标'],push:['Find push','定位推块'],
    slide:['Find strike','定位击打'],hand:['Fine turn','定位细调']})[task]);
  jump.onclick=()=>{jump.disabled=true;send('checkpoint')};
  let show;
  return {liveSource:true,
    mount(){const view=panel.querySelector('.viewport');view.append(status,jump);if(hand)show=coefficients(view,t)},
    hide(){},
    paint(s){
      const v=s.fetch;
      mark(v.path,v.at);show?.(v);
      if(s.reset||s.checkpoint)jump.disabled=false;
      const end=v.clock===(hand?100:50);
      jump.hidden=end||v.found;
      status.classList.toggle('reached',v.ok);
      const label=end?(v.ok?t('Pass','成功'):t('Miss','未达标')):t(...labels[v.phase]);
      status.textContent=label+' · '+v.hits+t(' hits',' 步达标');
    }
  };
}
