import {view} from '../program-view/view.js?v=line2';
import {studio} from './scene.js';
import {config} from './config.js';
import {guide} from './guide.js';
const prefix='https://github.com/fanchou/MonoBow/blob/0a5773319307a4c73debd2081b6f732fec3de8ec/monobow/';
const f=(v,d=2)=>Number(v).toFixed(d);

export function mount(context){
  const {tr:t}=context;
  const headings={test:t('Grid','网格'),blind:t('Blind','盲测'),reserve:t('Reserve','保留'),fresh:t('Fresh','扩展'),confirmation:t('Confirmation','确认')};
  const scenarios=Object.entries(headings).map(([group,title])=>'<optgroup label="'+title+'">'+
    Object.keys(config.rigs).filter(key=>key.startsWith(group)).map(key=>'<option value="'+key+'">'+title+' '+key.slice(-2)+'</option>').join('')+'</optgroup>').join('');
  view(context,{id:'monobow',style:new URL('./style.css',import.meta.url),link:prefix+'robust.py',
    top:'<span class="mb-title">MonoBow</span><select class="mb-case" aria-label="'+t('Test condition','测试工况')+'">'+scenarios+'</select>'+
      '<select class="mb-mode" aria-label="'+t('Camera','视角')+'"><option value="arm">'+t('Arm','机械臂')+'</option><option value="contact">'+t('Contact','接触点')+'</option>'+
      '<option value="top">'+t('Top','俯视')+'</option></select>',
    html:'<div class="mb-view"><canvas aria-label="'+t('SCARA robot bowing one open string','机械臂控制琴弓拉一根空弦')+'"></canvas>'+
      '<div class="mb-stroke"><output class="mb-time"></output><output class="mb-id"></output><button class="mb-home">'+t('Recenter','居中')+'</button></div>'+
      '<div class="mb-judge"><output class="mb-status"></output><output class="mb-params"></output></div></div>'+
      '<div class="mb-data"><div class="mb-readings">'+[t('Normal force','法向力'),t('Bow speed','弓速'),t('Median pitch','中位音高'),t('Stable windows','稳定窗口')].map((label,i)=>
        '<div>'+label+'<output class="'+['mb-load','mb-speed','mb-pitch','mb-hits'][i]+'">—</output></div>').join('')+'</div>'+
      '<div class="mb-actions"><span>'+t('Take','试弓')+'</span>'+[1,2,3].map(n=>'<button class="mb-take" disabled>'+n+'</button>').join('')+
      '<button class="mb-play" disabled>'+t('Hear stroke','听这一弓')+'</button><label><input type="checkbox">'+t('By line','逐条播放')+'</label></div></div>',
    loading:t('Loading the arm and string…','正在载入机械臂与弦…'),
    note:t('MonoBow · One open string, target A4 (440 Hz). Try Grid 05 and Fresh 18. The listener chooses whether to retry after hearing the entire stroke.',
      'MonoBow · A 空弦，目标 A4（440 Hz）。试试网格 05 与扩展 18，每一弓结束后才根据听音判定是否重试。'),
    traceNote:t('The JavaScript port runs the original MuJoCo model. The trace pairs the executed operations with their Python source. Each physical step spans 1 ms. The microphone is evaluated only at the end of a stroke.',
      'JavaScript 移植运行原 MuJoCo 模型。实际调用对应到 Python 源码。每个物理步推进 1 毫秒，拾音信号在完整一弓结束后评估。'),
    cycles:true,showInitial:true,cyclesPerFrame:20,delay:1,chunk:1480,seekChunk:1200,
    worker:new URL('./worker.js',import.meta.url),bind});
}
function bind({$,all,t,signal,start,seekTo,pause}){
  const params=new URLSearchParams(location.search);
  const cue=params.get('mbCue'),tick=Number(params.get('mbTick')),take=Number(params.get('mbTake'))||1;
  const test=$('.mb-case'),mode=$('.mb-mode'),canvas=$('.mb-view canvas'),byLine=$('.mb-actions input');
  const names=guide(t),listen=$('.mb-play'),buttons=[...all('.mb-take')];
  const put=(k,v)=>{$('.mb-'+k).textContent=v};
  const statuses=$('.mb-status'),playLabel=t('Hear stroke','听这一弓');
  const files={},results=[],tones=[],seen=[];
  let scene,current,context,playing;
  test.value=Object.hasOwn(config.rigs,params.get('mbCase'))?params.get('mbCase'):'test05';
  function silence(){
    if(playing){playing.onended=null;playing.stop();playing=null}
    listen.textContent=playLabel;
  }
  signal.addEventListener('abort',()=>{silence();context?.close()},{once:true});
  listen.onclick=async()=>{
    if(playing){silence();return}
    const e=current,a=tones[e?.idx];
    if(!a||!e.score)return;
    pause();
    try{
      context??=new AudioContext();
      await context.resume();
      if(current!==e||signal.aborted)return;
      const b=context.createBuffer(1,a.length,24000);b.copyToChannel(a,0);
      const source=context.createBufferSource();source.buffer=b;
      source.connect(context.destination);
      source.onended=()=>{playing=null;listen.textContent=playLabel};
      source.start();playing=source;listen.textContent=t('Stop','停止');
    }catch{listen.textContent=t('Audio unavailable','无法播放')}
  };
  function draw(){
    if(!current)return;
    const {pos,s,before,idx,score}=current;
    const choice=config.candidates[idx],rig=config.rigs[test.value];
    const loaded=pos>=5,contact=pos>=6&&s.contact;
    scene.update(loaded?s.q:before,rig.height,contact,s.dist,mode.value);
    canvas.style.visibility='';
    put('time',f((s.tick-Number(!loaded))/1000,3)+' s');
    put('id',t('Stroke ','弓法 ')+choice.id+' · '+f(choice.load*1000,1)+' mN · '+f(choice.distance*1000,1)+' mm');
    $('.mb-id').title=t('Nominal load and distance from bridge','标称弓压与距琴桥的距离');
    put('load',pos>=7?f(s.n,3)+' N':'—');
    put('speed',pos>=7?f(s.v,3)+' m/s':'—');
    put('params',score?'σ '+f(score.sigma)+' dB · P95 '+f(score.p95,1)+' ¢':
      'μ '+f(rig.mu,3)+' · '+f(rig.tension,1)+' N');
    put('pitch',score?.pitch?f(score.pitch,1)+' Hz':'—');
    put('hits',score?score.hits+' / 100':'—');
    statuses.dataset.kind=score?score.passed?'pass':'miss':'';
    statuses.textContent=score?(score.passed?t('Pass','通过'):idx<2?t('Miss · retry','未通过 · 重试'):t('Miss','未通过')):
      pos===11?t('Listening','听音中'):contact?t('Contact','接触中'):t('Off string','未接触');
    buttons.forEach((b,i)=>{
      if(results[i]&&(i<idx||i===idx&&pos===13))seen[i]=results[i];
      b.disabled=!seen[i];b.classList.toggle('current',idx===i);
      b.dataset.kind=!seen[i]?'':seen[i].passed?'pass':'miss';
      b.textContent=(i+1)+(seen[i]?seen[i].passed?' ✓':' ×':'');
    });
    listen.disabled=!score||!tones[idx];
  }
  buttons.forEach((b,i)=>b.onclick=()=>seekTo(e=>e.idx===i&&e.pos===13));
  mode.onchange=draw;
  $('.mb-home').onclick=()=>scene?.home();
  test.onchange=()=>{
    const url=new URL(location.href);
    url.searchParams.set('mbCase',test.value);
    for(const key of ['mbCue','mbTick','mbTake'])url.searchParams.delete(key);
    history.replaceState(history.state,'',url);start({key:test.value});
  };
  return {
    files(info){
      Object.assign(files,info.files);
      return Object.fromEntries(Object.entries(files).map(([k,text])=>[k,{title:k,text,link:prefix+k}]));
    },
    program(){return {size:'1 kHz',file:'physics.py',lines:names.map(([key,,,title,note],i)=>[i+1,title,note,key])}},
    sourceLine(i){return names[i-1][1]},
    statement(i,key){
      const [,start,end]=names[i-1];
      return files[key].split('\n').slice(start-1,end).map(x=>x.trim()).join(' ');
    },
    ready(info){
      scene=studio(canvas,info.shapes,signal);return {key:test.value};
    },
    byLine(){return byLine.checked},
    delay(){return byLine.checked?265:current?.pos===13?1250:1},
    landmark(){
      if(cue==='end')return e=>e.last;
      if(cue==='listen')return e=>e.idx===take-1&&e.pos===13;
      if(tick>0)return e=>e.idx===take-1&&e.s.tick>=tick&&e.pos===10;
      return null;
    },
    value(e){
      const {s,score}=e;
      switch(e.pos){
        case 1:return t('Stroke ','弓法 ')+config.candidates[e.idx].id;
        case 2:return f(s.move,3)+'×';
        case 3:return f(s.ctrl[3]*1000,3)+' mm';
        case 4:return f(s.reaction,5)+' N';
        case 5:return f(s.tick/1000,3)+' s';
        case 6:return s.contact?t('Hair + string','弓毛与弦'):t('No contact','未接触');
        case 7:return f(s.n,4)+' N';
        case 8:return f(s.ft,5)+' N';
        case 9:return f(s.correct,5)+' N';
        case 10:return f(s.v,4)+' m/s';
        case 11:return '60,000 · 24 kHz';
        case 12:return score.hits+' / 100 · σ '+f(score.sigma)+' dB';
        case 13:return score.passed?t('Pass','通过'):e.last?t('Miss','未通过'):t('Retry','重试');
      }
    },
    received(e){if(e.wave)tones[e.idx]=e.wave;if(e.pos===13)results[e.idx]=e.score},
    paint(e){
      if(current!==e&&playing)silence();
      current=e;
      if(!e){
        results.length=tones.length=seen.length=0;
        canvas.style.visibility='hidden';
        for(const key of ['time','load','speed','id','pitch','hits','params','status'])put(key,'—');
        statuses.dataset.kind='';listen.disabled=true;
        buttons.forEach((b,i)=>{b.disabled=true;b.classList.remove('current');b.dataset.kind='';b.textContent=i+1});
        return;
      }
      draw();
    }
  };
}
