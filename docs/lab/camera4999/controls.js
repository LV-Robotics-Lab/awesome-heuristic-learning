import {menus,inset} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {tasks,resultLabel} from './notes.js';

export function settings(params){
  const task=Object.hasOwn(tasks,params.get('task'))?params.get('task'):'letters_push';
  const n=Number(params.get('layout'));
  return {task,layout:Number.isInteger(n)&&n>=500&&n<=999?n:500};
}

export function controls(ctx){
  const {panel,options,t,send,reload}=ctx,{task,layout}=options;
  const q=selector=>panel.querySelector(selector),push=task==='letters_push',letters=task==='letters';
  const pick=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.set('task',task);p.set('layout',layout);p.set(key,value);p.delete('line');
    history.replaceState(null,'',url);reload();
  });
  pick('task',t('Workcell','实验场景'),Object.entries(tasks).map(([k,v])=>[k,t(...v)]),task);
  const starts=Array.from({length:500},(_,i)=>500+i);
  const order=push?[...new Set([500,593,601,...starts])]:starts;
  pick('layout',t('Test seed','测试种子'),order.map(n=>[n,'#'+n]),layout);
  const view=q('.viewport');
  q('.bench').classList.add('camera4999');
  const note=push?t('A letter can slide after a flick. The program gets no warning. Watch when it next checks the camera or measures the finger gap.',
    '字母会被拨动，程序不会收到通知。观察它何时再次拍照或读取指间距。'):
    letters?t('The program measures the finger gap after each grasp. Below 40 mm it opens again and changes how it moves the letter.',
      '每次夹取后程序都会测量指间距。若小于 40 毫米，它就张开夹爪，换一种方法移动字母。'):
    task==='cube'?t('Two overhead frames guide the turn. The program measures the orientation from the colored pixels, then hands the cube to the other arm.',
      '程序从两帧俯视图中估计魔方朝向，然后让两臂交接并转动魔方。'):
    task==='markers'?t('The program looks again after placing each marker. It compares the two cap positions with the center of the green cup.',
      '每插入一支笔，程序都会再次拍摄，比较两只笔帽和绿色杯心的位置。'):
    t('One gripper picks up the earbud. The other takes it, inserts the stem and lets go. Only after both insertions does the program close the lid.',
      '一只夹爪拾起耳机，另一只接过、插入耳机柄并松开。两只放好后程序才会关盒。');
  q('.blurb').textContent=note+t(' Tap the inset to inspect the last RGB frame.',
    ' 点击小窗可放大最近一帧 RGB 图像。');

  const mark=sourceTrace(panel,t,'policy.py'),sensor=inset(panel,t,640,480);
  const actions=document.createElement('div'),badge=document.createElement('div');
  const jump=document.createElement('button');
  actions.className='table-actions';badge.className='table-status camera-status';
  jump.className='camera-jump';jump.type='button';
  jump.textContent=push?t('Find flick','定位拨动'):letters?t('Read gap','查看指距'):
    task==='earbuds'?t('Find handoff','查看交接'):t('Find grasp','查看夹取');
  jump.title=t('Run from the selected seed and pause at this event','从所选种子开始运行并暂停在此处');
  jump.onclick=()=>{
    if(q('.pool-finish').disabled)return;
    jump.disabled=true;sensor.hide();send('checkpoint');
  };
  function label(a){
    if(a.result)return resultLabel(a.result,t);
    if(a.push&&a.tick*.02-a.push.at<.5)
      return t('Flick','拨动')+' '+a.push.name+' · '+Math.hypot(a.push.x,a.push.y).toFixed(2)+' m/s';
    if(a.width&&a.tick-a.widthTick<20)return a.width[0]+t(' gap read',' 指距读数')+' · '+(a.width[1]*1000).toFixed(2)+' mm';
    if(!a.selected)return a.reads?t('Reading RGB','分析 RGB'):t('Awaiting RGB','等待取图');
    if(a.origin===75)return t('Settling','等待静置');
    if(a.selected==='letters'&&a.origin===51)return t('Awaiting recheck','等待复查');
    if(a.selected==='letters'&&a.origin===63&&a.width?.[1]<.04)return t('Retry','重新调整')+' · '+a.width[0];
    if(a.selected==='earbuds'&&a.origin===28)return t('Handoff','交接');
    if(a.selected==='earbuds'&&a.origin===29)return t('Insert','插入');
    if(a.selected==='earbuds'&&a.origin===32)return t('Close lid','关盒');
    return t(...tasks[a.selected])+(a.arm?' · '+a.arm:'');
  }
  return {
    liveSource:true,
    mount(){
      actions.append(q('.pool-finish'),jump);
      view.append(actions,badge);sensor.mount();
    },
    hide:sensor.hide,
    paint(state){
      const a=state.camera4999;
      mark(a.path,a.at);
      if(state.reset){sensor.clear();jump.disabled=false}
      if(a.shot)sensor.paint(a.shot.rgb,'#'+a.shot.serial+' · '+Math.max(0,a.shot.at).toFixed(2)+' s');
      jump.hidden=!!a.result||!!state.checkpoint;
      badge.textContent=label(a);
      badge.classList.toggle('warning',a.result?.success===false||!!(a.push&&a.tick*.02-a.push.at<.5));
      badge.dataset.step=a.tick;badge.dataset.source=a.at?.line??'';
    }
  };
}
