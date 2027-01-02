import {mountFrame} from '../program-view/view.js';
import {examples,local,recording,sound} from './inputs.js';
import {link} from './engine.js';
import {editor} from './editor.js';
import {visual} from './visual.js';

const id='tiny-vad-hl';
const url=name=>new URL(name,import.meta.url);

function layout(t,svg){
  const card=(side,bytes,hz)=>'<button type="button" class="tv-card" aria-pressed="false" data-side="'+side+'">'+
    '<span class="tv-title"><strong>'+side+'</strong><small>'+bytes+' B</small><span class="tv-verdict">…</span></span>'+
    '<span class="tv-band"></span><span class="tv-frequency">'+hz+'</span>'+
    '<span class="tv-score"><span>'+t('Margin','分数')+'</span><output class="tv-margin">—</output></span>'+
    '<span class="tv-axis"><i></i></span></button>';
  return {id,style:url('style.css'),link:link+'README.md',
    top:'<select class="tv-clip" disabled aria-label="'+t('Recording','录音')+'"></select>'+
      '<button class="tv-file" disabled>'+t('Open WAV','选择 WAV')+'</button><input type="file" accept=".wav,audio/wav" hidden>',
    html:'<div class="tv-wrap"><div class="tv-sound"><button class="tv-listen">'+svg('play')+t('Listen','试听')+'</button>'+
      '<div class="tv-tabs"><button data-voice="-1">'+t('Input','原声')+'</button><button data-voice="0">'+t('A only','仅 A')+'</button>'+
      '<button data-voice="1">'+t('B only','仅 B')+'</button></div><output class="tv-clock">—</output></div>'+
      '<div class="tv-chart" role="slider" tabindex="0" aria-label="'+t('Select a 30 ms frame','选择一个 30 毫秒的音频帧')+'" aria-valuemin="1">'+
      '<div><span>'+svg('play')+'</span><canvas class="tv-wave"></canvas><output></output></div>'+
      '<div><span>A</span><span class="tv-track"></span><output></output></div>'+
      '<div><span>B</span><span class="tv-track"></span><output></output></div><div class="tv-lane"><i class="tv-pin"></i></div></div>'+
      '<div class="tv-cards">'+card('A',497,'133 – 700 Hz')+card('B',434,'100 – 800 Hz')+'</div>'+
      '<div class="tv-info"><a target="_blank" rel="noopener noreferrer" href="https://huggingface.co/datasets/google/speech_commands">Speech Commands · CC BY 4.0 ↗</a>'+
      '<button class="tv-diff"></button></div></div><div class="tv-alert" role="alert" hidden></div>'};
}

