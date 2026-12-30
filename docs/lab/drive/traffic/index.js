import {inspector} from '../inspect.js?v=traffic1';
import {experiment,groups,scripts,settings} from './engine.js';
import {explain,references} from './guide.js';
import {activeRow,scene} from './scene.js';

const write=(el,text)=>{if(el.textContent!==text)el.textContent=text};
const fixed=(x,n=1)=>x==null?'—':(Math.abs(x)<.5*10**-n?0:x).toFixed(n);
const compact=x=>x===0?'0':x===1?'1':x===-1?'−1':fixed(x,2).replace(/^(-?)0\./,'$1.');
function instrument(parent,t){
  const table=parent.querySelector('table');
  table.ariaLabel=t('Normalized observation. Row zero is the driver. Hover for full values.',
    '归一化观测。第零行为自车，悬停可见完整数值。');
  const inputs=[];
  for(let i=0;i<5;i++){
    const row=table.tBodies[0].insertRow();
    const label=document.createElement('th');label.scope='row';label.textContent=i;row.append(label);
    for(let j=0;j<4;j++)row.insertCell();
    inputs.push(row);
  }
  let previous;
  return (data,focus)=>{
    for(const [i,row] of inputs.entries()){
      const alive=data[i*5]>0;
      row.classList.toggle('rt-focus',i===focus);
      if(data===previous)continue;
      row.classList.toggle('rt-empty',!alive);
      row.cells[0].title=t('Present ','可见 ')+data[i*5];
      for(let j=1;j<=4;j++){
        const cell=row.cells[j],x=data[i*5+j];
        write(cell,alive?compact(x):'·');
        cell.title=String(x);
      }
    }
    previous=data;
  };
}
export async function load({view,t,signal,restart,seekTo,pickers,params}){
  const files=await scripts(signal);
  signal.throwIfAborted();
  const task=experiment(files,settings(params));
  const {kind,ring,hz}=task.state;
  const bench=view.closest('.bench'),size=bench.querySelector('.program-size');
  size.textContent='998 B → JS';
  size.title=t('The released Python program is 998 bytes. The browser runs a separate JavaScript port.',
    '原版 Python 程序长 998 字节。本页执行独立编写的 JavaScript 实现。');
  const note=bench.parentElement.querySelector('.blurb');
  if(note)note.textContent=ring?
    t('Try Conflict. At the decision time shown, the car tests two predicted paths. A red circle means their endpoints are too close.',
      '试试“冲突”。在当前决策时刻，策略预测两辆车的轨迹。红圈表示预测终点过于接近。'):
    t('Try Margin. The driver checks a candidate lane change every 0.2 s of its forecast. A red segment signals a negative safety margin.',
      '试试“余量”。策略每隔 0.2 秒检查候选轨迹。红色表示安全余量已为负数。');
  function select(key,label){
    const input=document.createElement('select');input.dataset.dr=key;
    input.title=input.ariaLabel=label;
    pickers.append(input);return input;
  }
  const dataset=select('set',t('Traffic seeds','车流分组')),seed=select('scenario',t('Traffic seed','车流种子'));
  const sets=groups[kind],labels=[t('Test','留出'),t('Dev 1','开发 1'),t('Dev 2','开发 2')];
  sets.forEach((seeds,i)=>dataset.add(new Option(labels[i],i)));
  function choose(n){
    const i=sets.findIndex(set=>set.includes(n));
    dataset.value=String(i);
    seed.replaceChildren();
    for(const k of sets[i])seed.add(new Option(String(k),k));
    seed.value=String(n);
  }
  function configure(){
    const url=new URL(location.href);
    url.searchParams.set('scenario',seed.value);url.searchParams.delete('line');
    history.replaceState(null,'',url);
    task.configure(settings(url.searchParams));
    restart({preservePause:true});
  }
  choose(task.options.seed);
  seed.onchange=configure;
  dataset.onchange=()=>{choose(sets[+dataset.value][0]);configure()};

  const screen=document.createElement('div');
  screen.className='dr-screen rt-screen';
  screen.innerHTML='<div class="dr-controls"></div>'+
    '<div class="dr-board"><div class="dr-road"><canvas role="img"></canvas>'+
    '<div class="dr-phase"><span></span><b></b></div></div>'+
    '<div class="dr-side"><div class="rt-input"><div class="dr-caption"><b></b><span></span></div>'+
    '<table><thead><tr><th>#</th><th>x</th><th>y</th><th>vx</th><th>vy</th></tr></thead><tbody></tbody></table>'+
    '</div><div class="rt-plan"><div class="dr-caption"><b></b><span></span></div>'+
    '<div class="rt-metrics"></div></div></div></div>';
  view.append(screen);
  const q=sel=>screen.querySelector(sel);
  const road=q('canvas'),phase=q('.dr-phase span'),clock=q('.dr-phase b');
  const meter=instrument(screen,t);
  const actions=[t('Left','向左'),t('Hold','保持'),t('Right','向右'),t('Faster','提速'),t('Slower','降速')];
  const input=q('.rt-input .dr-caption b'),sensor=q('.rt-input .dr-caption span');
  input.textContent=t('Input','输入');
  const label=q('.rt-plan .dr-caption b'),value=q('.rt-plan .dr-caption span');
  const gauges=Array.from({length:4},()=>{
    const el=document.createElement('div');el.innerHTML='<span></span><b></b>';q('.rt-metrics').append(el);
    return (title,value)=>{write(el.firstChild,title);write(el.lastChild,value)};
  });
  const stage=scene(road,task);
  task.guide=explain(task,t);
  const inspect=inspector(task,files,t,signal,references(task,t));
  task.originals=inspect.mount;
  function button(cls,text,title,onclick){
    const b=document.createElement('button');b.type='button';b.className=cls;
    b.textContent=text;b.title=title;b.onclick=onclick;q('.dr-controls').append(b);
    return b;
  }
  function seek(test){
    task.reset();
    seekTo(()=>task.live&&test(task.live.key,task.live.raw));
  }
  const fallback=t(' If absent, show the end.',' 若未触发则在终点暂停。');
  button('rt-hazard',ring?t('Conflict','冲突'):t('Margin','余量'),
    (ring?t('Restart and pause at the first predicted conflict.','从头运行到首次预测冲突时暂停。'):
      t('Restart and pause at the first negative forecast margin.','从头运行到首次预测安全余量为负数时暂停。'))+fallback,
    ()=>seek((key,x)=>ring?key==='conflict'&&x:key==='margin'&&x<0));
  button('rt-alt',ring?t('Inside','内圈'):t('Cut-in','并线'),
    (ring?t('Restart and pause at the first request for the inner lane.','从头运行到首次请求驶入内圈时暂停。'):
      t('Restart and pause when a neighboring vehicle first poses a cut-in risk.','从头运行到首次预测邻车有并线风险时暂停。'))+fallback,
    ()=>seek((key,x)=>ring?key==='inside':key==='risk'&&x));
  const frame=button('dr-frame',t('+1 frame','下一帧'),
    t('Advance by one physical frame at ','前进一帧，物理频率 ')+hz+' Hz',()=>{
      const target=task.frame+1;
      seekTo(()=>task.live?.key==='clock'&&task.frame>=target,true);
    });
  const second=button('rt-second','+1 s',t('Complete the current one-second control interval','完成当前一秒的控制周期'),()=>{
    const target=task.turn+Number(!task.live||task.live.key==='return');
    seekTo(()=>task.live?.key==='return'&&task.turn>=target&&!task.state.done,true);
  });
  const end=button('dr-end',t('Finish','终局'),t('Run the remaining decisions','运行至终局'),()=>seekTo(()=>false,true));
  const toggle=(cls,text,title,initial,update)=>{
    let on=initial;
    const b=button(cls,text,title,()=>{on=!on;b.setAttribute('aria-pressed',on);update(on)});
    b.setAttribute('aria-pressed',on);
  };
  toggle('dr-map',t('Wide','远景'),t('Toggle the wider view','切换远景视角'),false,stage.map);
  toggle('dr-guides',t('Paths','轨迹'),t('Show observed vehicle numbers, forecasts and recent positions',
    '显示观测行号、预测轨迹和近期位置'),true,stage.overlay);
  task.crashExample=()=>{
    choose(ring?70040085:70040001);configure();
    bench.querySelector('.version button[data-version=trace]').click();
    seekTo(()=>task.live?.key==='contacts'&&task.state.ego.crash);
  };
  task.readout=()=>{
    const s=task.state;
    return [[t('Return','回报'),fixed(s.score,3)],[t('Speed','车速'),fixed(s.ego.speed)+' m/s'],
      [t('Steer','转角'),fixed(s.ego.steer,2)+' rad'],[t('Frame','帧'),String(task.frame)]];
  };
  task.draw=()=>{
    const {state:s,action:a,live}=task;
    const done=!!s.done,key=live?.key,turn=a?.t??0;
    const applied=!!a&&s.t>turn;
    const chosen=a?.action!=null;
    const c=a?.current;
    const checking=ring?c&&!['behind','radii'].includes(key):c;
    const command=chosen?a.action:!ring&&c?c.action:null;
    const action=command==null?'—':command+' '+actions[command];
    const state=done?(s.ended?t('Crash','碰撞'):t('Time limit','时间到')):
      s.ego.crash?t('Contact','接触'):!a?t('Ready','就绪'):
      !applied?(chosen?t('Decision','决策'):t('Forecast','预测')):
      task.rows[live.line].fn==='physical'||key==='apply'?t('Driving','执行中'):t('Feedback','反馈');
    write(phase,state);write(clock,task.time());
    frame.disabled=second.disabled=end.disabled=done;
    const observation=a?.obs||s.obs;
    meter(observation,activeRow(task));
    write(sensor,'t '+turn+' s');
    write(label,!a?t('Ready','就绪'):applied?t('Applied','已施加'):chosen?t('Output','输出'):t('Testing','试算'));
    write(value,ring&&checking&&!chosen?fixed(c.speed)+' m/s':action);
    if(ring){
      gauges[0](t('Horizon','预测时长'),checking?fixed(c.h,2)+' s':'—');
      gauges[1](t('Gap','间距'),checking&&c.distance!=null?fixed(c.distance)+' m':'—');
      gauges[2](t('Buffer','阈值'),checking?fixed(c.buffer)+' m':'—');
    }else{
      gauges[0](t('Stage','预测层'),c?String(c.depth+1)+' / 3':'—');
      gauges[1](t('Margin','余量'),c&&c.margin!==99?fixed(c.margin,2)+' m':'—');
      gauges[2](t('Stored','记忆车辆'),String((a?.next||s.memory).length));
    }
    gauges[3](t('Target','目标车速'),fixed(s.ego.targetSpeed,0)+' m/s');
    road.ariaLabel=task.guide.title+' · '+task.time()+' · '+state+' · '+action;
    stage.draw();inspect.paint();
  };
  task.destroy=()=>{stage.close();inspect.close()};
  return task;
}
