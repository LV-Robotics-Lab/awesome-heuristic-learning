import {view} from '../program-view/view.js?v=dig1';
import {root,read,text} from './assets.js';
import {decode,maxBytes} from './audio.js';
import {program,readout,gloss,score,windows} from './guide.js';
import {waveform,matrix} from './plots.js';
import {inspector,weightsMarkup} from './weights.js';

const selector=(key,label)=>'<select class="dig-'+key+'" aria-label="'+label+'"></select>';
const button=(key,label)=>'<button type="button" class="dig-'+key+'">'+label+'</button>';

function markup(t){
  const field=(name,label)=>'<div><small>'+label+'</small><output class="dig-'+name+'">—</output></div>';
  return '<div class="dig-main"><div class="dig-controls">'+
    button('listen',t('▶ Listen','▶ 试听'))+button('open',t('Open WAV','打开 WAV'))+
    '<input class="dig-file" type="file" accept=".wav,audio/wav" hidden>'+
    selector('order',t('Order of Fisher rows','Fisher 特征行顺序'))+
    '</div><div class="dig-wave"><canvas aria-label="'+t('Original waveform and active interval','原始波形及当前区间')+
    '"></canvas><i hidden></i><span></span></div>'+
    '<div class="dig-summary">'+field('truth',t('Label','原始标签'))+field('whole',t('Whole word','整词'))+
    field('regional',t('With regions','分段'))+'</div>'+
    '<div class="dig-tabs">'+[['signal',t('Signal','信号')],['scores',t('Scores','分数')],['weights',t('Weights','参数')]]
      .map(([id,label])=>'<button type="button" data-dig="'+id+'">'+label+'</button>').join('')+
    '<a href="'+new URL('CREDITS.txt',import.meta.url)+'" target="_blank" rel="noopener noreferrer">MSWC ↗</a></div>'+
    '<div class="dig-body"><div data-dig-pane="signal">'+
    '<div class="dig-line"><strong></strong>'+selector('group',t('Gaussian component','高斯分量'))+'<span></span></div>'+
    '<div class="dig-map"><canvas role="slider" aria-label="'+t('Inspect this array','检查数组元素')+
    '" aria-valuemin="0" tabindex="0"></canvas></div>'+
    '<div class="dig-under"><output></output><span></span></div></div>'+
    '<div data-dig-pane="scores" hidden><div class="dig-head"><span>'+t('Word','词')+'</span><span>'+
    t('Whole','整词')+'</span><span>'+t('Regional','分段')+'</span></div><div class="dig-bars"></div>'+
    '<div class="dig-score-note"></div><div class="dig-prompt" hidden>'+button('jump',t('Run to scores','运行到打分'))+'</div></div>'+
    '<div data-dig-pane="weights" hidden>'+weightsMarkup(t)+'</div></div>'+
    '<output class="dig-alert" role="status" hidden></output></div>';
}

function scoresView(api,words,inspect){
  const {$,t}=api;
  const items=words.map((word,i)=>{
    const row=document.createElement('div');
    row.innerHTML='<span><b>'+word+'</b><small>'+t(gloss[i],'')+'</small></span>';
    const boxes=['a','b'].map(k=>{
      const b=document.createElement('button');
      b.type='button';b.innerHTML='<i></i><em>—</em>';
      b.onclick=()=>inspect(k,i);row.append(b);
      return b;
    });
    $('.dig-bars').append(row);return {row,boxes};
  });
  return (s,clip,reverse)=>{
    let max=.001;
    for(const e of [s?.a,s?.b])if(e)for(const v of e.data)max=Math.max(max,Math.abs(v));
    const show=!!s?.a;
    $('.dig-prompt').hidden=show;
    $('.dig-bars').hidden=!show;
    $('.dig-head').hidden=!show;
    for(const [i,{row,boxes}] of items.entries()){
      row.classList.toggle('expected',clip.label===i);
      for(const [j,el] of boxes.entries()){
        const v=(j?s?.b:s?.a)?.data[i],best=s?.pick?.data[j]===i;
        const name=(j?t('Regional','分段'):t('Whole','整词'))+' · '+words[i];
        el.disabled=v==null;
        el.title=v==null?name:name+' · '+v+' · '+t('Inspect these weights','检查这一列的参数');
        el.setAttribute('aria-label',el.title);
        el.lastChild.textContent=v==null?'—':score(v);
        el.classList.toggle('winner',best);
        const bar=el.firstChild,percent=(v||0)*49/max;
        bar.style.width=Math.abs(percent)+'%';bar.style.left=(50+Math.min(percent,0))+'%';
        bar.classList.toggle('negative',v<0);
      }
    }
    $('.dig-score-note').textContent=show?(reverse?t('Reversed H · Select a score to see its weights.','H 已倒序 · 点击分数查看参数。'):
      t('Signed scores · Select a number to inspect its weights.','点积可正可负 · 点击分数查看参数。')):
      t('The two matrices are evaluated after pooling.','汇总特征后，两套回归矩阵才开始打分。');
  };
}

