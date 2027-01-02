import {tracePanel} from '../trace-panel.js?v=survey4';
import {original,verified} from '../upstream.js';
import {tag} from '../program-view/view.js';

const upstream='requiemk0612/hlrobot';
const sha='e3145d9c40cba6f816ebc8ba5dbe560c63146397';
export const link='https://github.com/'+upstream+'/tree/'+sha+'/trail';
const branch='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/tools/g1trail/ride.c';
const title=(s,v)=>{if(s.textContent!==v)s.textContent=v};
const owner=['','project','xfrc_applied','mj_step1','look','act','act/transferState','act/getOnOff','act',
  'act/getOnOff','act/predictLine','act/predictLine','act/predictLine','act/predictLine','act/predictLine',
  'act/pedaling','act/pedaling','act/pedaling','act/pedaling','act/pedaling','act','act/motors/mj_kinematics',
  'act/motors/updateChain','act/motors/updateChain','act/motors/updateChain','act/motors/updateChain',
  'act/motors','act/motors','mj_step2','terminal','clearance'];
const units=['','m','N','','','','','m','rad','rad','m/s','m','m','m','rad','m/s','','rad','m','N','m','','mm','mm','mm','mm','N·m','N·m','ms','',''];
const format=(n,d=3)=>Number(n).toFixed(d);
export function legs(t){return t(['Mount','Ride','One foot','Rejoin','Brake','Dismount'],['上车','骑行','单脚','回踏','制动','下车'])}
export function readOps(f){
  const n=f[132],ops=[];
  let h=0;
  for(let i=0;i<n;i++){
    const id=f[133+2*i];
    ops.push({id,num:f[134+2*i],half:h});
    if(id===29)h++;
  }
  return ops;
}
function value(t,id,n,f){
  if(id===3)return n+t(' contacts',' 处接触');
  if(id===4)return n+t(' in sight',' 道门可见');
  if(id===5)return legs(t)[n];
  if(id===6)return '0b'+n.toString(2).padStart(5,'0');
  if(id===16)return format(100*n,1)+'%';
  if(id===21)return n+'/2';
  if(id===28)return n+' ms';
  if(id===29)return n===0?t('Continue','继续'):n===1?t('End','结束'):t('Stop ','停止 ')+n;
  if(id===30)return n===0?t('Clear','通过'):t('Contact ','接触 ')+n;
  const side=id>=22&&id<=25?t(['L foot','R foot','L hand','R hand'],['左脚','右脚','左手','右手'])[id-22]+' ':'';
  return side+format(n,id===27||id===26||id===19?2:3)+' '+units[id];
}
function names(t){return t(['','Road position','Side force','Contacts','Gates in view','On entry','Contact bits','Hip height','Launch','Balance','Filtered speed','Signal target','Meeting point','Path offset','Steering','Speed target','Right foot','Stop angle','Remaining','Pedal force','Foot height','IK pass','Left leg','Right leg','Left arm','Right arm','Extra torque','Peak torque','After step','Stop check','Clearance'],
 ['','路线里程','侧推','接触','可见门数','进入阶段','接触位','髋高','起步','平衡','滤波速度','信号目标','预测位置','路径偏移','转向','目标速度','右脚抬升','停止角度','剩余距离','踏板力','脚部高度','逆解迭代','左腿','右腿','左臂','右臂','附加力矩','峰值力矩','步进后','停止检查','通行检查'])}
