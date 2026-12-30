import {menus,inset} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {historyFor,layouts,filename} from './settings.js';
import {first,miss} from './seeds.js';
import {files} from './sources.js';
export {settings} from './settings.js';

// Retain only completed summary numbers during a visit. This goes to the
// inspection dialog, never to the worker, policy, camera or judge.
const comparisons=new Map();
function compareCompleted({task,shift,layout,revision},result){
  if(!historyFor(task))return [];
  const key=[task,shift,layout,result.camera_backend].join('/');
  let group=comparisons.get(key);
  if(!group){
    if(comparisons.size>=12)comparisons.delete(comparisons.keys().next().value);
    group=new Map();
    comparisons.set(key,group);
  }
  const {ok,views,moves,seconds}=result;
  group.set(revision,{ok,views,moves,seconds});
  return ['once','rescan','release'].filter(name=>group.has(name)).map(name=>[name,group.get(name)]);
}

function inspect({panel,t,options},change){
  const {task,layout,fixture,revision,shift}=options;
  function add(parent,tag,text){
    const n=document.createElement(tag);
    if(text!=null)n.textContent=text;
    parent.append(n);return n;
  }
  const pop=add(panel,'dialog');
  pop.className='missfive-inspector';
  const header=add(pop,'header');
  const title=add(header,'h3',t('Trial measurements','本次测量'));
  title.id='five-title';pop.setAttribute('aria-labelledby',title.id);
  add(header,'button',t('Close','关闭')).onclick=()=>pop.close();
  const section=add(pop,'section'),form=add(section,'form');
  const seed=add(form,'label',t('Seed','种子'));
  const input=add(seed,'input');input.value=layout;input.required=true;
  input.inputMode='numeric';input.maxLength=16;input.pattern='[0-9]{1,16}';
  input.oninput=()=>input.setCustomValidity('');
  const lens=add(form,'label',t('RGB renderer','成像方式'));
  const select=add(lens,'select');
  select.add(new Option(t('Automatic','自动'),'auto'));
  select.add(new Option(t('Software','软件'),'software'));
  select.value=fixture;
  add(form,'button',t('Run seed','运行种子')).type='submit';
  form.onsubmit=e=>{
    e.preventDefault();
    if(!Number.isSafeInteger(Number(input.value))){
      input.setCustomValidity(t('Use 0 to 9007199254740991.','范围为 0 到 9007199254740991。'));
      input.reportValidity();return;
    }
    pop.close();change({layout:String(Number(input.value)),fixture:select.value});
  };
  const info=add(section,'div');
  const d=(x,n=2)=>Number(x).toFixed(n),yes=x=>x?t('Yes','是'):t('No','否');
  function table(labels,rows){
    const tab=add(info,'table'),head=add(add(tab,'thead'),'tr');
    for(const label of labels)add(head,'th',label);
    const body=add(tab,'tbody');
    for(const data of rows){
      const tr=add(body,'tr');
      for(const text of data)add(tr,'td',text);
    }
  }
  function outcome(s){
    const {score:r}=s;
    add(info,'h4',t('Task checks','任务判据'));
    if(r.error_mm){
      table(['',t('Offset','偏差')+' mm',t('Yaw','偏航')+' °',t('Lift','有效抬起')],
        [...'JEPA'].map((name,i)=>[name,r.error_mm[i],r.yaw_deg[i],yes(r.lifted.includes(name))]));
      add(info,'p',t('Maximum tilt ','最大倾角 ')+r.tilt_deg+'° · '+t('quiet ','静止 ')+r.quiet_s+' s');
      if(r.pushes.length)table([t('Push','推移'),'s','mm','°','ms'],
        r.pushes.map(([name,time,x,a,duration])=>[name,time,x,a,duration*1000]));
      add(info,'p',t('Both pads must grip each letter with its center above 31 mm for at least 50 ms. Finish within 5 mm and 5° of the target, with at most 3° tilt and a 0.20 s quiet window. Each planned shove must displace a letter by at least 20 mm and clears its lift credit.',
        '两个指垫要同时夹住字母，中心高度超过 31 毫米并保持至少 50 毫秒。最终平面误差不超过 5 毫米、偏航不超过 5°、倾斜不超过 3°，并静止 0.20 秒。每次指定推移至少要达到 20 毫米，推移后原先的抬起记录失效。'));
    }else if(task==='cube'){
      table([t('Cap','顶层'),t('Held','夹持中'),t('Base drift','底座位移'),t('Stable','稳定')],
        [[r.face_deg+'°',r.gripped_deg+'°',r.peak_move_mm+' mm',r.settled_s+' s']]);
      add(info,'p',t('Turn +90° within 3°. All four pads must hold for at least 70° of the turn. Peak drift must stay within 8 mm and 8°, followed by 0.20 s of stability within 5 mm and 5°. Peak base yaw and tilt ',
        '转动 +90°，误差不超过 3°。至少有 70° 的转动需四指同时夹持。底座位置和角度最大偏差不超过 8 毫米和 8°，随后在 5 毫米和 5° 内稳定 0.20 秒。底座最大偏航和倾斜 ')+r.peak_yaw_deg+'° / '+r.peak_tilt_deg+'°');
    }else if(task==='pens'){
      table([t('Marker','笔'),t('Lift','抬起'),t('Inside','入杯'),t('Tilt','倾角')],
        [[t('Red','红'),yes(r.red_lifted),yes(r.red_inside),r.red_deg+'°'],
         [t('Blue','蓝'),yes(r.blue_lifted),yes(r.blue_inside),r.blue_deg+'°']]);
      add(info,'p',t('Both must rise 50 mm under a two-pad grasp, touch the cup floor below 15° tilt and stay stable for 0.30 s. Measured stability ',
        '两支笔都要被双指夹起并完全离桌 50 毫米，入杯触底、倾角小于 15°，持续稳定 0.30 秒。实测稳定时长 ')+r.settled_s+' s');
    }else{
      table([t('Lift','抬起')+' mm',t('XY error','平面误差')+' mm',t('Depth error','深度误差')+' mm',t('Axis','轴向')],
        [[r.liftMm,r.seatMm,r.depthMm,r.axisDeg+'°']]);
      table([t('Seated','入座'),t('Lid contact','触盖'),t('Lid angle','盖角'),t('Stable','稳定')],
        [[yes(r.bothSeated),yes(r.lidContact),r.lidDeg+'°',r.stableS+' s']]);
      add(info,'p',t('Lift each bud over 35 mm. Seat both with the lid above 80° and the grippers clear. Limits are 4 mm sideways, 1.8 mm depth error and 9° axis error. Close the lid within 3° and release for 0.35 s of stability.',
        '分别夹起超过 35 毫米。两只耳机入座时须开盖超过 80°，夹爪离开。平面、深度、轴向误差分别小于 4 毫米、1.8 毫米和 9°。盖角合至 3° 以内并松开后须稳定 0.35 秒。'));
    }
    add(info,'h4',t('Global checks','全局检查'));
    table([t('Penetration','穿透')+' mm',t('Forbidden contact','禁用接触'),t('Warnings','警告')],
      [[d(s.penetration_mm,4),yes(s.arms_hit),s.warnings]]);
    if(s.error)add(info,'p',s.error);
  }

  function draw(p){
    info.replaceChildren();
    const r=p.result;
    title.textContent=(r?(r.ok?t('Pass','通过'):t('Miss','未通过')):t('Live trial','当前实验'))+' · '+d(p.at)+' s';
    add(info,'p',filename(revision)+' · '+(shift?t('shifted','偏移'):t('standard','标准'))+
      ' · '+(p.camera||'—')+' · '+t('RGB views ','图像 ')+p.captures.length+' · '+t('moves ','动作 ')+p.actions.length);
    if(task==='shoves'&&!shift&&layout===miss)add(info,'p',t(
      'The final program missed in the archive at this seed. This panel shows your fresh run, which can differ.',
      '发布版在作者归档中失败。面板显示本机重新计算的结果，可能有差异。'));
    if(r){
      add(info,'p',t('Control time ','控制时长 ')+d(r.seconds)+' s + '+t('settling 0.60 s','静置 0.60 秒'));
      if(historyFor(task)){
        const names={once:t('Once','单次看'),rescan:t('Rescan','复看'),release:t('Final','发布版')};
        const group=compareCompleted(options,r);
        add(info,'h4',t('This visit · same seed and renderer','本页对照 · 同种子、同渲染器'));
        table([t('Program','程序'),'RGB',t('Moves','动作'),t('Time','控制')+' s',t('Judge','判定')],
          group.map(([id,a])=>[names[id],a.views,a.moves,d(a.seconds),a.ok?t('Pass','通过'):t('Miss','未通过')]));
        if(group.length<3)add(info,'p',t('Switch programs and finish another trial to compare these local results.',
          '切换程序并完成另一轮，即可在这里对照本机结果。'));
      }
      outcome(r);
    }
    add(info,'h4',t('Servo and contact state','伺服与接触状态'));
    const m=p.command,i=m?.[0]??0,hand=p.hands[i];
    const target=m?[1000*m[1],1000*m[2],1000*m[3],180*m[4]/Math.PI,1000*m[5],180*m[7]/Math.PI]:null;
    table([i?t('Rear','后爪'):t('Upper','上爪'),t('Target','目标'),t('Setpoint','给定'),t('Measured','实测')],
      ['X mm','Y mm','Z mm',t('Yaw','偏航')+' °',t('Gap','开度')+' mm',t('Roll','滚转')+' °'].map((key,j)=>
        [key,target?d(target[j]):'—',d(hand.setpoint[j]),d(hand.measured[j])]));
    add(info,'p',p.checks+' × 2 ms · '+p.ticks+t(' judge observations. The setpoint follows a quintic curve. Contacts can keep the measured jaws open.',
      ' 次判定观测。给定值沿五次曲线变化，物体接触可能让实测开度更大。'));
    add(info,'p',t('XYZ comes from the three carriage joints. Gap includes both finger slides.',
      'XYZ 来自三个平移关节。开度包含两根手指的滑动位移。'));
    if(p.pulses.length)table([t('Push','推移'),'s','Fx N','Fy N','Mz N·m'],p.pulses.map(a=>[a.name,d(a.at),d(a.x,4),d(a.y,4),d(a.mz,5)]));
    add(info,'h4',t('Input timestamps','输入时刻'));
    add(info,'p',p.captures.length?p.captures.map(s=>d(s)+' s').join(' · '):t('Waiting for see().','等待 see()。'));
    add(info,'p',t('Only these camera images enter play(). The simulation and the judge supply the other measurements here.',
      'play() 只收到这些时刻的相机图。其余数据由仿真和判定程序提供。'));
    if(p.actions.length){
      const list=add(info,'details');
      add(list,'summary',t('Motor targets · latest first','指令目标 · 从新到旧')+' ('+p.actions.length+')');
      const body=add(list,'ol');
      list.ontoggle=()=>{
        if(!list.open||body.childElementCount)return;
        for(let i=p.actions.length-1;i>=0;i--){
          const [at,arm,x,y,z,a,gap,secs,roll]=p.actions[i];
          const item=add(body,'li');
          add(item,'strong','#'+(i+1)+' · '+(arm?t('Rear','后爪'):t('Upper','上爪'))+
            ' · '+d(at)+' s + '+d(secs)+' s');
          add(item,'code','XYZ '+[x,y,z].map(v=>d(v*1000)).join(' / ')+' mm');
          add(item,'code',t('Gap ','开度 ')+d(gap*1000)+' mm · '+t('Yaw / roll ','偏航 / 滚转 ')+
            [a,roll].map(v=>d(v*180/Math.PI)+'°').join(' / '));
        }
      };
    }
    const exportButton=add(info,'button',t('Save view times and commands · JSON','保存观测时间和动作 · JSON'));
    exportButton.onclick=()=>{
      const doc={...options,sha256:files[filename(revision)].sha,camera:p.camera,views_s:p.captures,
        columns:['start_s','arm','x_m','y_m','z_m','yaw_rad','gap_m','duration_s','roll_rad'],
        actions:p.actions,pulses:p.pulses,seconds:p.at,result:r};
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));
      a.download='five-'+task+'-'+layout+'.json';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    };
  }
  return {open(p){draw(p);pop.showModal()},refresh(p){if(pop.open)draw(p)}};
}

