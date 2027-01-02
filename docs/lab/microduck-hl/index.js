import {mountFrame,view} from '../program-view/view.js?v=line2';
import {download,validate,link,home,size} from './archive.js';
import {scene} from './scene.js';
import {guide,engine} from './guide.js';

const fmt=(x,k=2)=>Number(x).toFixed(k);
export function mount(context){
  const {panel,signal,tr:t}=context;
  const spec={id:'microduck-hl',style:new URL('./style.css',import.meta.url),link:home,
    top:'<span class="mhl-title">Microduck HL</span><select class="mh-run" aria-label="'+t('Archived start','归档开局')+'"></select>'+
      '<select class="mh-push" aria-label="'+t('Side push','侧向推力')+'"><option value="0">'+t('No push','无推力')+'</option>'+
      '<option value="0.9">'+t('Push left','向左推')+'</option><option value="-0.9">'+t('Push right','向右推')+'</option></select>',
    html:'<div class="mh-track"><canvas aria-label="Microduck HD1910"></canvas>'+
      '<output class="mh-time"></output><output class="mh-grade"></output><select class="mh-eye" aria-label="'+t('Camera','视角')+'">'+
      '<option value="track">'+t('Follow','跟随')+'</option><option value="side">'+t('Side','侧面')+'</option>'+
      '<option value="feet">'+t('Feet','双脚')+'</option></select><output class="mh-archive"></output></div>'+
      '<div class="mh-data"><div class="mh-stats">'+[t('Forward','前进距离'),t('Tilt','倾斜'),t('Left foot','左脚受力'),t('Right foot','右脚受力')].map((x,i)=>'<div>'+x+'<output class="mh-stat'+i+'"></output></div>').join('')+
      '</div><div class="mh-bars"><small>'+t('Targets','目标角')+'</small>'+Array.from({length:14},(_,k)=>'<i class="mh-joint mh-j'+k+'"><b></b></i>').join('')+
      '<output class="mh-knee"></output></div></div>',
    note:t('Microduck · The walking gains use ONNX demonstrations. This browser runs the C policy at 50 Hz and MuJoCo at 200 Hz.',
      'Microduck · 行走反馈使用过 ONNX 示范。浏览器以 50 Hz 运行 C 策略，以 200 Hz 运行 MuJoCo。'),
    loading:t('Loading the robot and controller…','载入机器人与控制器…'),cycles:true,showInitial:true,delay:27,cyclesPerFrame:2,chunk:360,seekChunk:208,
    traceNote:t('Each cycle groups measured C function entries by their actual caller. The four motor substeps are counted together. Assessment runs once after the last contact check.',
      '每轮按实际调用者汇总 C 函数进入次数，四个电机子步合并计数。最后一次接触检测后再评估整段。'),
    worker:new URL('./worker.js',import.meta.url),bind};
  mountFrame(context,spec);
  const waiting=panel.querySelector('.rv-wait');
  panel.querySelector('.blurb').textContent=spec.note;
  for(const el of panel.querySelectorAll('.bench button,.bench input,.bench select'))el.disabled=true;
  waiting.innerHTML='<span></span><a href="'+link+'" target="_blank" rel="noopener">constants.bin · 29.28 MiB ↗</a>'+
    '<div><button class="mh-again" hidden>'+t('Retry','重试')+'</button><button class="mh-local">'+t('Load local copy','载入本地文件')+'</button></div><input hidden type="file" accept=".bin">';
  const retry=waiting.querySelector('.mh-again'),input=waiting.querySelector('input');
  let current;
  async function load(file){
    current?.abort();current=new AbortController();
    const active=AbortSignal.any([current.signal,signal]);
    retry.hidden=true;
    const status=waiting.querySelector('span');
    status.textContent=t('Checking the controller parameters…','核验控制器参数…');
    let bytes;
    try{
      if(file&&file.size!==size)throw Error('length');
      bytes=file?await validate(new Uint8Array(await file.arrayBuffer())):await download(active);
    }catch{
      if(active.aborted)return;
      status.textContent=t('Could not verify the file. Retry or open the original constants.bin.','文件核验失败。请重试或载入原始 constants.bin。');
      retry.hidden=false;return;
    }
    if(active.aborted)return;
    const menu=panel.querySelector('select.mhl-title');
    const checks=panel.querySelector('#run-checks'),toggle=panel.querySelector('.check-toggle');
    view(context,{...spec,boot:{bytes}});
    if(menu)panel.querySelector('.mhl-title').replaceWith(menu);
    if(checks){panel.querySelector('.check-toggle').replaceWith(toggle);panel.querySelector('.lab-note').after(checks)}
  }
  waiting.querySelector('.mh-local').onclick=()=>input.click();
  input.onchange=()=>{if(input.files.length)load(input.files[0]);input.value=''};
  retry.onclick=()=>load();load();
}

