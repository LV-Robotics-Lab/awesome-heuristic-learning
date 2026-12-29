import {environment,simulate} from './dynamics.js';
import {tick} from './policy.js';
import {planner} from './planner.js';
import {describe} from './program.js';
import {studio} from './scenery.js';
import {original,verified} from '../upstream.js';

const repo='Trinkle23897/learning-beyond-gradients';
const sha='7cff1ca13f6e41c63ac283e3c4ba5c10cb850b15';
const specs={
  mountain:['mountain_car','1d39de78991f5fec68d02c763c79513e2f5ea8b9073cbd2ba9819de63d8d0b5d'],
  cart:['cartpole','242a4c00ff37273031fb83c12d7cd22591c5dfddf0eea1f87b07dc523a6bd4cf']
};
const grid='4e42c75cc884da82220066c17d0224500d6f00842d8192869433678c349f94d2';
const decode=new TextDecoder();
const link=(path)=>'https://github.com/'+repo+'/blob/'+sha+'/'+path;
export async function load({view,zh,signal,restart,seekTo,sourceChanged}){
  const t=(a,b)=>zh?b:a;
  const params=new URL(location.href).searchParams;
  const panel=document.createElement('div');
  panel.className='classic';
  panel.innerHTML=`<div class="cl-controls">
    <select aria-label="${t('Environment','环境')}"></select>
    <select aria-label="${t('Policy','策略')}"></select>
    <select aria-label="${t('Holdout seed','测试种子')}"></select>
    </div>
    <div class="cl-view"><div class="cl-event" hidden></div></div>
    <div class="cl-legend"><span></span><b></b>
      <button>${t('Finish run','跑到终点')}</button></div>`;
  const [pick,version,start]=panel.querySelectorAll('select');
  const [notice,reading,force,finish]=panel.querySelectorAll('.cl-event,.cl-legend span,.cl-legend b,button');
  const viewport=panel.querySelector('.cl-view');
  const el=view.closest('.bench').querySelector('.program-size');
  for(const k of Object.keys(specs))pick.add(new Option(environment[k].name.split('-')[0],k));
  if(Object.hasOwn(specs,params.get('env')))pick.value=params.get('env');
  for(let seed=1000;seed<1050;seed++)start.add(new Option(t('Seed ','种子 ')+seed,seed));
  if(/^(10[0-4]\d)$/.test(params.get('start')))start.value=params.get('start');
  let task;
  const runs={};
  const inputs=new Map();
  const fetchPolicy=async key=>{
    const [file,digest]=specs[key],path='heuristic_learning/hl_benchmark/policies/'+file+'.py';
    if(!inputs.has(key)){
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
          if(task&&pick.value===key){task.raw=meta.raw;sourceChanged()}
        }).catch(()=>{}); // The pinned source link remains usable offline.
    }
  };
  await Promise.all([fetchPolicy('mountain'),fetchPolicy('cart'),
    verified(planner().buffer,grid)]);
  if(signal.aborted)throw signal.reason;
  view.append(panel);
  const scene=studio(viewport);
  let key,env,policy;
  let last;
  task={draw,reset(){last=null;env=simulate(key,inputs.get(key)[Number(start.value)-1000])},
    time(){return env.steps+' / '+environment[key].limit},
    tick(){return tick(env,policy)},
    readout(){
      const [x,v,a]=env.state;
      return key==='cart'?
        [[t('Cart','小车'),x.toFixed(3)+' m'],[t('Tilt','倾角'),(a*180/Math.PI).toFixed(2)+'°'],[t('Score','得分'),env.score]]:
        [[t('Position','位置'),x.toFixed(3)],[t('Velocity','速度'),v.toFixed(4)],[t('Score','得分'),env.score]];
    },
    destroy(){scene.dispose()}
  };
  function draw(){
    scene.paint(env);
    const mountain=key==='mountain';
    const names=mountain?[t('← Left','← 向左'),t('Coast','滑行'),t('Right →','向右 →')]:['← 10 N','10 N →'];
    reading.textContent=mountain?t('Goal  x ≥ 0.5','终点  x ≥ 0.5'):t('Tilt limit  ±12°','倾角限值  ±12°');
    force.textContent=env.action===null?'—':t('Push ','施力 ')+names[env.action];
    notice.hidden=!env.done;
    if(env.done&&env!==last){
      last=env;
      const ok=mountain?env.terminal:!env.terminal;
      notice.dataset.ok=ok;
      notice.textContent=ok?(mountain?t('Goal reached','到达终点'):t('Balanced','保持平衡')):t('Ended','已终止');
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
    const update=key!==undefined;
    if(key!==pick.value){
      key=pick.value;scene.select(key);
      version.replaceChildren(new Option(key==='mountain'?t('Planner','查表规划'):t('Recenter','回中规则'),'improved'),
        new Option(key==='mountain'?t('Momentum','顺势加速'):t('Balance','平衡规则'),'initial'));
      if(!update&&params.get('policy')==='initial')version.value='initial';
    }
    policy=version.value;
    Object.assign(task,runs[key],describe(key,policy,t));
    task.dt=key==='cart'?.02:.071;
    el.textContent=environment[key].name.split('-')[0];
    task.reset();
    if(update){
      const url=new URL(location.href);
      for(const [p,v] of Object.entries({env:key,policy,start:start.value}))url.searchParams.set(p,v);
      url.searchParams.delete('line');history.replaceState(null,'',url);restart();
    }
  }
  configure();
  pick.onchange=version.onchange=start.onchange=configure;
  finish.onclick=()=>{task.reset();seekTo(()=>false)};
  return task;
}
