import {mapNames,maps,options} from './layout.js';
import {modes} from './setup.mjs';
import {tag} from '../program-view/view.js?v=survey4';
const bounded=(n,low,max,dflt)=>n!=null&&String(n).trim()&&Number.isFinite(+n)?Math.min(max,Math.max(low,+n)):dflt;
export const integer=(x,max=999999,d=0)=>Math.round(bounded(x,0,max,d));
const half=(n,lo,hi,d)=>Math.round(2*bounded(n,lo,hi,d))*.5;
const scene=mode=>mode==='tracking'?'track':mode.startsWith('dynamic')?'moving':mode.startsWith('static')?'static':'explore';
const getMode=(task,lidar)=>task==='track'?'tracking':(task==='moving'?'dynamic_':task==='static'?'static_':'')+lidar;
const air=['airTask','flight','airSeed','navMap','navSpeed','navCount','navPatrol','navAt','navOp','navCam','navHint','navCue','navPreset','calls','view','line'];
export function initial(params){
  let mode=params.get('airTask');
  if(!modes.includes(mode))mode=modes[0];
  const task=scene(mode),layout=maps(task);
  const map=layout.includes(params.get('navMap'))?params.get('navMap'):layout[0];
  const model=params.get('flight')==='compact'?'compact':'perf';
  return {mode,model,map,
    seed:integer(params.get('airSeed'),999999,task==='explore'?104000:task==='track'?7:42),
    speed:half(params.get('navSpeed'),1,6,task==='track'?3:4),
    count:integer(params.get('navCount'),24,8),patrol:half(params.get('navPatrol'),.5,4,2.5)};
}
export function urlFor(input,extra={},camera='chase',show=true){
  const url=new URL(location.href);
  for(const k of air)url.searchParams.delete(k);
  const task=scene(input.mode);
  const q={airTask:input.mode,flight:input.model,airSeed:input.seed,navMap:input.map};
  if(task!=='explore'&&input.speed!==(task==='track'?3:4))q.navSpeed=input.speed;
  if(task==='moving'){
    if(input.count!==8)q.navCount=input.count;
    if(input.patrol!==2.5)q.navPatrol=input.patrol;
  }
  if(camera!=='chase')q.navCam=camera;
  if(!show)q.navHint=0;
  for(const [k,v] of Object.entries({...q,...extra}))if(v!=null)url.searchParams.set(k,v);
  return url;
}
export const source=({mode,model})=>(mode==='tracking'?'target_tracking/hl_tracking':
  mode.startsWith('static')?'obstacle_avoidance/hl_'+mode.slice(7):
  mode.startsWith('dynamic')?'dynamic_oa/hl_dyn_'+mode.slice(8):'autonomous_exploration/hl_exp_'+mode)+'_'+model+'.hpp';
export function settings(panel,t,open,restart){
  const $=s=>panel.querySelector('.na-'+s);
  const task=$('task'),sensor=$('sensor'),model=$('model'),form=$('form'),field=$('map');
  const names=mapNames(t),cue=$('cue'),seed=$('seed'),speed=$('max'),count=$('count'),patrol=$('patrol');
  let saved;
  function preset(label,opts){
    const b=tag($('presets'),'button','',label);
    b.onclick=()=>restart({...saved,...opts},true);
  }
  function apply(input){
    saved=input;
    const k=scene(input.mode),track=k==='track',moving=k==='moving',ex=k==='explore';
    task.value=k;sensor.hidden=track;
    sensor.value=input.mode.endsWith('depth')?'depth':'lidar';
    model.value=input.model;
    const mapsHere=maps(k);
    field.innerHTML=options(mapsHere.map(m=>[m,names[m]]));
    $('setup').textContent=names[input.map]+' · #'+input.seed;
    $('pace').hidden=ex;$('n').hidden=$('motion').hidden=!moving;
    $('pace').firstChild.textContent=track?t('Target · m/s','目标机 · m/s'):t('Speed limit · m/s','限速 · m/s');
    $('cam').querySelector('[value="other"]').hidden=!track;
    if(!track&&$('cam').value==='other')$('cam').value='chase';
    $('presets').replaceChildren();
    const fresh=initial(new URLSearchParams({airTask:input.mode,flight:input.model}));
    preset(t('Standard','默认场地'),fresh);
    let list,help;
    if(moving){
      const paired={map:'open',seed:40,speed:6,count:24,patrol:4};
      preset(t('Busy crossing','密集交叉'),{...paired,seed:34});
      preset(t('LiDAR vs depth','雷达与深度'),paired);
      list=[['winner',t('Best path','最佳路径')],['score',t('First path','首条候选')],['sweep',t('Check crossing','检查交叉')]];
      help=t('The same 24 columns cross the open map in both sensor runs on seed 40. Switch from LiDAR to depth and compare the last two metres.',
        '“雷达与深度”使用 40 号种子和相同的 24 根移动柱。切换传感器，观察最后两米。');
    }else if(ex){
      preset(t('Rooms · depth','房间 · 深度'),{map:'rooms',mode:'depth',seed:104000});
      preset(t('Hall · LiDAR','大厅 · 雷达'),{map:'pillar_hall',mode:'lidar',seed:104000});
      list=[['aim',t('New waypoint','新航点')],['rays',t('Next scan','下次扫描')],['threshold',t('Coverage','覆盖率')]];
      help=t('Try Rooms with depth. Keep the seed fixed, then switch between Compact and Perf. The time limit depends on the map.',
        '用深度相机探索房间。固定种子，切换 Compact 和 Perf 比较覆盖率。各地图有单独的时间上限。');
    }else if(track){
      preset(t('Wall course','穿墙阵'),{map:'walls',seed:7,speed:3});
      preset(t('Through trees','穿林'),{map:'forest',seed:7,speed:3});
      list=[['missing',t('Lost update','未收到更新')],['blocked',t('Occlusion','目标遮挡')],['correction',t('New update','收到更新')]];
      help=t('The gold target has its own flight controller. Scoring uses visible frames over 20 seconds. Try pausing on a missed update.',
        '金色目标机也由独立的飞控驱动。评测器统计 20 秒内可见帧占比。可以跳到未收到更新的那一拍。');
    }else{
      preset(t('Forest','穿林'),{map:'forest',seed:42,speed:4});
      preset(t('Maze','迷宫'),{map:'maze',seed:42,speed:4});
      list=[['route',t('Replan','重新规划')],['lead',t('Look ahead','前瞻')],['accel',t('Acceleration','加速度')]];
      help=t('The controller starts with an empty map. Terrain is sampled from the simulated vehicle. The first forest run fetches the tree point cloud.',
        '飞控从空地图出发，逐次观测地形。首次进入林地时会加载树木点云。');
    }
    form.querySelector('p').textContent=help;
    cue.innerHTML=options([['',t('Jump to…','跳到…')],...list,['mix',t('Motor command','电机指令')],['plant',t('Physics step','物理步')]]);
  }
  $('setup').onclick=()=>{
    field.value=saved.map;seed.value=saved.seed;speed.value=saved.speed;count.value=saved.count;patrol.value=saved.patrol;
    open('form');
  };
  form.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    restart({...saved,map:field.value,seed:+seed.value,speed:+speed.value,count:+count.value,patrol:+patrol.value},true);
  };
  task.onchange=()=>restart(initial(new URLSearchParams({airTask:getMode(task.value,sensor.value),flight:model.value})),true);
  sensor.onchange=()=>restart({...saved,mode:getMode(task.value,sensor.value)},true);
  model.onchange=()=>restart({...saved,model:model.value},true);
  return {apply};
}
