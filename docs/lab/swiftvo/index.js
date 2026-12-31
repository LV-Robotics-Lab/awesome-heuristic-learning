import {view} from '../program-view/view.js?v=vo1';
import {campus,local} from './input.js';
import {source} from './pin.js';
import {definition,value,observe,deg,fmt,titles} from './program.js';
import {selection,cell,indexOf,reader,camera,patches,trajectory} from './plots.js';
import {top,template,license} from './template.js';

function table(el,labels){
  return labels.map(label=>{
    const r=el.insertRow();r.insertCell().textContent=label;
    return [r.insertCell(),r.insertCell()];
  });
}
function reference(frame){return frame.relative_camera_x_z_yaw}
function poseText(x){
  return 'X '+fmt(x?.[0])+' · Z '+fmt(x?.[1])+' · '+(x?deg(x[2]).toFixed(2)+'°':'—');
}
export function mount(context){
  const {tr:t,signal}=context;
  view(context,{
    id:'swiftvo',style:new URL('./style.css',import.meta.url),link:source,chunk:44,delay:55,
    html:template(t),top:top(t),note:'',
    loading:t('Verifying SwiftVO and loading NumPy…','校验 SwiftVO 并加载 NumPy…'),
    bind(api){
      const {$,all,bench}=api;
      const mode=$('.vo-mode'),select=$('.vo-frame'),lag=$('.vo-lag'),file=$('.vo-file'),gate=$('.vo-gate');
      const slider=$('.vo-terms input'),screen=$('.vo-view'),older=$('.vo-old'),headnames=titles(t);
      let preset,stream,events=[],current,imageAt,detail=false,pane=0,live=false,
        hover=[261,174],head=null,parameter=null,past=false,token=0,timer,loading=true;
      const matrices=table($('.vo-positions tbody'),['X','Z',t('Yaw','航向')]);
      const termRows=table($('.vo-coeff tbody'),[
        t('Packed bytes','打包字节'),t('Decoded index','解码编号'),t('Coefficient','系数'),
        t('Feature','特征'),t('Contribution','贡献'),t('Running value','累计值')]);
      mode.add(new Option(t('Sequence','整段执行'),'stream'));
      mode.add(new Option(t('Inspect frame','单帧逐行'),'detail'));
      lag.add(new Option(t('Follow step','跟随计算'),'auto'));
      lag.add(new Option(t('Dense · 1','细网格 · 1'),'0'));
      for(const n of [1,4,12])lag.add(new Option(t('Lag ','回看 ')+n,String(n)));
      function request(original=false){
        const q=new URL(location.href);
        q.searchParams.delete('voFrame');
        if(original)q.searchParams.set('voFrame',original);
        history.replaceState(null,'',q);
      }
      function message(text=''){
        const e=$('.vo-error');e.textContent=text;e.hidden=!text;
        clearTimeout(timer);if(text)timer=setTimeout(()=>message(),4600);
      }
      function note(){
        const local=stream?.source==='local';
        const prefix=live?t('Pauses inside Agent.step. ','在 Agent.step 内部暂停。'):
          t('Review of a completed run. ','整段计算完成后回看。');
        api.note(prefix+(local?t('Local RGB sequence in filename order. Positions use native units.','本机 RGB 图片按文件名排序。位移为算法自身单位。'):
          t('VBR Campus 1 · 25 resized frames. Independent short segment, no full-route score.',
            'VBR Campus 1 的 25 张缩放图像。仅核验这一小段，不评价完整路线。')));
        if(!local){
          const a=document.createElement('a');a.href=license;a.target='_blank';a.rel='noreferrer';
          a.textContent=' · © RVP Group · CC BY-SA 4.0';$('.blurb').append(a);
        }
      }
      function wait(text,error=false){
        loading=!!text;gate.hidden=!text;
        gate.querySelector('p').textContent=text;$('.vo-retry').hidden=!error;
        mode.disabled=select.disabled=loading;
        $('.vo-open').disabled=loading&&!error;
      }
      function start(k=-1,auto=true){
        if(loading||!stream)return;
        detail=k>=0;
        request(detail&&stream.source==='vbr'?stream.frames[k].index:false);
        mode.value=detail?'detail':'stream';past=false;
        message();note();tab(0);
        api.start({pixels:stream.pixels,target:k},auto&&!matchMedia('(prefers-reduced-motion: reduce)').matches);
      }
      function show(data,original=false){
        current=null;stream=data;imageAt=reader(data.pixels);
        select.replaceChildren();
        data.frames.forEach((f,k)=>select.add(new Option('#'+f.index,k)));
        const choice=Number(new URL(location.href).searchParams.get('voFrame'));
        const n=original?data.frames.findIndex(f=>f.index===choice):-1;
        lag.value='auto';wait('');start(n);
      }
      async function load(files,original=false){
        const epoch=++token;
        api.pause();wait(t('Reading RGB frames…','读取连续图像…'));
        function progress(i,n){
          if(epoch===token&&!signal.aborted)gate.querySelector('p').textContent=t('Checking frames ','核对图片 ')+i+' / '+n;
        }
        try{
          const data=files?await local(files,signal,progress):preset||await campus(signal,progress);
          if(signal.aborted||epoch!==token)return;
          if(!files)preset=data;
          show(data,original);
        }catch(err){
          if(signal.aborted||epoch!==token)return;
          if(stream){wait('');message(t('Input unchanged. ','保留原输入。')+err.message)}
          else wait(t('Could not verify the inputs. Retry or open your own frames. ',
            '输入校验失败。可重试或打开自己的图片。')+err.message,true);
        }
      }
      function tab(k){
        pane=k;
        if(k>=2)api.pause();
        for(const b of all('.vo-tabs button'))b.setAttribute('aria-pressed',String(+b.dataset.tab===k));
        for(const el of all('.vo-page'))el.hidden=+el.dataset.pane!==k;
        paint();
      }
      for(const b of all('.vo-tabs button'))b.onclick=()=>tab(+b.dataset.tab);
      mode.onchange=()=>start(mode.value==='detail'?current?.frame??0:-1);
      select.onchange=()=>start(+select.value);
      lag.onchange=()=>{api.pause();past=false;paint()};
      older.onclick=()=>{api.pause();past=!past;paint()};
      $('.vo-retry').onclick=()=>load(null,true);
      $('.vo-restore').onclick=()=>load(null);
      $('.vo-open').onclick=()=>{api.pause();file.click()};
      file.onchange=()=>{const files=[...file.files];file.value='';if(files.length)load(files)};
      function point(x,y){
        api.pause();hover=[Math.max(0,Math.min(511,x)),Math.max(0,Math.min(287,y))];paint();
      }
      screen.onclick=event=>{
        const r=screen.getBoundingClientRect();
        point(512*(event.clientX-r.left)/r.width,288*(event.clientY-r.top)/r.height);
      };
      const matches=()=>selection(current,lag.value==='auto'?null:+lag.value);
      screen.onkeydown=e=>{
        const {sx,sy}=matches();
        const move={ArrowLeft:[-sx,0],ArrowRight:[sx,0],ArrowUp:[0,-sy],ArrowDown:[0,sy]}[e.key];
        if(move){e.preventDefault();point(hover[0]+move[0],hover[1]+move[1])}
      };
      function chooseWeight(k){
        api.pause();parameter=Math.min(+slider.max,Math.max(0,k));paint();
      }
      slider.oninput=()=>chooseWeight(+slider.value);
      $('.vo-back').onclick=()=>chooseWeight(+slider.value-1);
      $('.vo-ahead').onclick=()=>chooseWeight(+slider.value+1);
      for(const b of all('.vo-heads button'))b.onclick=()=>{
        api.pause();head=+b.dataset.head;parameter=0;paint();
      };
      $('.vo-source').onclick=()=>{api.pause();api.detail('swiftvo.py',216)};
      signal.addEventListener('abort',()=>{++token;clearTimeout(timer)},{once:true});

      function showCamera(k){
        const m=matches(),i=indexOf(...hover,m),spot=cell(m,i);
        const at=past?m.previous:k;
        camera(screen,imageAt(at),m,spot,past);
        patches($('.vo-crops'),imageAt(m.previous),imageAt(k),m,spot);
        screen.setAttribute('aria-valuemax',m.rows*m.cols-1);screen.setAttribute('aria-valuenow',i);
        const a=stream.frames[m.previous].index,b=stream.frames[k].index;
        older.setAttribute('aria-pressed',String(past));older.textContent=past?t('Current','当前帧'):t('Previous','对照帧');
        $('.vo-watermark').textContent='#'+stream.frames[at].index+' · '+m.rows+' × '+m.cols;
        $('.vo-pair').textContent='#'+a+' → #'+b+(k<m.delay?t(' · padded',' · 补首帧'):'');
        const delta=$('.vo-offset'),confidence=$('.vo-vote');
        if(m.measured){
          delta.textContent='Δx '+spot.dx.toFixed(2)+(m.lag?'':' · Δy '+spot.dy)+' px';
          confidence.textContent='['+(i/m.cols|0)+','+i%m.cols+'] · j '+spot.j+' · w '+fmt(spot.weight,3);
          confidence.title=t('Peak candidate and relative weight','峰值候选与相对权重')+' · '+spot.weight;
          delta.title='-512z = '+spot.dx+(spot.fit==null?'':' · '+t('Adjusted','校正后')+' '+(-512*spot.fit));
        }else{
          delta.textContent=current.offset?'h = '+current.offset.join(' '):t('Waiting for the match','等待匹配');
          confidence.textContent=t('Select a region in the image.','可点选画面区域。');confidence.title=delta.title='';
        }
        screen.setAttribute('aria-valuetext',delta.textContent+' '+confidence.textContent);
        bench.dataset.voLag=m.lag;bench.dataset.voCell=i;bench.dataset.voSeen=at;
      }
      function showPath(){
        const count=current.track.length,vbr=stream.source==='vbr';
        const gt=vbr?stream.frames.slice(0,count).map(reference):[];
        const charts=all('.vo-charts canvas');
        trajectory(charts[0],current.track,'#84e3bd');trajectory(charts[1],gt,'#ffac77');
        charts[1].hidden=!vbr;$('.vo-gtname').hidden=!vbr;
        const last=current.track.at(-1),ref=gt.at(-1);
        $('.vo-positions th:last-child').hidden=!vbr;
        matrices.forEach((row,i)=>row.forEach((cell,j)=>{
          const v=(j?ref:last)?.[i];
          cell.hidden=j===1&&!vbr;
          cell.textContent=v==null?'—':i===2?deg(v).toFixed(3)+'°':v.toFixed(5);
          cell.title=v==null?'':String(v);
        }));
        $('.vo-unit').textContent=vbr?t('Each plot fits its own scale. Camera reference in meters. No trajectory alignment or scale fit.',
          '两图各自缩放。相机参考位移单位为米。未做轨迹对齐或尺度拟合。'):
          t('Local frames have no reference poses. X and Z use native units.','本机输入没有参考位姿，X 与 Z 为算法自身单位。');
        const v=current.motion||current.raw;
        $('.vo-correction').textContent=v?(current.motion?t('Corrected','已校正'):t('Raw fit','原始拟合'))+
          ' · g '+fmt(v[0])+' · h '+fmt(v[1])+' · l '+fmt(v[2]):'g — · h — · l —';
      }
      function showTerms(){
        const n=head??Math.max(0,current.heads.length-1),group=current.heads[n],len=group?.terms.length||0;
        const i=Math.max(0,Math.min(len-1,parameter??len-1));
        all('.vo-heads button').forEach((b,j)=>{
          b.setAttribute('aria-pressed',String(j===n));b.disabled=!current.heads[j];
        });
        slider.max=Math.max(0,len-1);slider.value=i;slider.disabled=!len;
        $('.vo-back').disabled=i===0;$('.vo-ahead').disabled=i+1>=len;
        $('.vo-at').textContent=len?(i+1)+' / '+group.size:'—';
        $('.vo-residual').textContent=len?headnames[n]+' · '+fmt(group.before,6)+' → '+fmt(group.terms.at(-1)[3],6):
          t('Run to the decoder to inspect coefficients.','运行到参数解码步骤后可查看各项。');
        const term=group?.terms[i],previous=group?.terms[i-1]?.[3]??group?.before;
        const values=term?[[term[4],term[5],term[6]].filter(x=>x!=null).join(' '),
          term[1],term[2],term[0],term[3]-previous,term[3]]:[];
        termRows.forEach(([a,b],j)=>{
          const v=values[j];a.parentNode.lastChild.hidden=true;
          a.textContent=v==null?'—':j<2?v:fmt(v,8);a.title=v==null?'':String(v);
        });
      }
      function paint(){
        if(!stream||!current)return;
        const k=current.frame,item=stream.frames[k];
        $('.vo-count').textContent=(k+1)+' / '+stream.frames.length;
        select.value=k;
        $('.vo-origin').textContent=stream.source==='vbr'?'VBR · Campus 1':item.file;
        $('.vo-time').textContent=item.stamp_ns!=null?(item.stamp_ns/1e9).toFixed(9)+' s':t('Local RGB','本机 RGB');
        if(pane===0)showCamera(k);
        else if(pane===1)showPath();
        else if(pane===2)showTerms();
        const n=current.track.length-1;
        $('.vo-foot span').textContent=n<0?t('Pose','位姿'):t('Pose #','位姿 #')+stream.frames[n].index;
        $('.vo-foot output').textContent=poseText(current.track.at(-1));
        $('.vo-foot output').title=current.track.at(-1)?.join(' / ')||'';
      }
      tab(0);
      return {
        files:info=>info.files,
        ready(info){
          live=info.live;
          queueMicrotask(()=>load(null,true));return null;
        },
        program(c){
          events=[];current=null;head=parameter=null;past=false;
          return definition(c,t);
        },
        value:e=>value(e,t,stream.frames[e.frame].index),
        received(e){
          e.seq=events.length;events.push(observe(events.at(-1),e));
        },
        paint(e,c){
          if(!c)return;
          const index=e?.frame??Math.max(0,c.target);
          if(current?.frame!==index)past=false;
          current=e?events[e.seq]:{frame:index,track:[],pairs:{},heads:[]};
          bench.dataset.voFrame=index;
          bench.dataset.voLine=e?.pos||0;
          bench.dataset.voKind=e?.kind||'';
          bench.dataset.voDetail=String(c.target>=0);
          bench.dataset.voPoses=current.track.length;
          bench.dataset.voLive=String(live);
          paint();
        }
      };
    }
  });
}
