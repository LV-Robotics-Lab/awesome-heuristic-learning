import {view,tag} from '../program-view/view.js?v=line2';
import {original,verified} from '../upstream.js';
import {guide,source,files,repo,sha} from './guide.js';

const id='pure-hl-mnist',url=n=>new URL(n,import.meta.url);
const root='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/'+id+'/';
const cases=['clean','shift','deform','impulse','combo'];
const lines={
  300:[6,9,13,15,17,19,21,23,80,87,89,91],
  577:[6,28,30,33,35,38,42,45,47,70,73,78,80,87,89,91],
  999:[6,28,30,50,53,56,59,63,66,68,70,76,78,80,83,89,91]
};

function tile(parent,data,w=28,h=28,peak=1,gray=false){
  const c=tag(parent,'canvas');
  c.width=w;c.height=h;
  const g=c.getContext('2d'),img=g.createImageData(w,h);
  for(let i=0;i<data.length;i++){
    const v=data[i],a=Math.min(1,Math.abs(v)/(peak||1));
    const rgb=gray?[255,255,255]:v<0?[255,118,55]:[123,243,202];
    for(let k=0;k<3;k++)img.data[4*i+k]=rgb[k]*(gray?a:Math.sqrt(a));
    img.data[4*i+3]=255;
  }
  g.putImageData(img,0,0);
  return c;
}
function plot(node,e,size){
  const {data,tag:key,shape}=e;
  const n=size===577?3:4;
  const [cols,rows,w=28,h=28]=({
    shifts:[3,3],ordered:[3,3],channels:[3,2],second:[2,3],fft:[2,3,54,28],
    gradient:[2,1],coords:[2,1],skew:[2,1],pools:[n,2],bins:[3,2,n,n],
    features:[1,1,size===300?5:n*n,size===300?5:6],
    bytes:[1,1,size===300?10:size===577?18:24,size===300?10:size===577?12:20],
    base5:[1,1,shape[1],10],base7:[1,1,shape[1],10]
  })[key]||[1,1];
  node.style.gridTemplateColumns='repeat('+cols+',minmax(0,1fr))';
  node.style.gridTemplateRows='repeat('+rows+',minmax(0,1fr))';
  const gray=['shifts','ordered','pixels','clip','blur','trim','mask','mass'].includes(key);
  const peak=data.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
  for(let k=0;k<cols*rows;k++){
    const c=tile(node,data.slice(k*w*h,(k+1)*w*h),w,h,peak,gray);
    if(['features','bytes','base5','base7'].includes(key))c.style.objectFit='fill';
  }
}
function rank(node,costs,digit){
  const peak=Math.max(...costs.map(Math.abs))||1;
  for(const i of costs.map((_,i)=>i).sort((a,b)=>costs[a]-costs[b])){
    const row=tag(node,'div','ph-cost'+(i===digit?' ph-picked':''));
    tag(row,'strong','',i.toString());
    const bar=tag(tag(row,'div'),'i');
    bar.style.width=50*Math.abs(costs[i])/peak+'%';
    bar.style.left=Math.min(50,50+50*costs[i]/peak)+'%';
    tag(row,'output','',costs[i].toFixed(2));
  }
}
export function mount(context){
  const {tr:t,digitPicker,signal}=context;
  const params=new URLSearchParams(location.search);
  const desired=+params.get('pureBytes'),image=Number(params.get('pureIndex')??18);
  const state={size:lines[desired]?desired:577,i:Number.isInteger(image)&&image>=0&&image<20?image:18,
    variant:Math.max(0,cases.indexOf(params.get('pureCase')))};
  const top='<select class="ph-model" aria-label="'+t('Program size','程序大小')+'"></select>'+
    '<select class="ph-case" aria-label="'+t('Image condition','图像条件')+'"></select>';
  const html='<div class="ph"><div class="ph-head"><b></b><output></output></div>'+
    '<div class="ph-body"><div class="ph-left"><div class="ph-img"></div><strong></strong><small></small>'+
    '<button class="ph-see">'+t('Weights','权重')+' ↗</button></div>'+
    '<div class="ph-right"><div class="ph-maps"></div><div class="ph-scores"></div></div></div>'+
    '<div class="ph-caption" aria-live="polite"></div><div class="ph-strip"></div></div>';
  view(context,{id,top,html,worker:url('worker.js'),style:url('style.css'),link:source(state.size),
    loading:t('Loading MNIST and NumPy…','正在载入 MNIST 和 NumPy…'),
    traceNote:t('Calls records the NumPy functions reached through n in the running Python implementation. Array methods and operators are outside this trace.','调用记录运行中的 Python 实现经 n 调用的 NumPy 函数，不含数组方法和运算符。'),
    note:t('Try digit #18 with combined noise. Switch between 577 B and 999 B to see which edges survive. The 20 examples use test images 0–19.','对第 18 张图使用混合扰动，切换 577 B 和 999 B，对比保留下来的边缘。示例来自测试集前 20 张。'),
    bind({$,all,start,detail}){
      const chooser=$('.ph-model'),noise=$('.ph-case'),strip=$('.ph-strip');
      const input=$('.ph-img'),maps=$('.ph-maps'),scores=$('.ph-scores'),caption=$('.ph-caption');
      const label=$('.ph-left strong'),amount=$('.ph-left small'),name=$('.ph-head b'),dim=$('.ph-head output');
      const rawButton=tag($('.rv-rawbar'),'button','ph-load','Python ↗');
      let pixels,sources,help,truth;
      const weights=size=>'weights'+size+'.bin';
      const sample=(i,v)=>pixels.subarray((20*v+i)*784,(20*v+i+1)*784);
      const config=()=>({...state,offset:(20*state.variant+state.i)*784});
      for(const n of [300,577,999])chooser.add(new Option(n+' B',n));
      [t('Clean','原图'),t('Shift','位移'),t('Deform','形变'),t('Impulse','脉冲噪声'),t('Combined','混合扰动')].forEach((x,i)=>noise.add(new Option(x,i)));
      chooser.before(digitPicker(id));
      chooser.disabled=noise.disabled=true;
      const labels=fetch(url('labels.json'),{signal}).then(r=>r.arrayBuffer())
        .then(b=>verified(b,'671146b1193e981ecb39bbcd5a555620e6a716a960cc68c26df262f39534ebb4'))
        .then(b=>truth=JSON.parse(new TextDecoder().decode(b))).catch(()=>null);
      function update(change){
        Object.assign(state,change);
        const u=new URL(location.href);
        u.searchParams.set('pureBytes',state.size);u.searchParams.set('pureIndex',state.i);
        u.searchParams.set('pureCase',cases[state.variant]);
        history.replaceState(null,'',u);start(config());
      }
      chooser.onchange=()=>update({size:+chooser.value});
      noise.onchange=()=>update({variant:+noise.value});
      $('.ph-see').onclick=()=>detail(weights(state.size));
      rawButton.onclick=async()=>{
        const n=state.size,[path,digest]=files[n];
        rawButton.disabled=true;
        try{
          const bytes=await original({repo,sha,path,digest,file:id+'/'+path,signal,timeout:5500});
          if(signal.aborted||state.size!==n)return;
          sources[path]={link:source(n),text:new TextDecoder().decode(bytes)};
          const select=$('.rv-raw select');
          if(!Array.from(select.options).some(x=>x.value===path))select.add(new Option(path,path));
          detail(path);
        }catch{
          if(!signal.aborted&&state.size===n){
            sources[path]={link:source(n),text:t('Connection failed. Open source on GitHub to see the original snippet.','连接失败。点击「打开源码」查看 GitHub 上的原始代码。')};
            const select=$('.rv-raw select');
            if(!Array.from(select.options).some(x=>x.value===path))select.add(new Option(path,path));
            detail(path);
          }
        }finally{rawButton.disabled=false}
      };
      return {
        files({engine,arrays}){
          sources={'engine.py':{text:engine,link:root+'engine.py',title:t('Expanded Python','展开版 Python')}};
          for(const [n,bytes] of Object.entries(arrays)){
            const k=weights(n);
            const text='packed = '+JSON.stringify(new TextDecoder().decode(bytes))+'\n\n'+
              Array.from(bytes,(x,i)=>(i&&i%16===0?'\n':'')+x.toString(16).padStart(2,'0')).join(' ');
            sources[k]={text,link:source(n),archive:true,title:n+' B · '+bytes.length+' '+t('weight bytes','权重字节')};
          }
          return sources;
        },
        ready(info){
          pixels=info.images;chooser.disabled=noise.disabled=false;
          for(let k=0;k<20;k++){
            const b=tag(strip,'button');
            b.ariaLabel='MNIST #'+k;
            tile(b,sample(k,0),28,28,1,true);
            b.onclick=()=>update({i:k});
          }
          return config();
        },
        program({size,i,variant}){
          help=guide(t,size);
          chooser.value=size;noise.value=variant;
          input.replaceChildren();tile(input,sample(i,variant),28,28,1,true);
          const buttons=all('.ph-strip button');
          buttons.forEach((b,k)=>b.setAttribute('aria-pressed',i===k));
          strip.scrollLeft=buttons[i].offsetLeft-strip.clientWidth/2+buttons[i].clientWidth/2;
          label.textContent='MNIST #'+i;
          const bytes={300:100,577:216,999:480}[size];
          amount.textContent=t('Code','代码')+' '+(size-bytes)+' B\n'+t('Weights','权重')+' '+bytes+' B';
          $('.original-link').href=source(size);
          return {size:size+' B',file:'engine.py',lines:Object.values(help).map((r,j)=>[lines[size][j],...r])};
        },
        statement(pos){
          const rows=sources['engine.py'].text.split('\n');
          const first=({13:12,28:26,38:37,42:40,45:44,56:55,59:58,63:61,66:65,87:86})[pos]||pos;
          return rows.slice(first-1,pos).map(s=>s.trim()).join('\n');
        },
        value(e){
          if(e.last)return 'p = '+e.digit;
          const peak=e.data.reduce((v,x)=>Math.max(v,Math.abs(x)),0);
          return e.shape.join(' × ')+' · max |x| '+peak.toFixed(3);
        },
        paint(e,{size,i,variant}){
          const ranked=e?.tag==='costs'||e?.last;
          maps.hidden=!!ranked;scores.hidden=!ranked;maps.replaceChildren();scores.replaceChildren();
          name.textContent=e?help[e.tag][0]:t('Clean reference','无扰动对照');
          dim.textContent=e?.last?'p = '+e.digit:e?.shape.join(' × ')||'28 × 28';
          if(ranked)rank(scores,e.data,e.digit);
          else plot(maps,e||{tag:'pixels',data:sample(i,0),shape:[28,28]},size);
          caption.classList.toggle('ph-final',!!e?.last);
          if(e?.last){
            const finish=()=>{caption.textContent=t('Prediction','预测')+' '+e.digit+
              (truth?'   ·   '+t('True digit','真实数字')+' '+truth[i]+(truth[i]===e.digit?'  ✓':'  ×'):'')};
            finish();
            if(!truth)labels.then(()=>{if(!signal.aborted&&state.i===i&&state.variant===variant&&state.size===size&&caption.classList.contains('ph-final'))finish()});
          }else caption.textContent=!e?t('The left image goes into the classifier.','左图输入分类器。'):
            ranked?t('Lower costs rank first.','代价越低，排名越靠前。'):
            e.tag==='bytes'?t('One square per byte. Select Weights to read the packed values.','每格一个字节，点击「权重」可查看原始数值。'):
            e.tag==='channels'||e.tag==='bins'?'↓   ↑   →   ←   ↘   ↙':
            e.data.some(x=>x<0)?t('Mint  +     Orange  −','薄荷绿  +     橙色  −'):
            t('Brighter pixels carry larger values.','像素越亮，数值越大。');
        }
      };
    }
  });
}