function bind({$,t,signal,start,note,fail}){
  const params=new URLSearchParams(location.search),run=$('.mh-run'),push=$('.mh-push');
  const order=guide(t),bars=Array.from({length:14},(_,i)=>$('.mh-j'+i));
  const joints=[t('Hip yaw','髋偏航'),t('Hip roll','髋侧倾'),t('Hip pitch','髋俯仰'),t('Knee','膝'),t('Ankle','踝')];
  const labels=[...joints.map(x=>t('Left ','左')+x),t('Neck pitch','颈俯仰'),t('Head pitch','头俯仰'),t('Head yaw','头偏航'),t('Head roll','头侧倾'),...joints.map(x=>t('Right ','右')+x)];
  const mark=ok=>ok?t('Pass','通过'):t('Fail','失败');
  const reasons={heading:'航向',lateral:'横移',fall:'跌倒',distance:'距离',brake:'制动',support:'支撑',slide:'滑移',solver:'求解器',both_feet:'双脚着地',start:'起步',steps:'步数',settle:'站稳',limit:'关节限位',truncated:'提前结束',no_lift:'未抬脚'};
  const reason=a=>a.map(k=>t(k.replaceAll('_',' '),reasons[k]||k)).join(' / ');
  let cases,files,draw,latest;
  const config=()=>({id:run.value,push:+push.value});
  run.onchange=push.onchange=()=>{
    const url=new URL(location.href);
    url.searchParams.set('mhCase',run.value);url.searchParams.delete('mhTick');
    history.replaceState(history.state,'',url);start(config());
  };
  return {
    files(info){
      files=info.files;
      return Object.fromEntries(Object.entries(files).map(([key,text])=>[key,{title:key.split('/').at(-1),text,link:home.replace('/tree/','/blob/')+'/'+key}]));
    },
    program(){
      return {size:'50 Hz · C',file:engine,lines:order.map(([key,n,label,desc],i)=>[i+1,label,desc,key])};
    },
    statement(i,key){return files[key].split('\n')[order[i-1][1]-1].trim()},
    sourceLine(i){return order[i-1][1]},
    ready(info){
      cases=info.cases;
      for(const [id,c] of Object.entries(cases)){
        const label=c.task==='short'?t('7 s','7 秒'):'10 m';
        run.add(new Option(id+' · '+label+' · '+fmt(c.vx)+' m/s',id));
      }
      run.value=Object.hasOwn(cases,params.get('mhCase'))?params.get('mhCase'):'r000000';
      scene(info,$('.mh-track canvas'),$('.mh-eye'),signal).then(f=>{draw=f;if(latest)draw?.(...latest)}).catch(e=>{if(!signal.aborted)fail(e.message)});
      return config();
    },
    landmark(){const tick=Number(params.get('mhTick'));return tick>0?e=>e.cycleEnd&&e.cycle>=tick:null},
    value(e){
      switch(e.pos){
        case 1:return fmt(e.gyro,3)+' rad/s';
        case 2:return fmt(e.vx)+' m/s';
        case 3:return e.regions.map(([walk,i,n])=>(walk?t('Walk','行走'):t('Hold','保持'))+' #'+i+' / '+n).join(' · ');
        case 4:return t('L knee ','左膝 ')+fmt(e.snapshot.raw[3],4);
        case 5:return fmt(e.peak,4)+' rad';
        case 6:return e.friction.map(x=>fmt(x)).join(' / ');
        case 7:return e.nsteps+' × 5 ms · '+fmt(e.snapshot.x,3)+' m';
        case 8:return e.snapshot.feet.map(x=>fmt(x,1)).join(' / ')+' N';
        case 9:return mark(e.score.success)+' · '+fmt(e.score.ticks*.02)+' s';
      }
    },
    paint(e,c){
      const trial=cases[c.id],s=e?.snapshot;
      const grade=$('.mh-grade');
      const ref=t('Archive','作者档案')+' · '+mark(trial.passed)+' · '+fmt(trial.ticks*.02)+' s';
      $('.mh-archive').textContent=c.push?t('Extra push · 0.9 N for 100 ms','额外推力 · 0.9 N 持续 100 毫秒'):ref;
      const base=trial.mass+' g · '+trial.ms+' ms · '+t('Feedback fitted from ONNX examples. Drag to orbit.','反馈曾用 ONNX 示范拟合。可拖动旋转视角。');
      const detail=c.id==='r004852'&&!c.push?t(' The archived run fell at 4.82 s. Contact dynamics can diverge across builds.',' 作者档案在 4.82 秒跌倒。跨平台的接触动力学可能出现差异。'):'';
      if(!s){
        latest=null;$('.mh-track canvas').style.visibility='hidden';
        $('.mh-time').textContent='';grade.textContent='';$('.mh-knee').textContent='';
        for(let i=0;i<4;i++)$('.mh-stat'+i).textContent='—';
        for(const bar of bars)bar.firstChild.style.height='0';
        note(base+detail);return;
      }
      $('.mh-track canvas').style.visibility='';
      latest=[s,e.force];draw?.(...latest);
      $('.mh-time').textContent=fmt(s.tick*.02)+' s';
      grade.dataset.state=e.score?e.score.success?'pass':'fail':'';
      grade.textContent=e.score?mark(e.score.success)+' · '+(e.score.success?e.score.steps+t(' switches',' 次换脚'):reason([...e.score.hard,...e.score.errors])):
        e.force?fmt(e.force,1)+' N':t('Command ','指令 ')+fmt(e.vx)+' m/s';
      $('.mh-stat0').textContent=fmt(s.x,3)+' m';
      $('.mh-stat1').textContent=fmt(s.tilt,1)+'°';
      for(let i=0;i<2;i++)$('.mh-stat'+(i+2)).textContent=fmt(s.feet[i],1)+' N';
      bars.forEach((bar,k)=>{
        const angle=s.targets?.[k]||0;
        bar.firstChild.style.height=Math.min(50,Math.abs(angle)*30)+'%';
        bar.firstChild.style.bottom=angle>=0?'50%':'auto';bar.firstChild.style.top=angle<0?'50%':'auto';
        bar.title=labels[k]+' · '+fmt(angle,3)+' rad';
      });
      $('.mh-knee').textContent=t('L knee ','左膝 ')+(s.targets?fmt(s.targets[3])+' rad':'—');
      if(e.score)note(t('Browser ','浏览器 ')+mark(e.score.success)+' · '+fmt(s.tick*.02)+' s · '+t('Peak drift ','横移峰值 ')+fmt(e.score.peak*100,1)+' cm · '+t('Slip ','滑移 ')+fmt(e.score.slip*100,1)+' cm.'+detail);
      else note(base+detail);
    }
  };
}