export function program(context,code,select){
  const {panel,pretty,tr:t,signal}=context;
  const $=key=>panel.querySelector(key);
  const scroll=$('.scrollcode'),area=$('.listing'),guide=$('.rv-guide'),raw=$('.rv-raw');
  const caption=$('.watch span'),live=$('.watch output'),locationButton=$('.rv-location');
  const choice=raw.querySelector('select'),content=raw.querySelector('pre'),source=raw.querySelector('a');
  const trace=tracePanel(scroll,t,(line,i)=>select(i),{signal,activeCall:true});
  const labels=names(t),buttons=[...panel.querySelectorAll('[data-version]')],rows=[],readouts=[];
  const orig=new Map();let mode='trace',sequence='',focus=-1,state=null,ticket=0,sourceLine;
  const files=Object.keys(code.files);
  for(const name of files)choice.add(new Option(name,name));
  choice.add(new Option(t('Browser port · ride.c','浏览器移植 · ride.c'),'ride.c'));
  async function loadSource(scrollTo=0){
    const path=choice.value,no=++ticket,isPort=path==='ride.c';
    source.href=isPort?branch+(scrollTo?'#L'+scrollTo:''):'https://github.com/'+upstream+'/blob/'+sha+'/'+path;
    content.textContent=t('Loading source…','正在读取源码…');
    try{
      if(!orig.has(path)){
        const data=isPort?
          await verified(await (await fetch(new URL('ride.c.txt',import.meta.url),{signal})).arrayBuffer(),code.port):
          await original({repo:upstream,sha,path,file:'g1trail/'+path,digest:code.files[path],signal});
        orig.set(path,new TextDecoder().decode(data));
      }
      if(signal.aborted||ticket!==no)return;
      const src=orig.get(path);
      if(!scrollTo)content.textContent=src;
      else{
        const lines=src.split('\n');
        content.textContent=lines.slice(0,scrollTo-1).join('\n')+'\n';
        const mark=tag(content,'mark','gt-source',lines[scrollTo-1]);
        content.append('\n'+lines.slice(scrollTo).join('\n'));
        scroll.scrollTop=scroll.scrollTop+mark.getBoundingClientRect().top-scroll.getBoundingClientRect().top-scroll.clientHeight*.38;
      }
    }catch(err){
      if(!signal.aborted&&no===ticket)content.textContent=t('The pinned file could not be read. Follow Open source to view it on GitHub.','未能加载固定版本文件。点「打开源码」可前往 GitHub 阅读。');
    }
  }
  const help=[
    [t('What steers the bicycle?','自行车如何转向？'),t('Every 2 ms the rider reads joint and bicycle state, contacts and local course geometry. It aims the hands at the grips. The steering bars and pedals move through contact with the robot. The road model supplies exact distances and speeds. There is no camera input.',
      '骑手每 2 毫秒读取一次关节与车辆状态、接触和局部道路几何。双手瞄准车把握点，身体通过接触带动车把与踏板。赛道提供精确的距离和速度，控制器没有相机输入。')],
    [t('Why does the light matter?','灯为什么会改变路线？'),t('Choose Light A and Light B to run the same 60 seconds with one changed signal. Only inside 21 m does door[4] tell the rider which pad to cross. In the moving gates the rider projects the opening forward using its velocity and the time to arrival.',
      '选择信号 A 和 B，在相同的 60 秒路段只反转第一盏灯。进入门前 21 米，door[4] 才告诉骑手要压哪块标记。遇到横移门，骑手用缺口速度和预计到达用时预测通过点。')],
    [t('How do the legs push?','腿怎么蹬踏？'),t('A speed error changes how hard to push. Crank angle sets the next foot targets. Each of two inverse kinematics passes solves for both feet and both hands. The four errors are in millimetres. Joint feedback, gravity and contact compensation give 29 limited motor torques.',
      '速度误差改变蹬踏力度，曲柄转角决定下一次脚部目标。逆运动学迭代两次，每次解算双脚与双手，四个误差以毫米表示。关节反馈、重力和接触补偿形成 29 路限幅后的电机力矩。')],
    [t('Following the trace','怎样读执行记录'),t('A cycle contains two 1 ms physics steps. Only the first calls the rider. Each row comes from an executed site in the C port. Calls preserves repeated visits. While playing, the highlight follows the maneuver. Select a visit to inspect that instant, then step forward. Tap a line number below to read it in context.',
      '一轮有两个 1 毫秒物理步，仅第一步调用骑手策略。每行来自 C 移植程序中实际执行的位置。「调用」保留重复访问。播放时高亮当前动作，选中一步可暂停并继续单步。点击下方行号查看上下文。')],
    [t('What counts as a finish?','怎样算完赛？'),t('The author checks the start, ride, gates, one-foot section, both feet returning to the pedals, braking and dismount. Even a rider that stands up can fail. A verdict appears only if all 50 pose coordinates at every millisecond match the separately judged run.',
      '作者评测起步、骑行、过门、单脚、双脚回踏、刹车和下车。即使最后站稳也可能失败。只有每毫秒的 50 个位姿分量均与单独评分的运行一致时，才显示判定。')]
  ];
  for(const [h,body] of help){
    const section=tag(guide,'section');tag(section,'h4','',h);tag(section,'p','',body);
  }
  function switchMode(key,at=0){
    mode=key;
    for(const b of buttons){
      const on=b.dataset.version===key;
      b.setAttribute('aria-pressed',String(on));b.classList.toggle('on',on);
    }
    area.hidden=key!=='trace';guide.hidden=key!=='guide';raw.hidden=key!=='raw';
    scroll.scrollTop=0;focus=-1;
    if(key==='raw')loadSource(at);
    if(state)show(...state);
  }
  buttons.forEach(b=>b.onclick=()=>switchMode(b.dataset.version));
  choice.onchange=()=>{scroll.scrollTop=0;loadSource()};
  locationButton.title=t('Open the executed statement in ride.c','查看 ride.c 对应语句');
  locationButton.onclick=()=>{if(mode==='raw'){switchMode('trace');return}if(state)select(state[3]);choice.value='ride.c';switchMode('raw',sourceLine)};
  function show(frame,seq,ops,pos,manual){
    state=[frame,seq,ops,pos,manual];
    const end=manual?pos+1:ops.length;
    const list=ops.slice(0,end).map(({id,num,half},line)=>{
      const [sourceLine,fragment]=id===19?code.force[frame[79]]:code.ops[id-1];
      let path='step › '+owner[id].replaceAll('/',' › ');
      if(id>=22&&id<=25)path+='['+(id-22)+']';
      if(id===2)path='step';
      return {line,owner:path,sourceLine,fragment,value:value(t,id,num,frame),id,half};
    });
    const which=list[pos],hot=mode==='trace';
    sourceLine=which.sourceLine;
    const view={seq,ops:list,visited:list.map(()=>seq),label:'#'+seq+' · '+((seq-1)*2+which.half)+' ms',complete:end===ops.length};
    const key=list.map(i=>i.sourceLine).join('.');
    if(hot&&key!==sequence){
      area.replaceChildren();rows.length=0;readouts.length=0;
      list.forEach(({fragment,sourceLine:n},i)=>{
        const row=tag(area,'div','rv-row'),b=tag(row,'button','statement');
        tag(b,'b','',String(n));
        const line=tag(b,'code');line.append(pretty(fragment));line.title=fragment;
        readouts.push(tag(b,'output'));rows.push(row);
        b.onclick=()=>select(i);
      });
      sequence=key;focus=-1;
    }
    if(hot){
      list.forEach((e,i)=>{
        title(readouts[i],e.value);
        if((i===pos)!==rows[i].classList.contains('on'))rows[i].classList.toggle('on',i===pos);
      });
    }
    trace.paint({trace:view,values:list.map(e=>e.value),line:pos},hot,rows,pos);
    if(hot&&focus!==pos&&!trace.expanded){
      const row=rows[pos],d=row.getBoundingClientRect().top-scroll.getBoundingClientRect().top;
      if(d<2||d+row.offsetHeight>scroll.clientHeight-2)
        scroll.scrollTop=Math.max(0,scroll.scrollTop+d-scroll.clientHeight*.4);
      focus=pos;
    }
    title(caption,labels[which.id]);title(live,which.value);
    title(locationButton,mode==='raw'?t('Trace','跟踪'):'L'+sourceLine);
  }
  switchMode('trace');
  return {show};
}