export function controls(ctx){
  const {panel,t,options,reload,send}=ctx;
  const {task,shift,revision,layout}=options;
  const bench=panel.querySelector('.bench');bench.classList.add('missfive');
  if(!document.getElementById('missfive-style')){
    const link=document.createElement('link');
    link.id='missfive-style';link.rel='stylesheet';link.href=new URL('style.css',import.meta.url);
    document.head.append(link);
  }
  function change(values){
    const url=new URL(location.href),p=url.searchParams,next={...options,...values};
    if(next.task!==task||next.shift!==shift){
      // Keep paired, explicitly chosen seeds when switching distributions.
      if(next.task!==task||layout===first[task][shift]||layout===miss)next.layout=first[next.task][next.shift];
      if(!historyFor(next.task))next.revision='release';
    }
    for(const [k,v] of Object.entries(next))p.set(k,v);
    p.delete('line');
    history.replaceState(null,'',url);reload();
  }
  const menu=menus(ctx,(key,v)=>change({[key]:key==='shift'?Number(v):v}));
  menu('task',t('Experiment','任务'),[
    ['shoves',t('Shoves','推移')],['letters',t('Letters','拼字')],['cube',t('Cube','方块')],
    ['pens',t('Pens','笔入杯')],['earbuds',t('Earbuds','耳机')]],task);
  const versions=[['release',t('Final','发布版')]];
  if(historyFor(task))versions.push(['once',t('Once','单次看')],['rescan',t('Rescan','复看')]);
  const policy=menu('revision',t('Program','程序'),versions,revision);
  policy.disabled=versions.length<2;
  policy.title=filename(revision)+' · '+files[filename(revision)].size+' B';
  const variant=menu('shift',t('Scene','场景'),[['0',t('Standard','标准')],['1',t('Shifted','偏移')]],shift);
  variant.title=t('Shifted starts vary positions, friction, lighting and camera calibration.',
    '偏移模式改变初始位置、摩擦、光照和相机标定。');
  const choose=menu('layout',t('Trial','试次'),layouts(options,t),layout);
  choose.title=t('Seed ','种子 ')+layout;
  for(const item of choose.options)item.title=t('Seed ','种子 ')+item.value;
  const size=panel.querySelector('.program-size');
  size.textContent=files[filename(revision)].size.toLocaleString('en-US')+' B';
  size.title=t('UTF-8 source bytes for ','UTF-8 源码字节数 · ')+filename(revision);
  const note=revision==='once'?t('This early program takes one photograph. Try Shoves on the same seed.',
      '早期程序只拍一次。可以用同一种子尝试推移。'):
    revision==='rescan'?t('The second program checks again after each pass through the letters.',
      '第二版每轮处理完所有字母后再拍照。'):
    ({cube:t('Watch the rear gripper brace the base while the upper one turns the cap.',
             '后爪扶住底座，上爪转动顶层。'),
      letters:t('The program checks the strokes again after each placement.',
                '每次放下字母后，程序都会重新观察笔画。'),
      shoves:t('Try Once, Rescan and Final on one layout. Two 40 ms pushes can displace letters.',
               '固定布局，对比单次观察、复看和发布版。两次 40 毫秒的推力可能让已放好的字母移位。'),
      earbuds:t('Look for the dark port that distinguishes the two mirror-image buds.',
                '观察深色出音孔，它可以帮助区分左右耳。'),
      pens:t('The upper wrist rolls each marker into the same movable cup.',
             '上夹爪滚转，将两支笔分别放入同一个可移动的杯子。')})[task];
  const special=task==='shoves'&&!shift&&layout===miss&&revision==='release';
  const trialNote=special?t('The archive and native rerun missed on trial #1372. A new browser simulation can pass.',
      '第 1372 次在归档和原生复跑中均失败。本机浏览器重新模拟时可能通过。'):note;
  panel.querySelector('.blurb').textContent=trialNote+' '+t('Click RGB to see the last image the program requested.','点击 RGB 查看程序上次请求的图像。')+
    (historyFor(task)?t(' Target corners appear only in your view.','目标角标只对观众可见。'):'');
  const mark=sourceTrace(panel,t,filename(revision));
  const camera=inset(panel,t,1040,768),data=inspect(ctx,change);
  const tools=document.createElement('div');tools.className='missfive-tools';
  function button(key,text,fn){
    const b=document.createElement('button');
    b.className='five-'+key;b.type='button';b.textContent=text;b.onclick=fn;tools.append(b);
    return b;
  }
  let last;
  const jump=button('jump',t('First push','首次推移'),()=>{jump.disabled=true;send('checkpoint')});
  jump.hidden=task!=='shoves';
  const inspectButton=button('inspect',t('Inspect','测量'),()=>{
    if(panel.querySelector('.toggle span')?.textContent===t('Pause','暂停'))panel.querySelector('.toggle').click();
    if(last)data.open(last);
  });
  inspectButton.setAttribute('aria-haspopup','dialog');
  const flag=document.createElement('span');flag.className='five-force';flag.hidden=true;
  tools.prepend(flag);
  return {
    liveSource:true,
    mount(){camera.mount();panel.querySelector('.viewport').append(tools)},
    hide:camera.hide,
    paint(state){
      const p=last=state.five;
      if(p.result)compareCompleted(options,p.result);
      mark(p.visits,p.focus);
      if(state.reset||!p.captures.length)camera.clear();
      if(p.pixels)camera.paint(p.pixels,'RGB '+p.captures.length+' · '+p.captures.at(-1).toFixed(2)+' s');
      if(state.reset||state.checkpoint)jump.disabled=false;
      const pulse=p.pulses.at(-1);
      jump.hidden=!!p.result||task!=='shoves'||!!pulse;
      flag.hidden=!pulse;
      if(pulse){
        flag.textContent=(p.force?t('Push ','推 '):t('Pushed ','已推 '))+pulse.name+' · '+pulse.at.toFixed(2)+' s';
        flag.classList.toggle('active',!!p.force);
      }
      inspectButton.textContent=p.result?t('Result','结果'):t('Inspect','测量');
      data.refresh(p);
    }
  };
}
