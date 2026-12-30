import {open} from './python.js';
import {experiment,settings} from './engine.js';
import {display} from './scene.js';
import {explain,labels,assembly} from './guide.js';
import {inspector} from './inspect.js';
import {release} from './release.js';

function styleSheet(){
  const href=new URL('./style.css',import.meta.url).href;
  if(document.querySelector('link[href="'+href+'"]'))return;
  const css=document.createElement('link');
  css.rel='stylesheet';css.href=href;document.head.append(css);
}

const show=(value,d=3)=>value==null?'—':value.toFixed(d);
const write=(el,text)=>{if(el.textContent!==text)el.textContent=text};
function checkpoint(task,t){
  const {bench,stress}=task.options;
  if(stress==='sticky')return [t('First repeat','首次黏滞'),e=>e.key==='reuse'];
  if(bench==='corridor'&&['round','noise'].includes(stress))
    return [t('First 161','首次 161'),e=>e.key==='px'&&e.value===161];
  if(bench==='lander')return [t('Power loss','效率下降'),e=>e.key==='health'&&e.state.step_idx===18];
  if(bench==='rail')return [t('Gain change','增益切换'),e=>e.key==='rho'&&e.state.step_idx===18];
  if(bench==='navigation')return [t('Pass buoy','经过浮标'),e=>e.key==='d_haz'&&e.state.x_pos>=0];
  return [t('First thrust','首次推进'),e=>e.key==='thrust'&&e.value!==0];
}

function readings(task,t){
  const s=task.event.state;
  switch(task.options.bench){
    case 'lander':return [['x',show(s.x_pos,2)],[t('Alt','高度'),show(s.y_alt,2)],[t('Wind','风力'),show(s.wind)],
      [t('Throttle','油门'),s.thr==null?'—':((s.thr+1)*50).toFixed(1)+'%'],
      [t('Thrust','推力'),show(s.eff_thrust)],[t('Engine','效率'),s.health==null?'—':(s.health*100).toFixed(1)+'%']];
    case 'corridor':return [[t('Pixel','像素'),s.px??'—'],[t('Drift','水流'),show(s.drift)],
      [t('Thrust','推力'),show(s.thrust)]];
    case 'navigation':return [[t('Push X','推力 X'),show(s.ux,2)],[t('Push Y','推力 Y'),show(s.uy,2)],
      [t('Risk cost','风险'),show(s.haz_pen,2)]];
    default:return [[t('Gain','增益'),show(s.rho,2)],[t('Bias','偏置'),show(s.bias)],[t('Action','动作'),show(s.u_act)]];
  }
}

function position(bench,p,t){
  if(p.score!=null)return p.score.toFixed(4);
  if(bench==='lander')return t('alt ','高度 ')+show(p.y_alt,2);
  if(bench==='corridor')return 'y '+show(p.y_pos,2);
  if(bench==='rail')return 'x '+show(p.x_pos,2);
  return t('gap ','距 ')+show(Math.hypot(p.goal_x-p.x_pos,p.y_pos),2);
}

