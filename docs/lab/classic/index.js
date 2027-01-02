import {golfOptions,golfBytes} from '../classic-golf/menu.js?v=rgbg1';
import {special,walkerMenu,id as shinka} from '../simple-shinka/menu.js';
import {nested} from '../calls.js';
import {environment,simulate,height} from './dynamics.js?v=torque';
import {isBox,boxEngine,boxOptions,boxProgram,tickBox,boxStudio,meters,legend,lineFor} from './box/index.js?v=walk1';
import {timingPanel} from './box/timing-panel.js?v=bound1';
import {pairStep} from './box/timing.js';
import {tick} from './policy.js?v=torque';
import {planner} from './planner.js';
import {describe} from './program.js?v=elbow';
import {studio} from './scenery.js?v=torque';
import {thresholdProgram,digest,article} from './threshold.js';
import {original,verified} from '../upstream.js';

const repo='Trinkle23897/learning-beyond-gradients';
const sha='7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15';
const specs={
  mountain:['mountain_car','1d39de78991f5fec68d02c763c79513e2f5ea8b9073cbd2ba9819de63d8d0b5d'],
  lunar:['lunar_lander','d0fe0a7cca52f65604eec67809a5c4887f6d4430ca79c4f3c28e7f2a296f9221'],
  walker:['bipedal_walker','e7b2784b6b6bb15516c737bf84cd153942ffa6bd3375d25c10b8ad102c0aba33'],
  acro:['acrobot','57444bf57794e53e4efb177d2bc9f3ad9dbea323a1238a549af81760dc137e4c'],
  cart:['cartpole','242a4c00ff37273031fb83c12d7cd22591c5dfddf0eea1f87b07dc523a6bd4cf']
};
const grid='4e42c75cc884da82220066c17d0224500d6f00842d8192869433678c349f94d2';
const decode=new TextDecoder();
const link=(path)=>'https://github.com/'+repo+'/blob/'+sha+'/'+path;
export async function load({view,zh,signal,restart,seekTo,sourceChanged,verify,switchClassic}){
  const t=(a,b)=>zh?b:a;
  const params=new URL(location.href).searchParams;
  const panel=document.createElement('div');
  panel.className='classic';
  panel.innerHTML=`<div class="cl-controls">
    <select aria-label="${t('Environment','环境')}"></select>
    <select aria-label="${t('Policy','策略')}"></select>
    <select aria-label="${t('Holdout seed','测试种子')}"></select>
    </div>
    <div class="cl-threshold" hidden>
      <select aria-label="${t('Correction starts at step','启用修正的步数')}">
        <option value="52">${t('Step 52','第 52 步')}</option>
        <option value="21">${t('Step 21','第 21 步')}</option>
        <option value="off">${t('Off','关闭修正')}</option>
      </select>
      <select aria-label="${t('Elbow torque','肘部力矩')}">
        <option value="100">1.0 N·m</option><option value="110">1.1 N·m</option>
      </select>
      <button class="cl-flip">${t('Next flip','下一次反向')}</button>
    </div>
    <div class="cl-view"><div class="cl-event" hidden></div></div>
    <div class="cl-legend"><span></span><b></b>
      <button>${t('Finish run','跑到终点')}</button></div>`;
  const [pick,version,start,threshold,motor]=panel.querySelectorAll('select');
  const comparison=panel.querySelector('.cl-threshold'),jump=panel.querySelector('.cl-flip');
  if(['21','off'].includes(params.get('threshold')))threshold.value=params.get('threshold');
  if(params.get('power')==='110')motor.value='110';
  const clock=()=>threshold.value==='off'?Infinity:Number(threshold.value);
  const alternate={source:article,raw:'',language:'Python'};
  const [notice,reading,force,finish]=panel.querySelectorAll('.cl-event,.cl-legend span,.cl-legend b,.cl-legend button');
  const treeFile='heuristic_learning/results/acrobot_tree_policy.json';
  const treeLink=document.createElement('a');
  treeLink.href=link(treeFile);treeLink.target='_blank';treeLink.rel='noopener noreferrer';
  treeLink.className='upstream tree-link';treeLink.textContent=t('Tree data','决策树参数');
  treeLink.hidden=true;
  view.closest('.bench').parentElement.querySelector('.references').prepend(treeLink);
  const trialLink=treeLink.cloneNode(false);
  trialLink.textContent=t('Trial parameters','实验参数');
  trialLink.hidden=true;
  treeLink.after(trialLink);
  const viewport=panel.querySelector('.cl-view');
  const el=view.closest('.bench').querySelector('.program-size');
  for(const k of Object.keys(specs))pick.add(new Option(environment[k].name.split('-')[0],k));
  if(switchClassic)pick.append(golfOptions(t));
  if(Object.hasOwn(specs,params.get('env')))pick.value=params.get('env');
  for(let seed=1000;seed<1050;seed++)start.add(new Option(t('Seed ','种子 ')+seed,seed));
  if(/^(10[0-4]\d)$/.test(params.get('start')))start.value=params.get('start');
  const walker=walkerMenu({panel,pick,version,start,finish,t,params,signal,seekTo});
  let task,key,env,policy;
  const timing=timingPanel({panel,start,viewport,t,params,seekTo,configure});
  const runs={};
  const inputs=new Map();
  const fetchPolicy=async key=>{
    const [file,digest]=specs[key],path='heuristic_learning/hl_benchmark/policies/'+file+'.py';
    if(!isBox(key)&&!inputs.has(key)){
      const resp=await fetch(new URL(key+'-resets.json',import.meta.url),{signal});
      if(!resp.ok)throw Error('Reset states unavailable');
      inputs.set(key,await resp.json());
    }
    if(!runs[key]){
      const meta={source:link(path),raw:'',language:'Python'};
      runs[key]=meta;
      original({repo,sha,path,file:'hl-'+file+'.py.txt',digest,signal})
        .then(b=>{
          if(signal.aborted)return;
          meta.raw=decode.decode(b);
          if(task&&pick.value===key&&policy!=='treeyeert'&&!special(policy)){task.raw=meta.raw;sourceChanged()}
        }).catch(()=>{}); // The pinned source link remains usable offline.
    }
  };
  let tree,treePending;
  function loadTree(){
    treePending??=original({repo,sha,path:treeFile,file:'hl-acrobot_tree_policy.json.txt',
      digest:'cd1531533b1ab8ed0630e23f41e17caac74e28c25158fc90569d291ac9e713ac',signal})
      .then(b=>{tree=JSON.parse(decode.decode(b))}).catch(()=>{treePending=null});
    return treePending;
  }
  const [engine]=await Promise.all([boxEngine(signal),walker.preload(),fetchPolicy('mountain'),fetchPolicy('cart'),fetchPolicy('acro'),
    verified(planner().buffer,grid),pick.value==='acro'&&params.get('policy')==='tree'?loadTree():null]);
  if(signal.aborted)throw signal.reason;
  view.append(panel);
  let scene;
  fetch(new URL('threshold.py.txt',import.meta.url),{signal}).then(r=>r.arrayBuffer())
    .then(bytes=>verified(bytes,digest)).then(bytes=>{
      alternate.raw=decode.decode(bytes);
      if(task&&policy==='treeyeert'&&!signal.aborted){task.raw=alternate.raw;sourceChanged()}
    }).catch(()=>{}); // Keep the primary source link if offline.
  let last;
  task={draw,reset(){
      last=null;
      const i=Number(start.value)-1000;
      if(policy==='timing')return env=engine.pair(Number(start.value),timing.variant);
      env=special(policy)?walker.reset(policy):isBox(key)?engine.reset(key,policy,i):simulate(key,inputs.get(key)[i]);
      if(policy==='treeyeert'){
        env.strength=Number(motor.value)/100;
        env.threshold=clock();
      }
    },
    time(){return env.pair?timing.time(env):env.steps+' / '+(env.limit??environment[key].limit)},
    tick(){return env.pair?nested('compare',pairStep(env)):special(policy)?walker.tick(task.emit):isBox(key)?nested('tickBox',tickBox(env,policy)):tick(env,policy,tree)},
    readout(){
      if(env.pair)return timing.readout(env);
      if(isBox(key))return meters(env,t);
      const [x,v,a]=env.state;
      if(key==='acro')return [
        ...(policy==='treeyeert'?[[t('Flips','反向'),env.flips]]:[]),
        [t('Tip height','末端高度'),height(env.state).toFixed(2)+' m'],
        [t('Score','得分'),env.score]
      ];
      return key==='cart'?
        [[t('Cart','小车'),x.toFixed(3)+' m'],[t('Tilt','倾角'),(a*180/Math.PI).toFixed(2)+'°'],[t('Score','得分'),env.score]]:
        [[t('Position','位置'),x.toFixed(3)],[t('Velocity','速度'),v.toFixed(4)],[t('Score','得分'),env.score]];
    },
    destroy(){treeLink.remove();trialLink.remove();scene?.dispose();walker.dispose();engine.dispose()}
  };
  function draw(){
    scene.paint(env);
    if(env.pair){timing.render(env);return}
    if(isBox(key)){
      if(special(policy))walker.render(reading,force,notice);
      else legend(env,policy,t,reading,force,notice);
      finish.disabled=env.done;
      panel.dataset.score=String(env.score);
      panel.dataset.outcome=env.outcome||'';
      return;
    }
    const mountain=key==='mountain',acro=key==='acro';
    const unit=env.strength===1.1?'1.1 N·m':'1 N·m';
    const names=acro?['−'+unit,'0 N·m','+'+unit]:mountain?[t('← Left','← 向左'),t('Coast','滑行'),t('Right →','向右 →')]:['← 10 N','10 N →'];
    reading.textContent=acro?t('Goal  h > 1 m','目标  h > 1 米'):mountain?t('Goal  x ≥ 0.5','终点  x ≥ 0.5'):t('Tilt limit  ±12°','倾角限值  ±12°');
    force.textContent=env.pending!=null?t('Next ','待执行 ')+names[env.pending]:
      env.action===null?'—':(acro?t('Elbow ','肘力矩 '):t('Push ','施力 '))+names[env.action];
    if(policy==='treeyeert'){
      jump.disabled=env.done||env.threshold===Infinity;
      comparison.dataset.flip=env.reversed?'on':'off';
      if(env.reversed){
        force.textContent=t('Flipped ','已反向 ')+(env.preview>0?'+':'−')+unit;
      }
    }
    notice.hidden=!env.done;
    if(env.done&&env!==last){
      last=env;
      const ok=mountain||acro?env.terminal:!env.terminal;
      notice.dataset.ok=ok;
      notice.textContent=ok?(mountain||acro?t('Goal reached','到达终点'):t('Balanced','保持平衡')):t('Ended','已终止');
      if(acro){
        if(!ok)notice.textContent=t('Time limit reached','达到步数上限');
        const result=document.createElement('small');
        const other=simulate(key,inputs.get(key)[Number(start.value)-1000]);
        if(policy==='treeyeert'){
          const off=env.threshold===Infinity;
          Object.assign(other,{strength:env.strength,threshold:off?52:Infinity});
          // Compute the comparison in an isolated world on this exact seed.
          while(!other.done)for(const op of tick(other,policy)){}
          const steps=run=>run.terminal?run.steps:t('timeout','超时');
          const own=off?t('Off','关闭'):'t ≥ '+env.threshold;
          result.textContent=own+' '+steps(env)+' · '+(off?'t ≥ 52':t('Off','关闭'))+' '+steps(other);
          notice.append(result);finish.disabled=true;return;
        }
        const alt=policy==='improved'?'initial':'improved';
        while(!other.done)for(const op of tick(other,alt)){}
        const summary=(label,entry)=>label+' '+(entry.terminal?entry.steps:t('timeout','超时'));
        const baseline=policy==='tree'?t('PPO tree','蒸馏树'):t('Initial','初版');
        result.textContent=summary(baseline,policy==='improved'?other:env)+' · '+
          summary(t('Revised','改进'),policy==='improved'?env:other);
        notice.append(result);finish.disabled=true;return;
      }
      const other=simulate(key,inputs.get(key)[Number(start.value)-1000]);
      while(!other.done)for(const line of tick(other,policy==='improved'?'initial':'improved')){}
      const a=policy==='initial'?env.steps:other.steps;
      const b=policy==='initial'?other.steps:env.steps;
      const comparison=document.createElement('small');
      comparison.textContent=mountain?t('Momentum ','顺势 ')+a+' · '+t('Planner ','规划 ')+b:
        t('Balance ','平衡 ')+a+' · '+t('Recenter ','回中 ')+b;
      notice.append(comparison);
    }
    finish.disabled=env.done;
  }
  function configure(){
    if(pick.value.startsWith('golf-'))return switchClassic(pick.value.slice(5),'golf',300000);
    const update=key!==undefined;
    if(key!==pick.value){
      if(!scene||isBox(key)!==isBox(pick.value)){
        scene?.dispose();
        scene=isBox(pick.value)?boxStudio(viewport):studio(viewport);
      }
      key=pick.value;scene.select(key);
      delete panel.dataset.score;
      delete panel.dataset.outcome;
      if(isBox(key)){
        fetchPolicy(key);
        const choices=boxOptions(key,t);
        if(key==='lunar'){
          choices.push(['timing',t('Compare','同局对照')]);
          if(switchClassic)choices.push(['luoject','Luoject · NumPy']);
        }
        if(key==='walker')choices.push(...walker.choices);
        version.replaceChildren(...choices.map(([v,name])=>new Option(name,v)));
        if(!update&&choices.some(([v])=>v===params.get('policy')))version.value=params.get('policy');
      }else if(key==='acro'){
        const opt=new Option(t('PPO tree','PPO 蒸馏树'),'tree');
        opt.disabled=!tree;
        version.replaceChildren(new Option(t('Revised','改进版'),'improved'),new Option(t('Initial','初版'),'initial'),opt,
          new Option('178 B','treeyeert'));
        if(switchClassic)version.add(new Option('RGB · 6 × 257','gauges'));
        if(!update&&params.get('policy')==='treeyeert')version.value='treeyeert';
        if(!tree)loadTree().then(()=>{
          if(signal.aborted||!opt.isConnected)return;
          opt.disabled=!tree;
          if(!tree)opt.textContent=t('Tree unavailable','树加载失败');
        });
        if(!update&&params.get('policy')==='tree'){
          if(!tree)throw Error('The verified Acrobot tree could not be loaded');
          version.value='tree';
        }
      }else version.replaceChildren(new Option(key==='mountain'?t('Planner','查表规划'):t('Recenter','回中规则'),'improved'),
        new Option(key==='mountain'?t('Momentum','顺势加速'):t('Balance','平衡规则'),'initial'));
      if(switchClassic&&golfBytes[key])version.add(new Option('Policy Golf · '+golfBytes[key]+' B','golf'));
      if(!update&&params.get('policy')==='initial')version.value='initial';
    }
    if(version.value==='luoject')return switchClassic('lunar','luoject',10999);
    if(version.value==='gauges')return switchClassic('acro','gauges','3088134597945439696');
    if(version.value==='golf')return switchClassic(key,'golf',start.value);
    policy=version.value;
    treeLink.hidden=policy!=='tree';
    trialLink.hidden=!isBox(key);
    const paired=policy==='timing';
    task.paceByEvent=paired;
    if(!paired)timing.close();
    const custom=walker.configure(policy);
    const study=paired?timing.setup(()=>task.reset()):null;
    trialLink.textContent=custom?t('Experiment guide','实验说明'):t('Trial parameters','实验参数');
    if(study){
      trialLink.textContent=t('Landing study','着陆实验');
      trialLink.href=study.reference;
    }else if(custom)trialLink.href=custom.reference;
    else if(isBox(key))trialLink.href=link('heuristic_learning/results/trials.jsonl#L'+lineFor(key,policy));
    const six=policy==='treeyeert';
    comparison.hidden=!six;
    const changed=six&&(threshold.value!=='52'||motor.value!=='100');
    if(study)Object.assign(task,runs[key],study);
    else if(custom)Object.assign(task,custom);
    else Object.assign(task,six?alternate:runs[key],six?thresholdProgram(t,clock(),Number(motor.value)/100):
      isBox(key)?boxProgram(key,policy,t):describe(key,policy,t));
    verify?.(paired?'timing':policy===shinka?shinka:custom?'koriwalker':six?policy:null);
    task.dt=(isBox(key)||key==='cart') ? .02 : key==='acro' ? .2 : .071;
    el.textContent=paired?'50 Hz × 2':policy===shinka?'699 B':custom?(policy==='gym'?'Gymnasium':'Kori · 50 Hz'):six?(changed?t('Variant','对照组'):'178 B'):environment[key].name.split('-')[0];
    task.reset();
    if(update){
      const url=new URL(location.href);
      for(const [p,v] of Object.entries({env:key,policy,start:start.value}))url.searchParams.set(p,v);
      for(const [name,value,standard] of [['threshold',threshold.value,'52'],['power',motor.value,'100']]){
        if(six&&value!==standard)url.searchParams.set(name,value);
        else url.searchParams.delete(name);
      }
      if(paired)url.searchParams.set('edit',timing.variant);else url.searchParams.delete('edit');
      url.searchParams.delete('line');history.replaceState(null,'',url);restart();
    }
  }
  configure();
  pick.onchange=start.onchange=threshold.onchange=motor.onchange=configure;
  walker.bind(configure,()=>policy);
  jump.onclick=()=>{
    const n=env.flips;
    seekTo(()=>env.flips>n,true);
  };
  finish.onclick=()=>{task.reset();seekTo(()=>false)};
  return task;
}