export async function mount(context){
  const {tr:t,signal}=context;
  const query=new URLSearchParams(location.search);
  const {words,clips}=JSON.parse(text(await read('samples/clips.json',signal)));
  const choices=new Map(clips.map(r=>[String(r.id),r]));
  const load=async row=>({...row,...decode(await read('samples/'+row.id+'.wav',signal,row.sha))});
  let clip=await load(choices.get(query.get('digClip'))||clips[0]);
  if(signal.aborted)return;
  const trace=program(t),map=new Map(trace.lines.map(a=>[a[0],a]));
  const note=t('Try #56 and #450, both labeled 发展. Inspect the four calls to block, or open a local WAV of one Chinese word. Audio stays on this device.',
    '对比同为「发展」的第 56 和 450 条，查看四次 block 调用。也可打开本地单词 WAV，录音只在本机处理。');
  const flipped=t('Diagnostic only. H reverses after all frame features are computed. The sound stays unchanged. Try #35 and compare both scores.',
    '诊断模式。计算逐帧特征后，将 H 的 28 行倒序，原声不变。试试第 35 条，比较两种打分。');
  let reverse=query.get('digReverse')==='1';
  view(context,{
    id:'algodig',link:root+'README.md',style:new URL('style.css',import.meta.url),
    loading:t('Loading the Fisher classifiers, NumPy and SciPy…','正在加载 Fisher 分类器、NumPy 和 SciPy…'),
    note:reverse?flipped:note,followFiles:true,delay:300,chunk:32,
    top:'<span class="dig-picker"></span>'+selector('clip',t('Recording','录音')),html:markup(t),
    traceNote:t('Each row is an actual Python stop. › shows calls between stops. Select any of the four block returns to compare windows.',
      '每行都是 Python 的实际停点。› 是停点间的调用路径。选取四次 block 返回中的任意一次，查看对应区间。'),
    bind(api){
      const {$,all,bench}=api,select=$('.dig-clip'),order=$('.dig-order'),button=$('.dig-listen'),
        group=$('.dig-group'),canvas=$('.dig-map canvas'),track=$('.dig-wave canvas'),needle=$('.dig-wave i');
      const weights=inspector(api,words);
      const scores=scoresView(api,words,(k,i)=>tab('weights',k,i));
      let locked=true,ticket=0,errorTimer=0,frames=[],frame=null,pane='',cursor=-1,hit=null;
      let audio,source=null,raf=0,autoGroup=true;
      $('.dig-picker').replaceWith(api.speechPicker('algodig'));
      for(const [k,title] of [['fixed',t('Region helps','分段改对')],['broken',t('Region hurts','分段改错')],
        ['miss',t('Both miss','两版均错')],['both',t('Both correct','两版均对')]]){
        const g=document.createElement('optgroup');g.label=title;
        for(const r of clips)if(r.role===k)
          g.append(new Option('#'+r.id+' · '+words[r.label]+t(' '+gloss[r.label],''),String(r.id)));
        select.append(g);
      }
      order.add(new Option(t('Original order','原始顺序'),'forward'));
      order.add(new Option(t('Reverse H','H 倒序'),'reverse'));
      for(let i=1;i<=24;i++)group.add(new Option('G'+i,String(i-1)));
      group.onchange=()=>{api.pause();cursor=-1;autoGroup=false;draw()};
      order.title=flipped;
      const config=()=>({mono:clip.mono,rate:clip.rate,reverse});
      function sync(){
        select.querySelector('[value="file"]')?.remove();
        if(clip.id==='file')select.add(new Option(t('Local WAV','本地 WAV'),'file'));
        select.value=String(clip.id);
        order.value=reverse?'reverse':'forward';
        const url=new URL(location.href);
        if(clip.id==='file')url.searchParams.delete('digClip');
        else url.searchParams.set('digClip',String(clip.id));
        if(reverse)url.searchParams.set('digReverse','1');
        else url.searchParams.delete('digReverse');
        history.replaceState(null,'',url);
        $('.dig-wave span').textContent=(clip.rate/1000)+' kHz · '+(clip.mono.length/clip.rate).toFixed(2)+' s';
        $('.dig-truth').textContent=words[clip.label]||t('Local WAV','本地 WAV');
        api.note(reverse?flipped:clip.id==='file'?t('Closed set. Any valid input is assigned one of ten words. Your audio stays on this device.',
          '即使录音不在词表中，程序也会选出十个词之一。音频只在本机处理。'):note);
        bench.dataset.digClip=clip.id;
        bench.dataset.digOrder=order.value;
      }
      function lock(value){
        locked=value;
        for(const el of [select,button,order,$('.dig-open')])el.disabled=value;
      }
      function warn(message=''){
        const el=$('.dig-alert');
        clearTimeout(errorTimer);el.hidden=!message;el.textContent=message;
        if(message)errorTimer=setTimeout(()=>warn(),5700);
      }
      function stop(){
        cancelAnimationFrame(raf);needle.hidden=true;
        if(source){source.onended=null;source.stop();source.disconnect();source=null}
        button.textContent=t('▶ Listen','▶ 试听');
      }
      button.title=t('Play the original audio. This pauses execution.','试听原声，同时暂停模型执行。');
      button.onclick=async()=>{
        if(source){stop();return}
        api.pause();warn();
        try{
          audio??=new AudioContext();
          if(audio.state!=='running')await audio.resume();
          if(signal.aborted||source||locked)return;
          const data=audio.createBuffer(1,clip.mono.length,clip.rate);
          data.copyToChannel(Float32Array.from(clip.mono),0);
          source=audio.createBufferSource();source.buffer=data;source.connect(audio.destination);
          button.textContent=t('■ Stop','■ 停止');
          source.onended=stop;
          const start=audio.currentTime;source.start();
          needle.hidden=false;
          function move(){
            needle.style.left=Math.min(100,(audio.currentTime-start)/data.duration*100)+'%';
            if(source)raf=requestAnimationFrame(move);
          }
          move();
        }catch{stop();warn(t('This browser could not play the recording.','浏览器未能播放录音。'))}
      };
      async function change(get){
        const id=++ticket;
        stop();api.pause();lock(true);warn();
        try{
          const next=await get();
          if(signal.aborted||ticket!==id)return;
          clip=next;sync();lock(false);
          api.start(config(),!matchMedia('(prefers-reduced-motion: reduce)').matches);
        }catch(err){
          if(signal.aborted||ticket!==id)return;
          select.value=String(clip.id);lock(false);
          warn(err.message==='clip'?t('Recording failed its download or integrity check.','录音下载或校验失败。'):
            t('Choose one non-silent WAV, 25 ms–6 s. Use mono or stereo PCM16/24/32 or float32, 8–96 kHz.',
              '请选择 25 毫秒至 6 秒的非静音 WAV。支持单声道或双声道，PCM16/24/32 或浮点 32，常见 8–96 kHz 采样率。'));
        }
      }
      select.onchange=()=>change(()=>load(choices.get(select.value)).catch(()=>{throw Error('clip')}));
      order.onchange=()=>{
        reverse=order.value==='reverse';change(()=>clip);
      };
      $('.dig-open').title=t('Single-word WAV · 25 ms–6 s · PCM16/24/32 or float32 · local only',
        '单个词的 WAV · 时长 25 毫秒至 6 秒 · PCM16/24/32 或浮点 32 · 仅本机');
      $('.dig-open').onclick=()=>{stop();api.pause();$('.dig-file').click()};
      $('.dig-file').onchange=e=>{
        const file=e.target.files?.[0];e.target.value='';
        if(file)change(async()=>{
          if(file.size>maxBytes)throw Error('size');
          return {id:'file',...decode(new Uint8Array(await file.arrayBuffer()))};
        });
      };
      function tab(key,kind,word){
        api.pause();pane=key;
        if(key==='weights')weights.paint(frame,kind||'b',word??frame?.pick?.data[1]??0);
        if(key==='signal'&&frame?.a)api.findVisit(e=>e.kind==='regional');
        if(key==='scores'&&!frame?.a&&frames.at(-1)?.pick)api.forwardTo(e=>e.last);
        draw();
      }
      for(const el of all('[data-dig]'))el.onclick=()=>tab(el.dataset.dig);
      $('.dig-jump').onclick=()=>{pane='';api.forwardTo(e=>e.last)};
      canvas.onclick=e=>{
        if(!hit?.pick)return;
        api.pause();
        const r=canvas.getBoundingClientRect();
        cursor=hit.pick(e.clientX-r.left,e.clientY-r.top);draw();
      };
      canvas.onkeydown=e=>{
        if(!hit?.pick)return;
        const d={ArrowUp:1,ArrowDown:-1,ArrowLeft:-hit.ny,ArrowRight:hit.ny}[e.key];
        if(!d)return;
        api.pause();e.preventDefault();cursor=Math.max(0,Math.min(hit.nx*hit.ny-1,hit.index+d));draw();
      };
      function draw(){
        if(signal.aborted||!clip)return;
        const e=frame?.e;
        const panel=pane||(frame?.a?'scores':'signal');
        waveform(track,clip,frame);
        for(const [i,name] of ['whole','regional'].entries()){
          const el=$('.dig-'+name);
          const picked=frame?.pick?.data[i],sc=frame?.[i?'b':'a'];
          el.textContent=picked!=null?words[picked]:sc?t('Scored','已打分'):'—';
          el.dataset.match=picked!=null&&clip.label!=null?String(picked===clip.label):'';
        }
        for(const el of all('[data-dig]'))el.setAttribute('aria-pressed',String(el.dataset.dig===panel));
        for(const el of all('[data-dig-pane]'))el.hidden=el.dataset.digPane!==panel;
        if(panel==='weights'){weights.paint(frame);return}
        if(panel==='scores'){scores(frame,clip,reverse);return}
        group.hidden=!['contributions','reverse','z'].includes(e?.kind);
        if(!group.hidden&&autoGroup){
          let strongest=0;
          for(let i=1;i<e.data.length;i++)if(Math.abs(e.data[i])>Math.abs(e.data[strongest]))strongest=i;
          group.value=String(Math.floor(strongest/(e.kind==='z'?20:41))%24);
        }
        group.title=t('Showing one of 24 Gaussians. The largest absolute entry is selected initially.',
          '显示 24 个高斯分量中的一个，默认选中绝对值最大项所在分量。');
        const title=e?map.get(e.pos)[1]:t('Input waveform','输入波形');
        $('.dig-line strong').textContent=title;
        $('.dig-line span').textContent=e?.kind==='block'?windows(e.start,t):e?e.shape.join(' × '):clip.mono.length+t(' samples',' 采样点');
        hit=matrix(canvas,clip,frame,cursor,Number(group.value),t);
        $('.dig-under output').textContent=hit?.label||'';
        $('.dig-under span').textContent=hit?.pick?(e.kind==='power'?t('log scale','对数着色'):t('Select a cell','可点选色块')):
          e?.kind==='valid'||e?.kind==='crop'?'8 ms':t('Time →','时间 →');
        canvas.tabIndex=hit?.pick?0:-1;
        canvas.setAttribute('role',hit?.pick?'slider':'img');
        canvas.setAttribute('aria-label',title+' · '+(hit?.label||''));
        if(hit?.pick){
          canvas.setAttribute('aria-valuemax',String(hit.nx*hit.ny-1));
          canvas.setAttribute('aria-valuenow',String(hit.index));canvas.setAttribute('aria-valuetext',hit.label);
        }else for(const key of ['aria-valuemax','aria-valuenow','aria-valuetext'])canvas.removeAttribute(key);
      }
      lock(true);select.value=String(clip.id);
      const resize=new ResizeObserver(draw);resize.observe($('.dig-body'));
      signal.addEventListener('abort',()=>{ticket++;stop();audio?.close();clearTimeout(errorTimer);resize.disconnect()},{once:true});
      return {
        files(info){
          info.files['infer.py'].title=t('infer.py · adapter','infer.py · 适配器');
          info.files['bridge.py'].title=t('bridge.py · trace','bridge.py · 追踪');
          return info.files;
        },
        ready(info){weights.prepare(info);sync();lock(false);return config()},
        program(){frames=[];frame=null;pane='';cursor=-1;autoGroup=true;group.value='0';stop();return trace},
        value:e=>readout(e,t,words),
        received(e){
          if(e.file!==map.get(e.pos)?.[3])throw Error('Source correspondence failed at '+e.file+' L'+e.pos);
          e.visit=frames.length;
          frames.push({...frames.at(-1),e,[e.kind]:e});
        },
        resume(){pane='';stop()},
        paint(e){
          if(frame?.e!==e)cursor=-1;
          frame=e?frames[e.visit]:null;
          bench.dataset.digKind=e?.kind||'';
          bench.dataset.digLine=e?.pos||0;
          bench.dataset.digFile=e?.file||'';
          bench.dataset.digVisit=e?.visit??-1;
          bench.dataset.digBlock=e?.start??'';
          if(frame?.a&&pane==='signal')pane='';
          draw();
        }
      };
    }
  });
}
