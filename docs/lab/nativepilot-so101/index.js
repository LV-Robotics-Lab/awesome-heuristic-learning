import {view} from '../program-view/view.js?v=line2';
import {studio} from './scene.js';
import {guide,stages,policy,sim} from './guide.js';
const base='https://github.com/hu00yan/nativepilot/blob/bbeaa73ec39a6f04b05d315222262e5495fe7ced/';
const code=file=>file==='so101_new_calib.xml'?
  'https://github.com/TheRobotStudio/SO-ARM100/blob/141aea7bcac2744d92998e30268c413202a56f96/Simulation/SO101/'+file:
  base+(file===sim?'src/sim/':file===policy?'policies/':file.endsWith('.xml')?'scenes/':'include/nativepilot/')+file;
const f=(x,d=1)=>Number(x).toFixed(d);
export function mount(context){
  const {tr:t}=context;
  const trials=Array.from({length:50},(_,i)=>'<option value="'+(i+1)+'">'+t('Seed ','种子 ')+(i+1)+'</option>').join('');
  view(context,{id:'nativepilot-so101',style:new URL('./style.css',import.meta.url),link:code(policy),
    top:'<span class="np101-title">NativePilot</span><select class="np101-seed" aria-label="'+t('Scenario','场景')+'">'+trials+'<option value="0">'+t('Fixed','固定')+'</option></select>'+
      '<select class="np101-mode" aria-label="'+t('Camera','视角')+'"><option value="arm">'+t('Arm','机械臂')+'</option><option value="grip">'+t('Gripper','夹爪')+'</option><option value="top">'+t('Top','俯视')+'</option></select>',
    html:'<div class="np101-view"><canvas aria-label="'+t('SO-101 moving a cube over a divider','SO-101 抓取方块跨过隔板')+'"></canvas>'+
      '<div class="np101-top"><output class="np101-time"></output><output class="np101-stage"></output><button class="np101-home">'+t('Recenter','居中')+'</button></div>'+
      '<div class="np101-base"><output class="np101-param"></output><output class="np101-settle"></output></div></div>'+
      '<div class="np101-panel"><div class="np101-stats">'+[t('Jaw angle','夹爪角度'),t('Cube height','方块高度'),t('Peak lift','最大高度'),t('XY error','水平误差')].map((s,i)=>'<div>'+s+'<output class="np101-'+['jaw','height','peak','err'][i]+'">—</output></div>').join('')+'</div>'+
      '<div class="np101-jumps">'+[t('Lift','抬起'),t('Carry','搬运'),t('Lower','放下')].map(s=>'<button disabled>'+s+'</button>').join('')+'<label><input type="checkbox">'+t('By line','逐条播放')+'</label></div></div>',
    loading:t('Loading SO-101 and the C++ controller…','正在加载 SO-101 与 C++ 控制器…'),
    note:t('NativePilot · Lift the cube above the blue divider and release it inside the green ring. The jaw angle helps detect a missed grasp. Try seed 25 for a failed placement.',
      'NativePilot · 越过蓝色挡板，将方块放入绿圈。控制器根据夹爪角度判断抓空。种子 25 可以观察一次放置失败。'),
    traceNote:t('The C++ loop reads noisy 3D cube coordinates. The trace groups the executed branches of each 50 Hz update. Each update ends with 20 MuJoCo steps unless the evaluator stops first.',
      'C++ 控制循环读取带噪声的三维方块坐标。执行记录按每秒 50 次的控制周期显示实际分支。若未提前达标，每次更新都推进 20 个物理步。'),
    worker:new URL('./worker.js',import.meta.url),cycles:true,showInitial:true,delay:14,chunk:192,seekChunk:128,bind});
}
function bind({$,all,t,start,seekTo,signal}){
  const params=new URLSearchParams(location.search),trial=$('.np101-seed'),mode=$('.np101-mode');
  const canvas=$('.np101-view canvas'),status=$('.np101-stage'),byLine=$('.np101-jumps input');
  const jumps=[...all('.np101-jumps button')],files={},steps=stages(t),lines=guide(t);
  const put=(key,x)=>{$('.np101-'+key).textContent=x};
  let scene,current;
  if(/^(?:[0-9]|[1-4][0-9]|50)$/.test(params.get('npSeed')))trial.value=params.get('npSeed');
  trial.onchange=()=>{
    const url=new URL(location.href);
    url.searchParams.set('npSeed',trial.value);
    for(const key of ['npStep','npCue'])url.searchParams.delete(key);
    history.replaceState(history.state,'',url);start({seed:+trial.value});
  };
  const jump=i=>e=>e.pos===12+i;
  jumps.forEach((b,i)=>b.onclick=()=>seekTo(jump(i)));
  mode.onchange=()=>{if(current)scene.update(current,mode.value)};
  $('.np101-home').onclick=()=>scene?.home();
  function paint(e){
    current=e;
    for(const b of jumps)b.disabled=!e;
    if(!e){
      canvas.style.visibility='hidden';
      for(const name of ['time','stage','param','settle','jaw','height','peak','err'])put(name,'—');
      status.dataset.result='';return;
    }
    canvas.style.visibility='';
    scene.update(e,mode.value);
    const {pose,pick,stage,pos,score,v}=e;
    const obj=pose.obj;
    const err=Math.hypot(obj[0]-pick.target[0],obj[1]-pick.target[1]);
    put('time',f(pose.time,2)+' s');
    put('stage',pos===24?t('Pass','通过'):pos===25?t('Time limit','超时'):steps[stage]);
    status.dataset.result=pos===24?'pass':pos===25?'fail':'';
    put('param',f(pick.mass*1000)+' g · μ '+f(pick.friction,2));
    put('settle',t('Hold ','保持 ')+(score?.[3]||0)+' / 5');
    put('jaw',f(pose.jaw,3)+' rad');put('height',f(obj[2]*1000)+' mm');
    put('peak',e.last?f(v[0])+' mm':score?f(score[0]*1000)+' mm':'—');
    put('err',f(err*1000)+' mm');
  }
  return {
    files(info){
      Object.assign(files,info.files);
      return Object.fromEntries(Object.entries(files).map(([key,text])=>[key,{title:key,text,link:code(key)}]));
    },
    program(){return {size:'50 Hz',file:policy,lines:lines.map(([file,,,title,note],i)=>[i+1,title,note,file])}},
    sourceLine(i){return lines[i-1][1]},
    statement(i,key){
      const [,a,b]=lines[i-1];
      return files[key].split('\n').slice(a-1,b).map(x=>x.trim()).join(' ');
    },
    ready(info){scene=studio(canvas,info.scene,signal);return {seed:+trial.value}},
    byLine(){return byLine.checked},
    delay(){return byLine.checked?248:14},
    landmark(){
      const key=params.get('npCue'),k=['lift','carry','place'].indexOf(key),cycle=+params.get('npStep');
      if(k>=0)return jump(k);
      if(key==='end')return e=>e.last;
      return cycle?e=>e.cycle>=cycle&&e.cycleEnd:null;
    },
    value(e){
      const [a,b,c,d]=e.v,xyz=(n,k=1000)=>e.v.slice(0,n).map(x=>f(x*k,k===1000?1:3)).join(' ');
      if(e.pos>=9&&e.pos<=15)return xyz(3)+' mm';
      switch(e.pos){
        case 1:return f(a*1000)+' g · μ '+f(b,2);
        case 2:return xyz(2)+' mm';
        case 3:return steps[a]+' · '+f(c,3)+' rad';
        case 4:return xyz(3,1);
        case 5:return xyz(3)+' mm';
        case 6:return d+' / 5 · '+f(b*1000)+' mm';
        case 7:return xyz(2,1);
        case 8:return f(c*1000)+' mm';
        case 16:return f(a*1000)+' → '+f(b*1000)+' mm';
        case 17:return a.toExponential(3);
        case 18:return f(a,4)+' rad';
        case 19:return xyz(3,1)+' rad';
        case 20:return f(c,2)+' rad';
        case 21:return (b?t('Limited','限幅'):t('Within limits','范围内'))+' · '+f(a,3);
        case 22:return steps[a]+' · '+b;
        case 23:return f(a,2)+' s';
        default:return f(b)+' mm · '+f(d,2)+' s';
      }
    },paint
  };
}