export function mount(ctx){
  const {tr:t,panel,svg,signal}=ctx;
  mountFrame(ctx,layout(t,svg));
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  $('.stage-head').prepend(ctx.speechPicker(id));
  const bench=$('.bench'),worker=new Worker(url('worker.js'),{type:'module'});
  const clip=$('.tv-clip'),file=$('.tv-file'),input=$('input[type=file]'),diff=$('.tv-diff');
  const speech=$('.tv-wrap'),wait=$('.rv-wait'),alert=$('.tv-alert'),hear=$('.tv-listen');
  const toggle=$('.toggle'),step=$('.step'),reset=$('.reset'),finish=$('.rv-end'),prev=$('.rv-prev');
  const speed=$('.speed select'),seek=$('.rv-seek'),resize=$('.enlarge'),audio=sound();
  const urlState=new URL(location.href).searchParams,motion=matchMedia('(prefers-reduced-motion: reduce)');
  const options=all('[data-voice]');
  const openHint=t('Use 16 kHz mono PCM16 WAV. The first 12 seconds stay on this device.',
    '选择 16 kHz 单声道 PCM16 WAV，截取前 12 秒并仅在本机处理。');
  file.title=openHint;
  const word=urlState.get('word'),wanted=urlState.get('vadClip')||(word?word+(urlState.get('set')==='miss'?'-miss':''):'pair');
  clip.add(new Option(t('Yes + up','Yes + up'),'pair'));
  for(const {id,key,take} of examples)clip.add(new Option((key==='_silence_'?t('Background','背景声'):key)+' · '+take,id));
  if(examples.some(e=>e.id===wanted))clip.value=wanted;
  $('.blurb').textContent=t('Both detectors hear the same 30 ms frames. A positive margin marks speech. Select A or B to inspect the code, or listen to the frames it kept.',
    '两个检测器读取同一段音频，每帧 30 毫秒。分数大于零时判为语音。选择 A 或 B 查看代码，也可以试听它保留的片段。');
  seek.ariaLabel=t('Audio frame','音频帧');
  prev.title=prev.ariaLabel=t('Previous 30 ms frame','上一个 30 毫秒音频帧');
  step.ariaLabel=step.querySelector('span').textContent=t('Step line','逐行');
  reset.ariaLabel=t('Reset','重置');
  speed.add(new Option(t('By line','逐行慢放'),'line'));speed.value='0.25';
  const chart=visual(ctx,choose,go);
  let seq=0,active=false,frames=[],raw,side=0,frame=0,op=0,pane,disagree=[],lastClip;
  let playing=false,listening=false,raf=0,clock,voice=-1,generation=0,warning=0;
  const last=()=>frames[frame][side].events.length-1;
  const ended=()=>active&&frame===frames.length-1&&op===last();
  const label=(btn,icon,text)=>{btn.innerHTML=svg(icon)+'<span>'+text+'</span>';btn.ariaLabel=text};
  function controls(){
    const done=ended();
    bench.dataset.done=String(done);bench.dataset.ready=String(active);bench.classList.toggle('playing',playing||listening);
    label(toggle,playing||listening?'pause':'play',playing||listening?t('Pause','暂停'):done?t('Replay','重放'):t('Run','运行'));
    label(hear,listening?'pause':'play',listening?t('Pause','暂停'):t('Listen','试听'));
    for(const item of [toggle,step,reset,prev,finish,seek,hear,diff,...all('.tv-card'),...options])item.disabled=!active;
    if(active){
      prev.disabled=frame===0;finish.disabled=step.disabled=done;
      diff.disabled=!disagree.length;
    }
    resize.ariaLabel=bench.classList.contains('expanded')?t('Collapse','收起'):t('Expand','展开');
    $('.runstate').textContent=!active?t('Loading','载入中'):listening?t('Listening','试听中'):playing?t('Running','运行中'):
      done?t('Complete','已完成'):t('Paused','已暂停');
    for(const b of options)b.setAttribute('aria-pressed',+b.dataset.voice===voice);
  }
  function paint(){
    if(!active)return;
    bench.dataset.frame=frame+1;bench.dataset.cursor=op;bench.dataset.side=side?'B':'A';
    seek.value=frame;
    $('.rv-count').textContent=(frame+1)+' / '+frames.length;
    chart.paint(frame,side,op);
    pane.paint(frames[frame][side],side,op,frame);
    if(!listening&&!playing)controls();
  }
  function halt(){
    cancelAnimationFrame(raf);generation++;audio.stop();listening=playing=false;clock=null;
  }
  function go(i){
    if(!active)return;
    halt();frame=Math.min(frames.length-1,Math.max(0,i));op=last();paint();
  }
  function choose(k){
    if(!active)return;
    side=k;
    op=last();paint();
  }
  function inspect(j){
    if(!active)return;
    halt();op=j;paint();
  }
  function next(){
    if(op<last())op++;
    else if(frame<frames.length-1){frame++;op=0}
    paint();
  }
  function run(){
    halt();
    if(ended()){frame=0;op=0}
    playing=true;
    const start=performance.now(),origin=frame;
    let previous=start;
    function loop(now){
      if(!active||!playing||signal.aborted)return;
      if(speed.value==='line'){
        if(now-previous>=140){previous=now;next()}
      }else{
        const i=Math.min(frames.length-1,origin+Math.floor(Math.max(0,now-start)*Number(speed.value)/30));
        if(frame!==i||op!==last()){frame=i;op=last();paint()}
      }
      if(ended()){halt();controls()}else raf=requestAnimationFrame(loop);
    }
    paint();controls();raf=requestAnimationFrame(loop);
  }
  function notify(text){
    alert.textContent=text;alert.hidden=false;
    clearTimeout(warning);warning=setTimeout(()=>alert.hidden=true,4700);
  }
  async function listen(){
    halt();listening=true;
    const token=generation;
    frame=0;op=last();paint();controls();
    try{
      const playhead=await audio.listen(raw,frames,voice,0,()=>{
        if(token!==generation)return;
        halt();frame=frames.length-1;op=last();paint();
      });
      if(token!==generation||!playhead)return;
      clock=playhead;
      function loop(){
        if(signal.aborted||!listening||token!==generation)return;
        const i=Math.min(frames.length-1,clock());
        if(i!==frame){frame=i;op=last();paint()}
        raf=requestAnimationFrame(loop);
      }
      raf=requestAnimationFrame(loop);
    }catch{
      if(token===generation){halt();controls();notify(t('Audio playback unavailable','音频播放不可用'))}
    }
  }
  function loading(text){
    halt();active=false;wait.hidden=false;wait.textContent=text;
    clip.disabled=file.disabled=true;controls();
  }
  function fail(text){
    loading(t('Could not run the detectors.','无法运行检测器。'));
    const msg=document.createElement('small');msg.textContent=text;wait.append(msg);
    const retry=document.createElement('button');retry.textContent=t('Retry','重试');retry.onclick=()=>location.reload();wait.append(retry);
  }
  async function read(key,f){
    const ticket=++seq;
    const previous=active;
    loading(t('Reading recording…','读取录音…'));alert.hidden=true;
    try{
      const bytes=f?await local(f):await recording(key,signal);
      if(signal.aborted||ticket!==seq)return;
      raw=bytes;
    }catch(e){
      if(signal.aborted||ticket!==seq)return;
      const text=f?openHint:t('Recording unavailable','录音不可用');
      if(!previous){fail(text);return}
      active=true;clip.disabled=file.disabled=false;wait.hidden=true;
      clip.value=lastClip;controls();notify(text);return;
    }
    loading(t('Running both detectors…','正在计算两组判别分数…'));
    frames=[];frame=0;op=0;
    lastClip=key;
    clip.querySelector('option[value=local]')?.remove();
    if(f)clip.add(new Option(f.name,'local'));
    clip.value=key;
    const sample=examples.find(e=>e.id===key);
    speech.dataset.speechWord=sample?.id.replace(/-miss$/,'')||'';
    speech.dataset.speechSet=sample?.take===2?'miss':'';
    const path=new URL(location.href);
    if(path.hash==='#'+id){
      if(f||key==='pair')path.searchParams.delete('vadClip');else path.searchParams.set('vadClip',key);
      path.searchParams.delete('word');path.searchParams.delete('set');history.replaceState(history.state,'',path);
    }
    const credit=$('.tv-info a');
    credit.hidden=!!f;
    credit.title=sample?.file||'yes/022cd682_nohash_0.wav + up/0c40e715_nohash_0.wav';
    const pcm=new Uint8Array(raw.buffer,raw.byteOffset,raw.byteLength).slice();
    worker.postMessage({type:'run',seq,pcm},[pcm.buffer]);
  }
  worker.onmessage=({data:m})=>{
    if(signal.aborted||m.seq!=null&&m.seq!==seq)return;
    if(m.type==='ready'){pane=editor(ctx,m.text,inspect,choose);read(clip.value);return}
    if(m.type==='error'){fail(m.why);return}
    frames.push(...m.frames);
    if(frames.length*480<raw.length)return;
    if(frames.length*480!==raw.length){fail('Frame count');return}
    disagree=frames.flatMap(([a,b],i)=>(a.score>0)!==(b.score>0)?[i]:[]);
    diff.textContent=disagree.length?t(disagree.length+' disagreements →','查看分歧 · '+disagree.length+' 帧 →'):t('All frames agree','全部帧一致');
    diff.title=t('Jump to the next frame where the decisions differ','跳到下一帧判定不同的音频');
    seek.max=frames.length-1;
    $('.tv-chart output').textContent=(.03*frames.length).toFixed(2)+' s';
    wait.hidden=true;clip.disabled=file.disabled=false;active=true;
    chart.setup(raw,frames);op=last();paint();
    if(!motion.matches)run();
  };
  worker.onerror=e=>fail(e.message);
  hear.onclick=()=>listening?(halt(),controls()):listen();
  for(const b of options)b.onclick=()=>{voice=+b.dataset.voice;if(listening)listen();else controls()};
  clip.onchange=()=>{if(clip.value!=='local')read(clip.value)};
  file.onclick=()=>input.click();
  input.onchange=()=>{const f=input.files[0];input.value='';if(f)read('local',f)};
  toggle.onclick=()=>playing||listening?(halt(),controls()):run();
  reset.onclick=()=>{halt();frame=0;op=0;paint()};
  step.onclick=()=>{halt();next()};
  prev.onclick=()=>go(frame-1);
  finish.onclick=()=>go(frames.length-1);
  seek.oninput=()=>go(+seek.value);
  diff.onclick=()=>go(disagree.find(i=>i>frame)??disagree[0]);
  speed.onchange=()=>{if(playing)run()};
  resize.onclick=()=>{document.body.classList.toggle('big-lab',bench.classList.toggle('expanded'));controls()};
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded')&&!e.defaultPrevented)resize.click();
  },{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){halt();controls()}},{signal});
  signal.addEventListener('abort',()=>{
    halt();audio.close();worker.terminate();clearTimeout(warning);document.body.classList.remove('big-lab');
  },{once:true});
  loading(t('Loading the two Python detectors and NumPy…','正在载入两个 Python 检测器和 NumPy…'));
  ctx.onFrame?.();
  worker.postMessage({type:'boot'});
}
