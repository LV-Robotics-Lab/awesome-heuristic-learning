import {view} from '../program-view/view.js?v=step6';
import {decode} from '../commands/index.js';
import {verified} from '../upstream.js';
import {hashes} from './digests.js';
import {source,post,github,weights,weightSha} from './engine.js';
import {program,value,num} from './guide.js';
import {padded} from './detector.js';
import {plot} from './plot.js';
import {inspectWeights,compare} from './inspect.js';

const btn=(cls,text)=>'<button type="button" class="wk-'+cls+'">'+text+'</button>';
const sel=(cls,title)=>'<select class="wk-'+cls+'" aria-label="'+title+'"></select>';
const a=(url,label)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>';
const metric=(i)=>'<div><small></small><output class="wk-m'+i+'">—</output></div>';
const word=k=>k[1]==='z'?'你好小智':'你好小明';
const syntheticKeys=['xz-0','xz-1','xm-0','xm-1'];
function markup(t){
  return '<div class="wk-stage">'+
    '<div class="wk-input">'+sel('clip',t('Recording','录音'))+
      btn('listen',t('▶ Listen','▶ 试听'))+btn('open',t('Open WAV','选 WAV'))+
      '<input type="file" class="wk-file" accept=".wav,audio/wav" hidden></div>'+
    '<div class="wk-tabs">'+
      [t('Signal','信号'),t('Weights','权重'),t('Compare','对照')].map((s,i)=>
        '<button type="button" data-pane="'+i+'" aria-pressed="'+(i===0)+'">'+s+'</button>').join('')+
        btn('original','f(x) · 271 B')+'</div>'+
    '<div class="wk-signal" data-wk-tab="0">'+
      '<div class="wk-metrics">'+[0,1,2].map(metric).join('')+'</div>'+
      '<div class="wk-canvas"><canvas tabindex="0" role="slider" aria-valuemin="0" aria-label="'+
      t('Inspect a matrix element','查看矩阵元素')+'"></canvas></div>'+
      '<div class="wk-readout"><output class="wk-cell"></output><span class="wk-current"></span></div>'+
      '<div class="wk-foot"><span class="wk-medium"></span>'+sel('amp',t('Input amplitude','输入幅度'))+
        '<span class="wk-cool"></span></div>'+
      '<span class="wk-hint"></span>'+
    '</div>'+
    '<div class="wk-params" data-wk-tab="1" hidden>'+
      '<div class="wk-line"><strong class="wk-weight-count"></strong><span class="wk-weight-at"></span></div>'+
      '<div class="wk-line"><input type="number" min="0" value="0" step="1" class="wk-index" aria-label="'+
        t('Coefficient index','权重下标')+'"><span class="wk-encoding"></span></div>'+
      '<table></table><div class="wk-line">'+btn('prev','−8')+'<output class="wk-dot"></output>'+btn('next','+8')+'</div>'+
    '</div>'+
    '<div class="wk-reference" data-wk-tab="2" hidden>'+
      '<strong class="wk-btitle"></strong><div class="wk-roc">'+
        '<div class="wk-line"><b>AUC</b><span class="wk-pcm-auc"></span><span class="wk-unit-auc"></span></div>'+
        '<div class="wk-plot"><canvas aria-label="'+t('False positive rate versus recall','误报率与召回率')+'"></canvas></div></div>'+
      '<table class="wk-smoke"></table><output class="wk-example"></output>'+
      '<p class="wk-copy"></p><div class="wk-links">'+a(post,t('Marvin post','原帖'))+
        a(github+'MODEL.md',t('Chinese model','中文模型'))+
        a(new URL('./NOTICE.txt',import.meta.url),t('Credits','来源'))+'</div></div>'+
    '<div class="wk-gate" hidden>'+
      '<strong>'+t('“你好小智” · C99 detector','「你好小智」· C99 检测器')+'</strong>'+
      '<p>'+t('The original integer detector runs locally in this tab. You can fetch the author’s 4,680-byte model directly from GitHub or open a local copy. We verify the file before use.',
        '原版整数检测器在本页运行。可从作者 GitHub 获取 4,680 字节参数，或选取本机副本。加载前会核对完整文件哈希。')+'</p>'+
      '<div>'+btn('fetch',t('Load from GitHub','从 GitHub 加载'))+btn('weights',t('Open .weights','选择 .weights'))+'</div>'+
      '<input type="file" accept=".weights" class="wk-model-file" hidden>'+
      '<p>'+t('The included Chinese examples are synthetic. You may also choose your own WAV. No audio leaves this device.',
        '内置中文样例为合成语音，也可选取自己的 WAV。录音仅在本机处理。')+'</p>'+
      '<div class="wk-links">'+a(github+'MODEL.md',t('Source and terms','来源与说明'))+a(weights,'mandarin.weights')+'</div>'+
      '<output class="wk-message" role="status"></output></div>'+
    '<div class="wk-warning" role="status" hidden></div></div>';
}
async function read(path,signal,digest){
  const r=await fetch(new URL(path,import.meta.url),{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error(path+' HTTP '+r.status);
  const data=await r.arrayBuffer();
  return digest?verified(data,digest):data;
}
const parse=bytes=>JSON.parse(new TextDecoder().decode(bytes));
function unpack(buffer,key,name){
  const samples=decode(buffer,96001);
  if(samples.length>96000)throw Error('Audio must be at most six seconds');
  return {buffer,samples,key,name};
}
function frameFor(c){
  return {cn:!!c.cn,unit:!!c.unit,model:c.cn,e:null,python:{},vectors:[],products:0,scores:[],hits:[],
    display:c.cn?padded(c.samples):c.samples};
}
// Store measured values with the pause that produced them. Review never borrows
// a later window, score or weight vector from the end of a finished run.
function observe(prev,e){
  const frame={...prev,e};
  if(e.kind){
    frame.python={...prev.python,[e.kind]:{data:e.data,hex:e.hex}};
  }else{
    if(e.pos===579){frame.vectors=[];frame.products=0;frame.scoringFrame=e.frame}
    if(e.vector){frame.vectors=frame.vectors.slice();frame.vectors[e.block]=e.vector}
    if(e.acc!=null)frame.products=e.block+1;
    if(e.pos===592&&e.histCount===5)frame.scores=[...frame.scores,[e.frame,e.smooth]];
    if(e.hit)frame.hits=[...frame.hits,e.frame];
  }
  return frame;
}

export async function mount(context){
  const {tr:t,signal}=context;
  const query=new URLSearchParams(location.search);
  let cn=query.get('wake')==='cn',unit=query.get('wakeAmp')==='unit';
  const [clips,ref]=await Promise.all([
    read('samples/clips.json',signal,hashes['samples/clips.json']).then(parse),read('reference.json',signal).then(parse)
  ]);
  const ids=new Map(clips.map(r=>[r.key,{...r,path:'samples/'+r.key+'.wav',origin:r.path}]));
  for(const key of syntheticKeys){
    const path='synthetic/'+key+'.wav';
    ids.set(key,{key,path,sha256:hashes[path],synth:true});
  }
  function label(item){
    if(item.synth)return word(item.key)+' · '+t('synth ','合成 ')+item.key.at(-1);
    if(item.word==='marvin')return 'Marvin '+item.key.slice(-2)+' · '+item.origin.split('_').at(-3);
    return item.key==='silence'?t('Background','背景音'):item.key;
  }
  async function sample(key){
    const r=ids.get(key);
    return unpack(await read(r.path,signal,r.sha256),key,label(r));
  }
  const preferred=query.get('wakeClip')||query.get('word')?.replaceAll('_','');
  const active=ids.get(preferred);
  let clip=await sample(active&&(!active.synth||cn)?active.key:cn?'xz-0':'marvin-01');
  if(signal.aborted)return;
  view(context,{
    id:'wake-score',style:new URL('./style.css',import.meta.url),link:post,chunk:64,delay:460,
    loading:t('Loading the scoring programs…','加载评分程序…'),
    note:t('English recordings come from Google Speech Commands v0.02. The score has no published threshold.','英文录音来自 Google Speech Commands v0.02，公开函数未给出阈值。'),
    top:'<span class="wk-picker"></span>'+sel('mode',t('Detector','检测程序')),html:markup(t),
    bind(api){
      const {$,all,bench}=api,mode=$('.wk-mode'),list=$('.wk-clip'),amp=$('.wk-amp'),gate=$('.wk-gate');
      const canvas=$('.wk-canvas canvas'),listen=$('.wk-listen'),audio=new Audio(),play=listen.textContent;
      let ready=false,model=null,previous=null,frame=null,mapInfo=null,trackUrl='',pending=0,
        weightIndex=0,cursor=-1,pane=0,follow=true,request=null,lastError=0,snapshots=[];
      $('.wk-picker').replaceWith(api.speechPicker('wake-score'));
      mode.add(new Option('Marvin · NumPy','en'));mode.add(new Option('你好小智 · C99','cn'));
      mode.value=cn?'cn':'en';mode.disabled=true;
      amp.add(new Option('PCM16','pcm'));amp.add(new Option('÷ 32768','unit'));amp.value=unit?'unit':'pcm';
      function message(text=''){
        const target=$('.wk-warning');target.hidden=!text;target.textContent=text;
        clearTimeout(lastError);if(text)lastError=setTimeout(()=>message(),4800);
      }
      function stopAudio(){
        audio.pause();audio.currentTime=0;listen.textContent=play;
      }
      function track(){
        stopAudio();
        if(trackUrl)URL.revokeObjectURL(trackUrl);
        trackUrl=URL.createObjectURL(new Blob([clip.buffer],{type:'audio/wav'}));
        audio.src=trackUrl;
      }
      audio.onended=()=>{listen.textContent=play};
      listen.title=t('Preview the original WAV independently of execution.','独立试听原始 WAV，计算会暂停。');
      for(const control of all('.step,.toggle,.rv-prev,.rv-end,.reset,.rv-seek')){
        control.addEventListener('click',stopAudio,{signal,capture:true});
      }
      listen.onclick=async()=>{
        if(!audio.paused){stopAudio();return}
        api.pause();listen.textContent=t('■ Stop','■ 停止');
        try{await audio.play()}catch{stopAudio();message(t('Audio playback is unavailable.','当前无法播放音频。'))}
      };
      function choices(){
        list.replaceChildren();
        if(clip.key==='file')list.add(new Option(clip.name,clip.key));
        if(cn)for(const key of syntheticKeys)list.add(new Option(label(ids.get(key)),key));
        for(const item of clips)list.add(new Option(label(ids.get(item.key)),item.key));
        list.value=clip.key;
        const key=ids.get(clip.key)?.word;
        if(key&&key!=='marvin'&&key!=='bird')list.dataset.speechWord=key;
        else delete list.dataset.speechWord;
        list.title=ids.get(clip.key)?.origin||clip.name;
        $('.wk-cool').hidden=!cn;amp.hidden=cn;
        $('.wk-original').textContent=cn?'C99 · L573':'f(x) · 271 B';
        $('.original-link').href=cn?github+'nihaoxiaozhi/'+source:post;
        $('.wk-medium').textContent=clip.key==='file'?t('Local WAV · 16 kHz','本地 WAV · 16 kHz'):
          ids.get(clip.key)?.synth?t('Synthetic Mandarin','合成普通话'):t('GSC v0.02 · test','GSC v0.02 · 测试录音');
        api.note(cn?t('The device detector listens for “你好小智”. The synthetic voices are separate smoke tests. Try a local 16 kHz mono PCM16 WAV up to 6 s. The file stays here.',
          '设备检测器监听「你好小智」。合成音色仅用于功能核对。可选取最长 6 秒的 16 kHz 单声道 PCM16 WAV，文件仅在本机处理。'):
          t('The 271-byte function ranks Marvin recordings. Step through the expanded arithmetic or inspect the post with f(x). Local 16 kHz mono PCM16 WAVs use the first second with right padding if needed.',
          '这段 271 字节的函数对 Marvin 录音打分。可单步查看展开式，点 f(x) 阅读原文。可选取 16 kHz 单声道 PCM16 WAV，取首秒，不足右侧补零。'));
      }
      function syncUrl(){
        const url=new URL(location.href);
        for(const p of ['word','set','wake','wakeClip','wakeAmp'])url.searchParams.delete(p);
        if(cn)url.searchParams.set('wake','cn');
        if(clip.key!=='file'&&clip.key!==(cn?'xz-0':'marvin-01'))url.searchParams.set('wakeClip',clip.key);
        if(unit&&!cn)url.searchParams.set('wakeAmp','unit');
        history.replaceState(null,'',url);
      }
      function config(){
        if(cn)return {samples:clip.samples,cn:model};
        const samples=new Int16Array(16000);
        samples.set(clip.samples.subarray(0,16000));
        return {samples,unit};
      }
      function lock(yes){
        list.disabled=listen.disabled=$('.wk-open').disabled=amp.disabled=yes;
      }
      function showGate(){
        api.edit();gate.hidden=false;lock(true);
        Object.assign(bench.dataset,{wakeMode:'pending',wakeFrame:'0',wakeLine:'0',wakeHits:'',wakeKind:''});
        $('.program-size').textContent='C99 · int4';
        $('.rv-location').disabled=true;
        for(const b of all('.version button'))b.disabled=b.dataset.version!=='raw';
        const raw=$('.rv-raw select');
        raw.replaceChildren(new Option(source,source));
        api.detail(source,573);
      }
      function chooseTab(n){
        pane=n;
        for(const b of all('[data-pane]'))b.setAttribute('aria-pressed',String(+b.dataset.pane===n));
        for(const el of all('[data-wk-tab]'))el.hidden=+el.dataset.wkTab!==n;
        draw();
      }
      function set(playing=false){
        if(signal.aborted)return;
        message();track();choices();syncUrl();
        cursor=-1;weightIndex=0;follow=true;chooseTab(0);
        if(cn&&!model){showGate();return}
        const gated=!gate.hidden;
        gate.hidden=true;lock(false);
        $('.rv-location').disabled=false;
        for(const b of all('.version button'))b.disabled=false;
        api.start(config(),playing&&!matchMedia('(prefers-reduced-motion: reduce)').matches);
        if(gated)$('[data-version="trace"]').click();
      }
      async function change(key,autoplay=false){
        const seq=++pending;
        api.pause();stopAudio();lock(true);
        try{
          const next=key===clip.key?clip:await sample(key);
          if(signal.aborted||pending!==seq)return;
          clip=next;set(autoplay);
        }catch{
          if(signal.aborted||seq!==pending)return;
          cn=!!frame?.cn;mode.value=cn?'cn':'en';lock(false);list.value=clip.key;
          message(t('Could not load this recording.','这条录音加载失败。'));
        }
      }
      mode.onchange=()=>{
        if(!ready)return;
        request?.abort();request=null;
        cn=mode.value==='cn';
        $('.wk-message').textContent='';$('.wk-fetch').disabled=false;
        change(clip.key==='file'?'file':cn?'xz-0':'marvin-01');
      };
      list.onchange=()=>change(list.value,true);
      amp.onchange=()=>{unit=amp.value==='unit';set(true)};
      $('.wk-open').onclick=()=>{api.pause();stopAudio();$('.wk-file').click()};
      $('.wk-file').onchange=async event=>{
        const file=event.target.files?.[0];event.target.value='';
        if(!file)return;
        const seq=++pending;
        try{
          if(file.size>300000)throw Error('length');
          const next=unpack(await file.arrayBuffer(),'file',file.name);
          if(signal.aborted||seq!==pending)return;
          clip=next;set(false);
        }catch{message(t('Use a 16 kHz mono PCM16 WAV, up to 6 seconds.','请选择 16 kHz 单声道 PCM16 WAV，时长上限 6 秒。'))}
      };
      async function loadModel(file){
        request?.abort();const ctrl=request=new AbortController();
        const warn=$('.wk-message'),timer=setTimeout(()=>ctrl.abort(),12000);
        $('.wk-fetch').disabled=true;warn.textContent=t('Verifying model…','正在核验模型…');
        try{
          if(file&&file.size!==4680)throw Error('size');
          const data=file?await file.arrayBuffer():await read(weights,ctrl.signal);
          if(data.byteLength!==4680)throw Error('size');
          await verified(data,weightSha);
          if(signal.aborted||request!==ctrl||!cn)return;
          model=new Uint8Array(data);
          set(true);
        }catch{
          if(request===ctrl&&!signal.aborted)warn.textContent=file?t('This file does not match the pinned model.','文件与指定版本不符。'):
            t('Unable to verify the download. Try the original local file.','无法完成下载核验，可选择原版文件。');
        }finally{
          clearTimeout(timer);
          if(request===ctrl){request=null;$('.wk-fetch').disabled=false}
        }
      }
      $('.wk-fetch').onclick=()=>loadModel();
      $('.wk-weights').onclick=()=>$('.wk-model-file').click();
      $('.wk-model-file').onchange=event=>{
        const f=event.target.files?.[0];event.target.value='';if(f)loadModel(f);
      };
      $('.wk-original').onclick=()=>{
        api.pause();
        const n=frame?.e?.pos||0;
        api.detail(cn?source:'f.py.txt',cn?573:n<6?2:n<=11?3:n<=14?4:5);
      };
      for(const b of all('[data-pane]'))b.onclick=()=>chooseTab(+b.dataset.pane);
      function selectIndex(v){
        api.pause();follow=false;weightIndex=Math.min(cn?9215:159,Math.max(0,Math.floor(v)||0));draw();
      }
      $('.wk-index').onchange=e=>selectIndex(+e.target.value);
      $('.wk-prev').onclick=()=>selectIndex(weightIndex-8);
      $('.wk-next').onclick=()=>selectIndex(weightIndex+8);
      $('.wk-params table').onclick=e=>{
        const row=e.target.closest('tbody tr');if(row)selectIndex(+row.cells[0].textContent);
      };
      function move(next){
        if(!mapInfo)return;
        api.pause();cursor=Math.min(mapInfo.nx*mapInfo.ny-1,Math.max(0,next));draw();
      }
      canvas.onclick=ev=>{
        if(!mapInfo)return;
        const {top,height,nx,ny}=mapInfo;
        if(ev.offsetY<top||ev.offsetY>=top+height)return;
        move(Math.floor(ev.offsetX*nx/canvas.clientWidth)*ny+ny-1-Math.floor((ev.offsetY-top)*ny/height));
      };
      canvas.onkeydown=e=>{
        if(!mapInfo)return;
        const {index,nx,ny}=mapInfo;
        const proposed={ArrowRight:index+ny,ArrowLeft:index-ny,ArrowUp:index+1,ArrowDown:index-1,Home:0,End:nx*ny-1};
        if(e.key in proposed){e.preventDefault();move(proposed[e.key])}
      };
      function update(i,label,value){
        const el=$('.wk-m'+i);el.textContent=value;el.previousElementSibling.textContent=label;
      }
      function draw(){
        if(!frame||signal.aborted||!gate.hidden)return;
        if(pane===1)return inspectWeights(api,frame,weightIndex);
        if(pane===2)return compare(api,frame,ref,clip.key);
        const {e,cn,hits}=frame;
        let hint;
        if(cn){
          const scoreReady=e?.raw!==-1000000&&e?.raw!=null;
          update(0,t('Stream time','输入进度'),((e?.frame||0)*.02).toFixed(2)+' s');
          update(1,e?.acc!=null?t('Accumulator','累加值'):t('Raw score','单窗分数'),num(e?.acc??(scoreReady?e.raw:null)));
          update(2,t('Five-score sum','五次分数和'),num(e?.histCount===5?e.smooth:null));
          $('.wk-cool').textContent=hits.length?t('Hit ','首次触发 ')+hits[0]*20+' ms':e?.last?t('No trigger','未触发'):
            t('Ring ','窗口 ')+(e?.filled||0)+'/64';
          hint=e?.hit?t('The next 14 evaluations are in cooldown.','从下次评分起进入 14 次冷却期。'):
            e?.cooldown?t('Cooldown · ','冷却期 · ')+e.cooldown+t(' evaluations left',' 次评分后结束'):
            e?.pos===569?t('The 1,024 features are ready. Step once to score this block.','已得到 1,024 个特征，再单步一次计算此块的点积。'):
            e?.vector?t('Open Weights to inspect the products in this block.','可到「权重」逐项查看该块的乘积。'):
            t('Score every 100 ms once full. A sum of 5,900 triggers outside cooldown.','窗口满后每 100 毫秒评分。冷却期外，五次之和达到 5,900 即触发。');
        }else{
          update(0,t('Input','输入'),frame.unit?'÷ 32768':'PCM16');
          update(1,t('Active shape','当前形状'),e?.shape?.length?e.shape.join(' × '):e?.last?'1':'16,000');
          update(2,t('Marvin score','Marvin 分数'),e?.last?num(e.data[0]):'—');
          hint=e?.last?t('Higher ranks closer to Marvin. The public function supplies no trigger threshold.','越高越接近 Marvin。原函数没有设置触发阈值。'):
            clip.key==='file'?t('First 1 s only. Short input is padded on the right.','仅取首秒。不足一秒在右侧补零。'):
            t('Inspect the matrix by clicking a cell or using the arrow keys.','点选色块或用方向键查看矩阵元素。');
        }
        mapInfo=plot(canvas,frame,cursor,t);
        $('.wk-hint').textContent=hint;
        $('.wk-current').textContent=e?('L'+e.pos+' · '+(e.kind||'#'+e.frame)):'';
        $('.wk-cell').textContent=mapInfo?.readout||t('One second · 32 frames','一秒 · 32 帧');
        canvas.tabIndex=mapInfo?0:-1;
        canvas.setAttribute('aria-valuemax',mapInfo?mapInfo.nx*mapInfo.ny-1:0);
        canvas.setAttribute('aria-valuenow',mapInfo?.index||0);
        canvas.setAttribute('aria-valuetext',$('.wk-cell').textContent);
      }
      const observer=new ResizeObserver(()=>draw());
      observer.observe($('.wk-stage'));
      signal.addEventListener('abort',()=>{
        request?.abort();observer.disconnect();stopAudio();audio.removeAttribute('src');clearTimeout(lastError);
        if(trackUrl)URL.revokeObjectURL(trackUrl);
      },{once:true});
      return {
        files:info=>info.files,
        ready(info){
          ready=true;mode.disabled=false;
          info.files['expanded.py'].title=t('Expanded NumPy · live','展开 NumPy · 执行');
          info.files['f.py.txt'].title=t('Original f · 271 B','原帖 f · 271 B');
          track();choices();syncUrl();
          if(cn){queueMicrotask(showGate);return null}
          return config();
        },
        program(c){
          snapshots=[];frame=previous=frameFor(c);cursor=-1;follow=true;
          return program(!!c.cn,t);
        },
        value:e=>value(e,t),
        received(e){
          e.step=snapshots.length;
          previous=observe(previous,e);snapshots.push(previous);
        },
        paint(e,c){
          if(!c){frame=previous=null;snapshots=[];return}
          if(frame?.e!==e)cursor=-1;
          frame=e?snapshots[e.step]:frameFor(c);
          if(follow&&e?.block!=null)weightIndex=e.block*1024;
          bench.dataset.wakeLine=e?.pos||0;
          bench.dataset.wakeFrame=e?.frame||0;
          bench.dataset.wakeHits=frame.hits.join(',');
          bench.dataset.wakeKind=e?.kind||'';
          bench.dataset.wakeMode=c.cn?'cn':'en';
          draw();
        }
      };
    }
  });
}
