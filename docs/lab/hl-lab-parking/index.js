import {mountFrame,view} from '../program-view/view.js?v=line2';
import {download,validate,link,home,size} from './archive.js?v=plain1';
import {scene} from './scene.js';
import {explain,stops} from './guide.js';
import {starts} from './starts.js';

const fmt=(n,k=2)=>Number(n).toFixed(k).replace(/^-0\.0+$/,'0.00'),deg=x=>fmt(x*180/Math.PI,1)+'°',pct=x=>Math.round(x*100)+'%';
function controls(t){
  return '<span class="parking-title">Chrono</span>'+
    '<select class="pk-run" aria-label="'+t('Starting pose','初始车位')+'"></select>'+
    '<select class="pk-round" aria-label="'+t('Policy','控制器')+'">'+
    '<option value="first">'+t('Round 1','第一版')+'</option><option value="final">'+t('Round 2','第二版')+'</option></select>';
}
export function mount(context){
  const {panel,signal,tr:t}=context;
  const spec={id:'hl-lab-parking',style:new URL('./style.css',import.meta.url),link:home,top:controls(t),
    html:'<div class="pk-road"><canvas aria-label="'+t('Sedan and two parked cars. Drag to orbit.','轿车和两个停放车辆，可拖动旋转。')+'"></canvas>'+
      '<output class="pk-time"></output><output class="pk-result"></output>'+
      '<select class="pk-cam" aria-label="'+t('Camera','视角')+'"><option value="car">'+t('Follow','跟随')+'</option>'+
      '<option value="above">'+t('Overhead','俯视')+'</option><option value="wheel">'+t('Right tire','右前轮')+'</option></select></div>'+
      '<div class="pk-board">'+
      [t('Speed','车速'),t('Front L / R','左 / 右前轮'),t('Gap','间距'),t('Hold','停稳')].map((s,i)=>'<div><label>'+s+'</label><output class="pk-v'+i+'">—</output></div>').join('')+
      '</div><div class="pk-input"><label>'+t('Start yaw','起始航向')+
      ' <input type="range" min="-10" max="10" step="1" value="0"><output></output></label><button class="pk-origin">'+t('Original pose','原始位姿')+'</button></div>',
    note:t('Chrono Sedan · Drag to orbit. Compare both controllers on the same start or change the initial heading.','Chrono 轿车 · 拖动旋转视角。对比相同开局的两版控制器，或改变起始航向。'),
    loading:t('Starting Chrono and Python…','启动 Chrono 和 Python…'),cycles:true,showInitial:true,delay:68,chunk:109,seekChunk:80,
    traceNote:t('Each cycle groups one real policy call, its suspended generator and the physics loop. Counts include repeated helper calls and 2 ms substeps.',
      '每轮列出实际策略调用、生成器暂停位置与物理循环。计数包含重复辅助函数和 2 毫秒物理子步。'),
    worker:new URL('./worker.js',import.meta.url),bind};
  // Keep the outer Drive picker usable during a network stall and local retry.
  mountFrame(context,spec);
  const waiting=panel.querySelector('.rv-wait');
  panel.querySelector('.blurb').textContent=spec.note;
  for(const el of panel.querySelectorAll('.bench button,.bench input,.bench select'))el.disabled=true;
  waiting.innerHTML='<span></span><a href="'+link+'" target="_blank" rel="noopener">'+t('Source ZIP','原始压缩包')+' · 11.52 MiB ↗</a>'+
    '<div><button class="pk-again" hidden>'+t('Retry','重试')+'</button><button class="pk-local">'+t('Use saved ZIP','打开已保存的 ZIP')+'</button></div><input hidden type="file" accept=".zip">';
  const retry=waiting.querySelector('.pk-again'),input=waiting.querySelector('input');
  let current;
  async function load(file){
    current?.abort();current=new AbortController();
    const active=AbortSignal.any([current.signal,signal]);
    retry.hidden=true;
    const status=waiting.querySelector('span');
    status.textContent=t('Verifying the author’s parking session…','正在核验作者的停车实验…');
    let bytes;
    try{
      if(file&&file.size!==size)throw Error('length');
      bytes=file?await validate(new Uint8Array(await file.arrayBuffer())):await download(active);
    }catch{
      if(active.aborted)return;
      status.textContent=t('Could not verify the download. Retry or open the linked ZIP locally.','下载核验失败，请重试或手动打开链接中的 ZIP 文件。');
      retry.hidden=false;return;
    }
    if(active.aborted)return;
    const menu=panel.querySelector('select.parking-title');
    const checks=panel.querySelector('#run-checks'),toggle=panel.querySelector('.check-toggle');
    view(context,{...spec,boot:{bytes}});
    if(menu)panel.querySelector('.parking-title').replaceWith(menu);
    if(checks){panel.querySelector('.check-toggle').replaceWith(toggle);panel.querySelector('.lab-note').after(checks)}
  }
  waiting.querySelector('.pk-local').onclick=()=>input.click();
  input.onchange=()=>{if(input.files.length)load(input.files[0]);input.value=''};
  retry.onclick=()=>load();load();
}
function bind({$,t,signal,start,note,fail}){
  const run=$('.pk-run'),round=$('.pk-round'),cam=$('.pk-cam'),heading=$('.pk-input input'),angle=$('.pk-input output');
  const labels={standard:t('Normal','常规'),wide:t('Wide','扩展'),edge:t('Edge','边界'),extreme:t('Extreme','极限')};
  const status={running:t('Driving','行驶'),success:t('Parked','停稳'),collision:t('Collision','碰撞'),timeout:t('Timeout','超时'),overspeed:t('Overspeed','超速'),error:t('Error','出错')};
  const params=new URLSearchParams(location.search);
  for(const [k,v] of Object.entries(starts))run.add(new Option(labels[v.suite]+' · '+k,k));
  run.value=Object.hasOwn(starts,params.get('parkRun'))?params.get('parkRun'):'70000';
  round.value=['first','1'].includes(params.get('parkRound'))?'first':'final';
  let display,saved,currentEvent,files,order,loaded=false;
  function syncHeading(){
    const start=starts[run.value].pose[3]*180/Math.PI;
    const delta=+heading.value;
    angle.textContent=fmt(start+delta,1)+'°';
    $('.pk-origin').disabled=!delta;
  }
  heading.value=Math.min(10,Math.max(-10,Number(params.get('parkHeading'))||0));syncHeading();
  function config(){
    const pose=starts[run.value].pose.slice();
    pose[3]+=+heading.value*Math.PI/180;
    return {pose,version:round.value,id:run.value};
  }
  function restart(){
    syncHeading();
    if(!loaded)return;
    const url=new URL(location.href);
    url.searchParams.set('parkRun',run.value);url.searchParams.set('parkRound',round.value);
    url.searchParams.delete('parkTick');
    if(+heading.value)url.searchParams.set('parkHeading',heading.value);
    else url.searchParams.delete('parkHeading');
    history.replaceState(history.state,'',url);
    start(config());
  }
  run.onchange=()=>{heading.value=0;restart()};
  round.onchange=restart;heading.oninput=syncHeading;heading.onchange=restart;
  $('.pk-origin').onclick=()=>{heading.value=0;restart()};
  scene($('.pk-road canvas'),cam,signal).then(f=>{display=f;if(saved&&display)display(...saved)}).catch(e=>{if(!signal.aborted)fail(e.message)});
  const defaultNote=c=>t('Chrono Sedan · ','Chrono 轿车 · ')+fmt(c.pose[0])+' m × 2.50 m · '+t('Select the right tire to inspect the steering. Both rounds use the same V3 evaluator.','切到右前轮查看转向。两版共用 V3 评测器。');
  cam.addEventListener('change',()=>{if(currentEvent)resultLabel(currentEvent)},{signal});
  function resultLabel(e){
    const s=e.snapshot,result=$('.pk-result');
    result.dataset.state=e.failure?'error':s.status;
    result.textContent=e.failure||(e.quality?status[s.status]+' · '+fmt(e.quality.score):deg(s.state[2])+' · '+t('Shifts ','换挡 ')+s.shifts);
    if(cam.value==='wheel'&&s.status==='running')result.textContent=fmt(s.bodies[26],1)+' rad/s · '+fmt(s.bodies[28],0)+' N';
  }
  return {
    files(info){
      files=info.files;
      const names={first:'1 · candidate.py',final:'2 · combined.py',engine:'vehicle.py',judge:'parking.py',packed1:'1 · policy.py',packed2:'2 · policy.py'};
      return Object.fromEntries(Object.entries(files).map(([key,text])=>[key,{title:names[key],text,link,archive:true}]));
    },
    program(c){
      order=stops(c.version);
      return {size:c.version==='first'?'3,557 B':'6,641 B',file:c.version,lines:order.map((n,i)=>
        [i+1,...explain(t,n),i>=order.length-6?'judge':c.version])};
    },
    statement(i,key){return files[key].split('\n')[order[i-1]-1].trim()},
    sourceLine(i){return order[i-1]},
    ready(){loaded=true;return config()},
    landmark(){const tick=Number(params.get('parkTick'));return tick>0?e=>e.cycleEnd&&e.cycle>=tick:null},
    value(e){
      const s=e.snapshot;
      if(e.action)return e.action.map((x,i)=>i<3?fmt(x):x).join('  ');
      if(e.chain||e.failure)return e.chain||e.failure;
      if(e.steps)return e.steps+' × 2 ms';
      if(e.checks)return e.checks+' ×  ·  '+fmt(s.gap*100,1)+' cm';
      if(e.quality)return status[s.status]+' · '+fmt(e.quality.score)+' / 100';
      if(e.n===231)return (s.gear>0?'D':'R')+'  '+fmt(s.steer)+'  '+pct(s.gas)+'  '+pct(s.brake);
      if(e.n===252)return deg(s.state[4]);
      if(e.n===277)return s.hold+' / 5';
      return fmt(s.state[0])+', '+fmt(s.state[1])+' m  '+deg(s.state[2])+'  '+fmt(s.state[3])+' m/s';
    },
    reject(why){
      if(!/Start clear|Start too close|settling/.test(why))return false;
      $('.pk-result').textContent=t('Blocked start · reset pose','开局重叠，请还原位姿');return true;
    },
    paint(e,c){
      currentEvent=e;
      if(!e){
        saved=null;
        if(c){
          $('.pk-result').textContent=t('Settling…','悬架稳定中…');
          $('.pk-result').dataset.state='';
          $('.pk-road canvas').setAttribute('aria-hidden','true');
          $('.pk-time').textContent='';
          for(let i=0;i<4;i++)$('.pk-v'+i).textContent='—';
          note(defaultNote(c));
        }
        return;
      }
      const s=e.snapshot;
      saved=[s,c];display?.(s,c);
      $('.pk-time').textContent=fmt(s.step/10,1)+' s · '+(s.gear>0?'D':'R');
      $('.pk-v0').textContent=fmt(s.state[3])+' m/s';
      $('.pk-v1').textContent=deg(s.bodies[14])+' / '+deg(s.bodies[25]);
      $('.pk-v2').textContent=fmt(100*s.gap,1)+' cm';
      $('.pk-v3').textContent=s.hold+' / 5';
      $('.pk-road canvas').removeAttribute('aria-hidden');
      resultLabel(e);
      const base=starts[c.id];
      if(e.quality&&c.version==='final'&&c.pose[3]===base.pose[3]){
        note(t('V3 · Browser ','V3 · 浏览器 ')+fmt(e.quality.score)+' / '+fmt(s.step/10,1)+' s'+
          t(' · Author’s native run ',' · 作者原生记录 ')+fmt(base.nativeScore)+' / '+fmt(base.nativeTicks/10,1)+' s'+
          t('. The two Chrono builds can diverge.','。不同 Chrono 构建的数值可能有差异。'));
      }else note(defaultNote(c));
    }
  };
}
