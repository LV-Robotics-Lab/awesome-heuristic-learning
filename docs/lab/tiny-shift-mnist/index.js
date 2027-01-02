import {view} from '../program-view/view.js?v=line2';
import {graphic,sketch} from '../kori-digits/draw.js';
import {dataset} from '../mnist/test-set.js';
import {base} from './runtime.js';
import {guide,sourceLine,sign,value} from './guide.js';
import {cropped,plot,weightView} from './plots.js';

const id='tiny-shift-mnist',models=[358,339,299,260];
const points=Array.from({length:81},(_,i)=>[i%9-4,Math.floor(i/9)-4]);
const offsets=points.slice().sort(([x,y],[a,b])=>(x*x+y*y)-(a*a+b*b));
const address=([x,y])=>(y+4)*9+x+4;
const coord=(x,y)=>'x '+sign(x)+'   y '+sign(y);

function elements(t){
  return `<div class="ts-study">
    <div class="ts-tiles">
      <figure><figcaption class="ts-input-title"></figcaption><canvas class="ts-input" aria-label="${t('Draw a digit','手写数字')}"></canvas></figure>
      <figure><figcaption class="ts-shift-title"></figcaption><canvas class="ts-shift"></canvas></figure>
    </div>
    <div class="ts-transform"><div><span></span><output></output></div><canvas class="ts-plot"></canvas></div>
    <div class="ts-trials">
      <div class="ts-trials-head"><span>${t('Predictions','各位置预测')}</span><output></output></div>
      <div class="ts-board"><div class="ts-grid" role="group" aria-label="${t('Select a translation','选择平移量')}"></div></div>
      <div class="ts-legend"><span>${t('Match','相同')}</span><span>${t('Miss','不同')}</span><span>${t('Clipped','截断')}</span></div>
    </div>
    <div class="ts-line" role="status"></div>
    <div class="ts-actions">
      <button class="ts-draw">${t('Draw','手写')}</button>
      <button class="ts-index">${t('Test image','测试图')} #</button>
      <button class="ts-inspect">${t('Bytes','字节')}</button>
      <button class="ts-jump">${t('First change','首次变化')}</button>
    </div></div>
    <dialog class="ts-dialog ts-weights">
      <form method="dialog"><strong>${t('One byte, ten weights','一个字节，十个权重')}</strong><button aria-label="${t('Close','关闭')}">×</button></form>
      <pre></pre><div class="ts-position"><output></output><input type="range" min="0" step="1" aria-label="${t('Byte index','字节索引')}"></div>
      <div class="ts-bytegrid"></div>
      <p>${t('Slide to inspect a column of W. Each row uses a different power of the same byte, with signed 64-bit overflow.','拖动查看 W 的任意一列。各行对同一个字节取不同的幂，按 64 位有符号整数处理溢出。')}</p>
    </dialog>
    <dialog class="ts-dialog ts-dataset">
      <form method="dialog"><strong>MNIST · 10,000</strong><button aria-label="${t('Close','关闭')}">×</button></form>
      <p>${t('Enter a test image index from 0 to 9,999. The first request downloads and verifies the original 1.6 MB test set.','输入测试图片编号 0 到 9,999。首次使用会下载并核对约 1.6 MB 的测试集。')}</p>
      <form class="ts-search"><input type="number" inputmode="numeric" min="0" max="9999" step="1" required aria-label="${t('Image index','图片编号')}"><button>${t('Run','运行')}</button></form>
      <output role="status"></output>
    </dialog>`;
}
export function mount(c){
  const {tr:t,signal}=c,params=new URLSearchParams(location.search);
  const list=window.catalog.samples;
  const size=Number(params.get('tsBytes')),n0=models.includes(size)?size:358;
  const selected=params.has('tsImage')?Number(params.get('tsImage')):259;
  const startAt=params.has('tsX')&&params.has('tsY')?offsets.findIndex(([x,y])=>x===+params.get('tsX')&&y===+params.get('tsY')):-1;
  view(c,{id,worker:new URL('./worker.js',import.meta.url),style:new URL('./style.css',import.meta.url),
    top:'<i class="ts-picker"></i><select class="ts-model" aria-label="'+t('Classifier size','分类器大小')+'"></select>'+
      '<select class="ts-image" aria-label="'+t('Digit or test index','数字及测试编号')+'"></select>',
    html:elements(t),link:base+'phase358.py',showInitial:true,cycles:true,followFiles:true,chunk:98,seekChunk:28,
    loading:t('Loading NumPy and checking all four programs…','加载 NumPy，核对四份原始程序…'),
    note:t('Each square runs the same classifier on a shifted image. Select a square to see the pixels it lost. You can also draw on the left.','每格用同一程序识别一个平移位置。点选可看被截断的像素，也可以在左侧直接手写。'),
    traceNote:t('Each cycle is one image. The first operation prepares the crop. Line 7 is expanded in evaluation order. Original shows the exact bytes.','每轮对应一张图。第一步在测试环境里平移，第 7 行按实际求值顺序展开。原始代码保留完整字节串。'),
    bind(a){
      const {$}=a;
      $('.ts-picker').replaceWith(c.digitPicker(id));
      const sizes=$('.ts-model'),images=$('.ts-image'),input=$('.ts-input'),shifted=$('.ts-shift'),plotBox=$('.ts-plot');
      const jump=$('.ts-jump'),draw=$('.ts-draw'),test=$('.ts-dataset'),inspect=$('.ts-inspect'),index=$('.ts-index');
      const initialList=[list.find(d=>d.index===259),...list.filter(d=>d.index!==259)];
      for(const n of models)sizes.add(new Option(n+' B',n));
      sizes.value=n0;
      const labels=d=>t('Digit ','数字 ')+d.label+'  ·  #'+d.index;
      for(const d of initialList)images.add(new Option(labels(d),d.index));
      images.add(new Option(t('My digit','我的手写'),'ink'));
      let files,current=null,config=null,allData=null,dataRequest=null,frame,cache=[],model;
      let firstChange=-1,epoch=0,live=false;
      const setStatus=text=>{$('.ts-line').textContent=text};
      function toggle(b){
        for(const el of [sizes,images,index,inspect,draw])el.disabled=!b;
      }
      toggle(false);
      const cells=points.map(([x,y])=>{
        const btn=document.createElement('button');
        const at=offsets.findIndex(([a,b])=>x===a&&y===b);
        btn.type='button';btn.dataset.at=at;btn.title=coord(x,y);
        if(!x&&!y)btn.className='ts-centre';
        btn.setAttribute('aria-label',btn.title);
        btn.onclick=()=>{
          if(config&&a.seekTo(e=>e.at===at&&e.cycleEnd))save(at);
        };
        $('.ts-grid').append(btn);return btn;
      });
      function save(at=-1){
        const url=new URL(location.href);
        for(const k of ['tsImage','tsBytes','tsX','tsY'])url.searchParams.delete(k);
        if(current?.index!=null)url.searchParams.set('tsImage',current.index);
        if(+sizes.value!==358)url.searchParams.set('tsBytes',sizes.value);
        if(at>=0&&current?.index!=null){
          url.searchParams.set('tsX',offsets[at][0]);url.searchParams.set('tsY',offsets[at][1]);
        }
        history.replaceState(null,'',url);
      }
      const settings=d=>({n:+sizes.value,pixels:d.pixels,offsets,label:d.label});
      function apply(d,auto=true){
        current=d;images.value=d.index??'ink';draw.textContent=d.index!=null?t('Draw','手写'):t('Clear','清空');
        if(d.index!=null)brush.stop();
        if(auto){save();a.start(settings(d))}
        return settings(d);
      }
      const brush=sketch(input,()=>{
        epoch++;current=null;draw.textContent=t('Clear','清空');images.value='ink';save();a.edit();
      },pixels=>apply({pixels}));
      draw.onclick=()=>brush.clear();
      images.onchange=()=>{
        epoch++;
        if(images.value==='ink'){brush.clear();return}
        const i=+images.value;
        apply(list.find(e=>e.index===i)||row(i));
      };
      sizes.onchange=()=>{if(current)apply(current);else save()};
      jump.onclick=()=>{if(firstChange>=0&&a.seekTo(e=>e.at===firstChange&&e.cycleEnd))save(firstChange)};
      inspect.onclick=()=>{a.pause();weightView($('.ts-weights'),model,t)};
      function row(i){return {index:i,label:allData.labels[i],pixels:allData.images.slice(i*784,(i+1)*784)}}
      const search=$('.ts-search'),field=search.querySelector('input'),notice=test.querySelector('output');
      index.onclick=()=>{
        a.pause();field.value=current?.index??0;notice.textContent='';test.showModal();field.select();
      };
      test.onclose=()=>{epoch++;search.querySelector('button').disabled=false};
      async function load(index,autojump=false){
        const token=++epoch;
        search.querySelector('button').disabled=true;
        const loading=t('Loading image #','正在加载图片 #')+index+'…';
        if(!autojump)notice.textContent=loading;else setStatus(loading);
        try{
          dataRequest??=dataset(signal);allData=await dataRequest;
          if(signal.aborted||epoch!==token)return;
          const d=row(index);
          if(test.open)test.close();
          if(!list.some(s=>s.index===index)){
            while(images.options.length>initialList.length+1)images.remove(initialList.length+1);
            images.add(new Option(labels(d),index));
          }
          apply(d);
          if(autojump&&startAt>=0)a.seekTo(e=>e.at===startAt&&e.cycleEnd);
        }catch(error){
          dataRequest=null;
          if(signal.aborted||epoch!==token)return;
          const msg=t('Could not load the test set. The 15 built-in images are available.','无法载入测试集。仍可使用 15 张内置图。');
          if(autojump){notice.textContent=msg;field.value=index;test.showModal()}else notice.textContent=msg;
        }finally{if(epoch===token)search.querySelector('button').disabled=false}
      }
      search.onsubmit=event=>{event.preventDefault();load(+field.value)};
      const resize=new ResizeObserver(()=>{if(live)plot(plotBox,frame,cache[frame?.at])});
      resize.observe(plotBox);
      signal.addEventListener('abort',()=>{resize.disconnect();live=false},{once:true});
      function paint(e,d){
        config=d;frame=e;
        const at=e?.at??-1,ready=e?.cycleEnd?at+1:Math.max(0,at);
        const match=d?.label??(ready?cache[0][14]?.label:null);
        const batch=at<0?null:cache[at],v=batch?.[1];
        $('.ts-input-title').textContent=d?.label!=null?t('Label ','标签 ')+d.label:t('Draw here','在此书写');
        $('.ts-shift-title').textContent=v?coord(v.dx,v.dy):'x 0   y 0';
        if(d)cropped(input,d.pixels,v?.dx||0,v?.dy||0);
        graphic(shifted,v?.pixels);
        const missing=e?.missing;
        const pos=e?.pos;
        const hint=$('.ts-transform span');
        hint.textContent=e?model.lines[pos-1][1]:t('Input','输入');
        $('.ts-transform output').textContent=e?.value||'';
        plot(plotBox,e,batch);
        let hits=0,defined=0;
        firstChange=-1;
        for(const [k,offset] of offsets.entries()){
          const node=cells[address(offset)],pred=k<ready?cache[k][14]?.label:null;
          const clipped=!!(k<=at&&cache[k]?.[1]?.lost);
          const state=k>=ready?'':pred==null?'empty':pred===match?'ok':'miss';
          if(pred!=null){
            defined++;hits+=pred===match;
            if(firstChange===-1&&cache[0][14]&&cache[0][14].label!==pred)firstChange=k;
          }
          if(node.dataset.verdict!==state||node.dataset.digit!==String(pred)||node.dataset.cut!==String(clipped)){
            node.dataset.verdict=state;node.dataset.digit=String(pred);node.dataset.cut=clipped;
            node.textContent=k>=ready?'':pred??'–';
            const title=coord(...offset)+(pred!=null?' → '+pred:'')+(clipped?t(' · Clipped',' · 有截断'):'');
            node.title=title;node.setAttribute('aria-label',title);
          }
          node.classList.toggle('ts-here',k===at);
        }
        jump.disabled=firstChange<0;
        $('.ts-trials-head output').textContent=hits+' / '+defined;
        const held=d?.label!=null?t(' correct',' 正确'):t(' match centre',' 与中心相同');
        const label=missing?t('No phase reference.','缺少相位参考。'):e?.cycleEnd?t('Read ','识别为 ')+e.label+' · '+v.lost+t(' pixels lost',' 个像素被截断'):valueOrBlank(v);
        const more=e?.last?'  ·  '+hits+'/'+defined+held:'';
        setStatus(d?label+more:t('Write on the left and lift to run.','请在左侧手写，抬笔后自动运行。'));
        a.bench.dataset.shift=at>=0?e.dx+','+e.dy:'';
        a.bench.dataset.prediction=e?.cycleEnd?e.label??'': '';
        a.bench.dataset.hits=hits;
        a.bench.dataset.scored=defined;
        a.bench.dataset.done=String(!!e?.last);
      }
      function valueOrBlank(v){return v?v.lost+t(' pixels lost at the edge',' 个像素被边缘截断'):t('Select any position to inspect.','选择任一平移位置查看。')}
      return {
        files:info=>info.files,
        ready(info){
          live=true;files=info.files;toggle(true);
          const bundled=list.find(e=>e.index===selected);
          if(!bundled&&Number.isInteger(selected)&&selected>=0&&selected<10000){
            model=guide(n0,files,t);a.edit();load(selected,true);return null;
          }
          return apply(bundled||initialList[0],false);
        },
        landmark(){return startAt>=0?(e=>e.at===startAt&&e.cycleEnd):null},
        program(d){
          cache=Array.from({length:81},()=>[]);
          model=guide(d.n,files,t);plotBox.dataset.key=model.key;
          $('.original-link').href=base+model.file;
          return {file:model.file,lines:model.lines,size:d.n+' B'};
        },
        sourceLine,statement:i=>model.code[i],value:e=>value(e,t),
        received(e){cache[e.at][e.pos]=e},paint
      };
    }
  });
}
