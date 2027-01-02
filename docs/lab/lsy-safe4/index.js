import {view} from '../program-view/view.js?v=line2';
import {prefix} from './source.js';
import {levels} from './levels.js';
import {model} from './engine.js';
import {sceneView} from './scene.js';
import {stops,guide} from './guide.js';

const fixed=(n,d=2)=>Number(n).toFixed(d);
const own='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/lsy-safe4/';
export function mount(context){
  const {tr:t}=context;
  const options=items=>Object.entries(items).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('');
  view(context,{id:'lsy-safe4',style:new URL('./style.css',import.meta.url),link:prefix+'policy.py',
    top:'<span class="lsy-title">Crazyflie</span>'+
      '<select class="lsy-plan" aria-label="'+t('Plan','方案')+'">'+options({safe4:'safe4',race6:'race6',ablate:t('safe4 · no CEM','safe4 · 关搜索')})+'</select>'+
      '<select class="lsy-seed" aria-label="'+t('Seed','种子')+'">'+options(Object.fromEntries(Object.keys(levels.starts).map(n=>[n,'#'+n])))+'</select>',
    html:'<div class="lsy-viewport"><canvas aria-label="'+t('Crazyflie gate race','Crazyflie 穿门赛')+'"></canvas>'+
      '<div class="lsy-camera"><output class="lsy-time"></output>'+
      '<select class="lsy-mode" aria-label="'+t('View','视角')+'">'+options({follow:t('Chase','跟飞'),course:t('Course','赛道'),fpv:t('Onboard','机载'),detail:t('Close-up','特写')})+'</select>'+
      '<button class="lsy-home">'+t('Recenter','居中')+'</button></div>'+
      '<div class="lsy-hud"><output class="lsy-result"></output><output class="lsy-speed"></output></div></div>'+
      '<div class="lsy-data"><div class="lsy-row"><div class="lsy-order">'+model.order.map(n=>'<b>'+(n+1)+'</b>').join('<i>›</i>')+'</div>'+
      '<output class="lsy-shift"></output><button class="lsy-jump">'+t('Next change','下次更新')+' ↦</button></div>'+
      '<div class="lsy-row"><label class="lsy-path"><input type="checkbox" checked>'+t('Plan','计划')+'</label>'+
      '<span class="lsy-old">'+t('Before','更新前')+'</span><span class="lsy-actual">'+t('Flown','实际')+'</span>'+
      '<label class="lsy-line"><input type="checkbox">'+t('By line','逐条播放')+'</label></div></div>',
    loading:t('Loading the race policy and aircraft…','正在载入竞速策略和飞机…'),
    cycles:true,showInitial:true,delay:12,chunk:120,seekChunk:88,worker:new URL('./worker.js',import.meta.url),
    traceNote:t('The policy runs in Python. Search uses a NumPy port of refine.py. Counts cover instrumented function calls between stops. The final three lines run the browser physics.',
      '策略执行 Python 源码。搜索以 NumPy 移植 refine.py。次数为相邻停点之间已插桩函数的实际调用。最后三行执行浏览器物理仿真。'),
    bind});
}
function bind({$,t,signal,start,note,fail,forwardTo,seekTo}){
  const params=new URLSearchParams(location.search),tick=Number(params.get('lsyTick')),cue=params.get('lsyCue');
  const plan=$('.lsy-plan'),seed=$('.lsy-seed'),mode=$('.lsy-mode'),line=$('.lsy-line input'),path=$('.lsy-path input');
  const canvas=$('.lsy-viewport canvas'),gates=[...$('.lsy-order').querySelectorAll('b')];
  const jump=$('.lsy-jump'),shift=$('.lsy-shift'),result=$('.lsy-result'),clock=$('.lsy-time'),speed=$('.lsy-speed');
  const names=guide(t);
  let files,scene,latest;
  const pick=(el,v)=>{if([...el.options].some(o=>o.value===v))el.value=v};
  pick(plan,params.get('lsyPlan'));seed.value='4001';pick(seed,params.get('lsySeed'));
  const config=()=>({seed:+seed.value,plan:plan.value});
  const change=e=>e.changed&&stops[e.pos-1]===116;
  const status=s=>{
    const outcome=s.disabled;
    const msg=outcome==='finish'?t('Finish','完赛'):outcome==='bounds'?t('Out','越界'):
      outcome?t('Hit '+outcome,'撞'+outcome.replace('gate ','门 ').replace('pole ','柱 ')):t('Gates','穿门');
    return msg+' · '+s.count+'/5';
  };
  function draw(){
    if(!latest)return;
    const {snapshot:s,changes,changed}=latest;
    if(scene){scene.update(latest,mode.value,path.checked);canvas.style.visibility=''}
    clock.textContent=fixed((s.tick-(s.disabled==='finish'?1:0))/50)+' s';
    speed.textContent=fixed(Math.hypot(...s.vel))+' m/s';
    result.textContent=status(s);result.dataset.kind=s.disabled==='finish'?'ok':s.disabled?'hit':'';
    gates.forEach((el,i)=>el.className=i<s.count?'past':i===s.count?'target':'');
    const text=changes.map(c=>(c.k==='gates'?t('Gate ','门 '):t('Pole ','柱 '))+(c.i+1)+' Δ '+fixed(c.offset*100,1)+' cm');
    shift.textContent=text.length?text.join(' · '):t('Altitude ','高度 ')+fixed(s.pose[2])+' m';
    shift.title=shift.textContent;
    $('.lsy-old').classList.toggle('lit',changed&&path.checked);
    $('.lsy-path').classList.toggle('lit',path.checked);
    jump.disabled=false;
    jump.textContent=(latest.last?t('First change','首次更新'):t('Next change','下次更新'))+' ↦';
    $('.lsy-home').disabled=mode.value==='fpv';
  }
  jump.onclick=()=>{if(latest?.last)seekTo(change);else forwardTo(change)};
  mode.onchange=path.onchange=draw;
  $('.lsy-home').onclick=()=>scene?.home();
  plan.onchange=seed.onchange=()=>{
    const url=new URL(location.href);
    for(const k of ['lsyTick','lsyCue'])url.searchParams.delete(k);
    url.searchParams.set('lsySeed',seed.value);url.searchParams.set('lsyPlan',plan.value);
    history.replaceState(history.state,'',url);start(config());
  };
  return {
    files(info){
      files=info.files;
      return Object.fromEntries(Object.entries(files).map(([k,text])=>[k,{text,title:k,
        link:(['engine.js','controller.py'].includes(k)?own:prefix)+k}]));
    },
    program(){return {file:'policy.py',size:'50 Hz',lines:names.map(([title,desc],i)=>[i+1,title,desc,i<12?'policy.py':'engine.js'])}},
    sourceLine(i){return stops[i-1]},
    statement(i,key){return files[key].split('\n')[stops[i-1]-1].trim()},
    ready(){
      sceneView(canvas,signal).then(s=>{scene=s;draw()}).catch(e=>{if(!signal.aborted)fail(e.message)});
      return config();
    },
    byLine(){return line.checked},
    delay(){return line.checked?360:latest?.changed&&latest.cycleEnd?340:12},
    landmark(){return cue==='change'?change:cue==='impact'?e=>e.last:tick>0?e=>e.cycleEnd&&e.cycle>=tick:null},
    value(e){
      const v=e.v;
      switch(stops[e.pos-1]){
        case 109:return v+t(' passes',' 次穿门');
        case 166:return v?t('Changed','有变化'):t('Same','未变');
        case 198:return t('Cost ','代价 ')+fixed(v,3);
        case 205:case 121:return fixed(v,3)+' s';
        case 116:case 130:return v.map(x=>fixed(x)).join(' ')+' m';
        case 129:return fixed(100*v,1)+' cm';
        case 152:return fixed(v*1000,1)+' ms';
        case 268:return fixed(v,4)+'×';
        case 312:case 70:return fixed(v,3)+' N';
        case 314:return v.map(x=>fixed(x,2)).join(' ')+' rad/s';
        case 73:return Math.round(v)+' rpm';
        case 75:return status(e.snapshot);
      }
    },
    paint(e,c){
      latest=e;
      if(e){draw();return}
      clock.textContent=speed.textContent=shift.textContent=result.textContent='';
      jump.disabled=true;canvas.style.visibility='hidden';
      note(c?.plan==='ablate'?t('Comparison · safe4 retains its initial search and gate updates. Only in-flight search is off. Try seed 4001 with and without it.',
        '对照 · safe4 保留初始搜索和门框更新，仅关闭飞行中的搜索。试试种子 4001，对比开关前后的结果。'):
        t('Crazyflie · New measurements arrive within 70 cm. Jump to a map change to compare the planned paths before pole avoidance. The onboard view is for viewing only.',
        'Crazyflie · 距离进入 70 厘米时获得新测量。跳到地图更新处对比绕柱修正前的新旧路线。机载视角仅供观看。'));
    }
  };
}