export async function load({view,zh,signal,restart,seekTo}){
  styleSheet();
  const t=(en,cn)=>zh?cn:en, names=labels(t);
  const loading=view.querySelector('.lab-loading');
  if(loading)loading.textContent=t('Preparing Python controllers…','载入 Python 控制器…');
  const api=await open();
  if(signal.aborted){api.close();signal.throwIfAborted()}
  const task=experiment(api,settings(new URL(location.href).searchParams));
  const bench=view.closest('.bench'),head=bench.querySelector('.stage-head');
  const size=bench.querySelector('.program-size');
  bench.classList.add('lb-bench');
  const controls=document.createElement('div');
  controls.className='lb-pickers';
  head.querySelector('strong').after(controls);
  const wrap=document.createElement('div');
  wrap.className='lb-screen';
  wrap.innerHTML='<div class="lb-controls"><button class="lb-jump"></button><button class="lb-end"></button></div>'+
    '<div class="lb-art"><canvas role="img"></canvas>'+
    '<div class="lb-hud"><span><i></i><b></b><output></output></span>'+
    '<span><i></i><b></b><output></output></span></div>'+
    '<span class="lb-flag" hidden></span></div>';
  view.append(wrap);
  const canvas=wrap.querySelector('canvas'),jump=wrap.querySelector('.lb-jump'),end=wrap.querySelector('.lb-end');
  const flag=wrap.querySelector('.lb-flag');
  const [main,other]=wrap.querySelectorAll('.lb-hud b');
  const [value,base]=wrap.querySelectorAll('.lb-hud output');
  const selects={};
  const choose=(el,options,current)=>{
    el.replaceChildren(...Object.entries(options).map(([k,v])=>new Option(v,k)));
    el.value=String(current);
  };
  function add(parent,key,label,options){
    const select=document.createElement('select');
    select.ariaLabel=label;select.title=label;select.dataset.lb=key;
    selects[key]=select;parent.append(select);
    if(options)choose(select,options,task.options[key]);
    select.onchange=()=>change(key,select.value);
  }
  add(controls,'bench',t('Benchmark','控制任务'),names.bench);
  add(controls,'controller',t('Frozen program','冻结程序'));
  const lower=wrap.querySelector('.lb-controls');
  add(lower,'stress',t('Perturbation','扰动类型'),names.stress);
  add(lower,'seed',t('Test seed','测试种子'));
  lower.append(jump,end);
  const stage=display(canvas,task,t);
  const inspect=inspector(task,api,t);
  const configure=()=>{
    const {bench,controller,stress,seed}=task.options;
    const available=release.tasks[bench].programs;
    wrap.closest('.lb-bench').dataset.lbScene=bench;
    const modes=['anchor','first','static','dynamic','candidate'].filter(k=>Object.hasOwn(available,k));
    choose(selects.controller,Object.fromEntries(modes.map(k=>[k,names.controller[k]])),controller);
    const first=stress==='shift'?201:101;
    const seeds=[first,first+1,first+2,first+3];
    choose(selects.seed,Object.fromEntries(seeds.map(k=>[k,t('Seed ','种子 ')+k])),seed);
    jump.textContent=checkpoint(task,t)[0];
    jump.title=t('Recompute up to this event, then pause','从起点算到该事件并暂停');
    jump.ariaLabel=t('Jump to ','跳到')+jump.textContent;
    end.textContent=t('Finish','终局');
    end.title=t('Compute the rest of both episodes','计算两局剩余步骤');
    main.textContent=names.controller[controller];
    other.textContent=names.controller[task.against];
    task.source=assembly;
    task.guide=explain(task,t);
    size.textContent=new TextEncoder().encode(task.raw).byteLength.toLocaleString('en-US')+' B';
    size.title=t('Full generated Python file, including its self-test and manifest',
      '完整的编译输出 Python 文件，含自检和来源记录');
  };
  function change(key,value){
    const url=new URL(location.href),p=url.searchParams;
    const current=task.options;
    const next={...current,[key]:value};
    if(key==='bench'&&!Object.hasOwn(release.tasks[value].programs,current.controller))
      next.controller='static';
    if(key==='stress'&&(current.stress==='shift')!==(value==='shift'))
      next.seed=Number(current.seed)+(value==='shift'?100:-100);
    for(const [name,v] of Object.entries(next))p.set(name,v);
    p.delete('line');
    history.replaceState(null,'',url);
    task.configure(settings(p));
    configure();
    restart({preservePause:true});
  }
  jump.onclick=()=>{
    task.reset();
    const [,reached]=checkpoint(task,t);
    seekTo(()=>reached(task.event));
  };
  end.onclick=()=>seekTo(()=>false,true);
  task.readout=()=>readings(task,t);
  task.originals=inspect.mount;
  task.draw=()=>{
    const e=task.event,s=e.state,kind=task.options.bench;
    write(value,position(kind,s,t));write(base,position(kind,e.other,t));
    const message=e.done?t('Final score','最终分数'):s.reused?t('Repeat ','沿用 ')+task.used:
      e.key==='health'&&s.step_idx===18?t('Power loss','效率下降'):
      e.key==='rho'&&s.step_idx===18?t('New gain','增益切换'):
      task.observation?t('⊕ Sensor','⊕ 观测'):'';
    write(flag,message);flag.hidden=!message;
    flag.classList.toggle('lb-final',!!e.done);
    flag.classList.toggle('lb-sensor',message.startsWith('⊕'));
    end.disabled=!!e.done;
    const xy=o=>[o.x_pos,o.y_alt??o.y_pos].filter(n=>n!=null).map(n=>show(n,4)).join(', ');
    canvas.ariaLabel=task.guide.title+' · '+task.time()+' · '+xy(s)+' · '+other.textContent+' '+xy(e.other);
    stage.draw();inspect.paint();
  };
  task.destroy=()=>{stage.close();api.close()};
  configure();
  return task;
}
