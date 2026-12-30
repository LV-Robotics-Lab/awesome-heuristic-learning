import {invoke,nested} from '../calls.js';
import {catalog as c} from './catalog.js?v=texture';
import {unpack,prepare,inspect,apply,argmax,wasm} from './rules.js?v=texture';
import {describe} from './program.js?v=texture';
import {encoder,texture,fresh,encode,addBlock,detail,textureGuide} from './texture.js?v=paths';
import {original,verified} from '../upstream.js';
const repo='Trinkle23897/beating-neural-nets',folder='cifar100/no-imports/';
const chinese='苹果 观赏鱼 婴儿 熊 河狸 床 蜜蜂 甲虫 自行车 瓶子 碗 男孩 桥 公交车 蝴蝶 骆驼 罐头 城堡 毛毛虫 牛 椅子 黑猩猩 时钟 云 蟑螂 沙发 螃蟹 鳄鱼 杯子 恐龙 海豚 大象 比目鱼 森林 狐狸 女孩 仓鼠 房屋 袋鼠 键盘 灯 割草机 花豹 狮子 蜥蜴 龙虾 男子 枫树 摩托车 山 鼠 蘑菇 橡树 橙子 兰花 水獭 棕榈树 梨 皮卡车 松树 平原 盘子 罂粟花 豪猪 负鼠 兔子 浣熊 鳐鱼 道路 火箭 玫瑰 海洋 海豹 鲨鱼 鼩鼱 臭鼬 摩天楼 蜗牛 蛇 蜘蛛 松鼠 有轨电车 向日葵 甜椒 桌子 坦克 电话 电视 老虎 拖拉机 火车 鳟鱼 郁金香 海龟 衣柜 鲸 柳树 狼 女子 蠕虫'.split(' ');
const clamp=(x,max)=>Math.max(0,Math.min(max,Math.round(+x)||0));
const hex=arr=>Array.from(arr,b=>b.toString(16).padStart(2,'0')).join(' ');
function raster(canvas,rgb){
  const g=canvas.getContext('2d'),pic=g.createImageData(32,32);
  for(let i=0;i<1024;i++){
    for(let ch=0;ch<3;ch++)pic.data[4*i+ch]=rgb[ch*1024+i];
    pic.data[4*i+3]=255;
  }
  g.putImageData(pic,0,0);
}
async function localPhoto(file){
  const b=await createImageBitmap(file);
  try{
    const n=Math.min(b.width,b.height),can=document.createElement('canvas');
    can.width=can.height=32;
    const g=can.getContext('2d');
    g.fillStyle='#fff';g.fillRect(0,0,32,32);g.imageSmoothingQuality='high';
    g.drawImage(b,(b.width-n)/2,(b.height-n)/2,n,n,0,0,32,32);
    const data=g.getImageData(0,0,32,32).data;
    return Uint8Array.from({length:3072},(_,i)=>data[(i%1024)*4+(i>>10)]);
  }finally{b.close()}
}
export async function load({view,zh,signal,seekTo,restart,refresh,sourceChanged}){
  const t=(en,cn)=>zh?cn:en;
  const label=j=>zh?chinese[j]:c.names[j].replaceAll('_',' ');
  const response=await fetch(new URL('inputs.bin?v=texture',import.meta.url),{signal});
  if(!response.ok)throw Error('Missing CIFAR inputs');
  const buffer=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const data=new Uint8Array(await verified(buffer,c.digest));
  const images=data.subarray(data.length-3074*c.samples);
  const models={};
  for(const [id,m] of Object.entries(c.models))models[id]=(m.texture?texture:unpack)(id,data.subarray(m.offset,m.offset+m.size));
  const machine=await fetch(new URL('texture.wasm?v=texture',import.meta.url),{signal})
    .then(r=>r.arrayBuffer()).then(b=>verified(b,c.encoder)).then(encoder).catch(()=>null);
  if(signal.aborted)throw signal.reason;
  const params=new URL(location.href).searchParams;
  let key=Object.hasOwn(models,params.get('model'))?params.get('model'):'wasm42',model=models[key],count=model.groups??model.terms.length;
  if(model.texture&&!machine)throw Error(t('Texture models need WebAssembly SIMD.','纹理分类器需要 WebAssembly SIMD。'));
  let example=clamp(params.get('example'),c.samples-1),rgb,truth,started=false,state,active=0,applied=0,best,current,runWasm=null,engine='',final=false;
  const box=document.createElement('div');box.className='cf';
  const bench=view.closest('.bench'),head=bench.querySelector('.stage-head');
  const choose=document.createElement('select');choose.className='cf-model';
  choose.setAttribute('aria-label',t('Classifier size and number of rules','分类器大小和规则数量'));
  const accuracy=document.createElement('span');accuracy.className='cf-accuracy';
  for(const [k,m] of Object.entries(c.models)){
    const language=k==='wasm42'?'Wasm':k==='prefix1704'?'x86':'Py';
    const label=m.total.toLocaleString('en-US')+' B · '+(m.texture?k:models[k].terms.length+' · '+language);
    const option=new Option(label,k);
    option.title=m.texture?k+' · '+models[k].groups+t(' blocks',' 组'):k+' · '+models[k].terms.length+t(' rules',' 条规则');
    if(m.texture&&!machine){option.disabled=true;option.title=t('Needs WebAssembly SIMD','需要 WebAssembly SIMD')}
    choose.add(option);
  }
  head.insertBefore(choose,head.lastChild);head.insertBefore(accuracy,head.lastChild);
  const q=s=>box.querySelector(s);
  box.innerHTML=`
    <div class="cf-top">
      <div class="cf-example">
        <canvas class="cf-photo" width="32" height="32"></canvas>
        <div><small>${t('Label','标签')}</small><strong></strong></div>
      </div>
      <div class="cf-score">
        <div class="cf-legend"><span>${t('Top five','前五名')}</span><small>${t('Points','分数')}</small></div>
        ${Array.from({length:5},()=>'<div class="cf-row"><span></span><div><i></i></div><b></b></div>').join('')}
        <div class="cf-footnote"></div>
      </div>
    </div>
    <div class="cf-scrub">
      <span></span><input type="range" min="1" aria-label="${t('Rules applied','已投票的规则数')}">
      <button class="cf-end">${t('Finish','到最后')}</button><button class="cf-inspect">${t('Parameters','参数')}</button>
    </div>
    <div class="cf-thumbs"><button class="cf-prev" aria-label="${t('Previous sample','上一张')}">‹</button>
      <div></div><button class="cf-next" aria-label="${t('Next sample','下一张')}">›</button>
      <button class="cf-photo-button" title="${t('Choose a local image. Only the center square is used.','选择本机图片，仅使用中心正方形。')}">${t('My photo','本机图片')}</button>
      <input type="file" hidden accept="image/jpeg,image/png,image/webp">
    </div>
    <div class="cf-bottom"><a href="https://www.cs.toronto.edu/~kriz/cifar.html" target="_blank" rel="noopener noreferrer">CIFAR-100 ↗</a><span></span></div>
    <section hidden class="cf-params">
      <button class="cf-close">${t('Back to photo','返回图片')}</button>
      <h3></h3><label class="cf-class" hidden>${t('Class','类别')} <select></select></label><div class="cf-bytes"><code></code></div>
      <input type="range" min="1" aria-label="${t('Inspect rule','查看规则')}"><p class="cf-entry"></p><p class="cf-ids"></p>
      <details><summary>${t('All learned bytes · hex','全部学习参数 · 十六进制')}</summary><pre></pre></details>
      <a class="cf-file">${t('Download weights','下载权重')} ↓</a>
      <a class="cf-training" target="_blank" rel="noopener noreferrer">${t('Training code','训练代码')} ↗</a>
    </section>
  `;
  view.append(box);
  const rows=Array.from(box.querySelectorAll('.cf-row')),range=q('.cf-scrub input'),sheet=q('.cf-params');
  const classId=q('.cf-class select');
  for(let i=0;i<100;i++)classId.add(new Option(i+' · '+label(i),i));
  classId.onchange=()=>paramsText();
  const elements=Array.from({length:c.samples},(_,i)=>{
    const button=document.createElement('button'),thumb=document.createElement('canvas');
    thumb.width=thumb.height=32;raster(thumb,images.subarray(3074*i+2,3074*(i+1)));
    button.title='#'+i+' · '+label(images[3074*i+1]);button.setAttribute('aria-label',button.title);
    button.append(thumb);button.onclick=()=>sample(i);q('.cf-thumbs div').append(button);return button;
  });
  const pinned='https://github.com/'+repo+'/blob/'+c.commit+'/'+folder;
  q('.cf-training').href=pinned+'python/train.py';
  let handle=null;
  const sourceCache=new Map();
  const file=(path,name,digest)=>original({repo,sha:c.commit,path:folder+path,file:'cifar-'+name,digest,signal});
  function source(){
    const {path,sha}=c.models[key];
    task.source=pinned+path;task.raw=sourceCache.get(path)||'';
    task.language=model.texture?'x86-64 + C':key==='wasm42'?'C':key==='prefix1704'?'x86-64':'Python';
    q('.cf-training').href=pinned+(model.texture?'native/pairs.c':key==='prefix1704'?'native/reorder.c':'python/train.py');
    if(task.raw)return;
    const inputs=[file(path,path.split('/').pop()+'.txt',sha)];
    if(model.texture)inputs.push(file('native/pairs.c','pairs.c.txt',c.pairsC));
    Promise.all(inputs).then(all=>{
      const raw=all.map(bytes=>new TextDecoder().decode(bytes)).join('\n\n');
      sourceCache.set(path,raw);
      if(!signal.aborted&&path===c.models[key].path){task.raw=raw;sourceChanged()}
    }).catch(()=>{/* Keep the upstream link if direct source retrieval is unavailable. */});
  }
  function paramsText(){
    if(model.texture){
      const i=(active||1)-1,cls=+classId.value;
      const {start,end,shift,word,index,x,vote}=detail(state,i,cls);
      const at=machine.position(model.spread,index),w=model.h/16;
      const row=16*Math.floor((at>>8)/w)+((at>>4)&15),col=16*((at>>8)%w)+(at&15);
      q('.cf-params h3').textContent=c.models[key].size.toLocaleString('en-US')+t(' B learned',' 字节学习参数');
      q('.cf-params input').value=i+1;
      q('.cf-bytes code').textContent='['+start+','+end+') '+hex(model.weights.subarray(start,end))+
        ' · bit '+shift+' · '+word.toString(2).padStart(5,'0');
      q('.cf-bytes').title=t('Low bit first. Adjacent classes may share a byte.','先读取低位，相邻类别可能共用一个字节。');
      q('.cf-entry').textContent=t('Block ','组 ')+(i+1)+' / '+count+' · '+label(cls)+' · q['+index+'] = '+x+
        ' · '+t('matrix cell','矩阵坐标')+' ['+row+', '+col+']';
      q('.cf-ids').textContent=t('Bias ','初始分 ')+model.bias[cls]+' · '+t('Score before block ','本组前 ')+(state.scores[cls]-vote)+
        (word<16?' + (':' − (')+x+') = '+state.scores[cls];
      return;
    }
    const item=current||inspect(state,0),r=item.row;
    const bytes=c.models[key].size.toLocaleString('en-US');
    q('.cf-params h3').textContent=bytes+(key==='prefix1704'?t(' B · 1,007 read',' 字节 · 读取 1,007'):t(' B learned',' 字节学习参数'));
    const j=(active||1)-1,tri=key==='py17',pair=key==='cooccur';
    const start=tri?model.weights.length-Math.ceil((j+1)*149/8):pair?101+4*model.bank.length+j*17:(key==='prefix1704'?0:100)+j*19;
    const end=tri?model.weights.length-Math.floor(j*149/8):start+(pair?17:19);
    q('.cf-bytes code').textContent='['+start+','+end+')  '+hex(model.weights.slice(start,end));
    q('.cf-bytes').title=tri?t('The 149-bit record shares edge bytes with adjacent rules.','149 位记录的边缘字节与相邻规则共用。'):t('Byte range with the upper bound excluded.','字节范围，右端点不包含在内。');
    q('.cf-params input').value=active||1;
    q('.cf-entry').textContent=t('Rule ','规则 ')+(active||1)+' / '+count+' · '+t('Indices ','索引 ')+r.refs.join(', ')+
      ' · u = '+r.threshold+' · v = '+r.scale+' · '+t('Feature ','特征 ')+item.feature+' · '+t('Vote ','投票 ')+item.vote;
    q('.cf-ids').textContent=t('This vote affects ','本次投票涉及 ')+r.ids.length+t(' classes. ',' 个类别。')+r.ids.map(label).join(zh?'、':', ');
  }
  function changeModel(k){
    key=k;model=models[k];count=model.groups??model.terms.length;choose.value=k;range.max=count;
    q('.cf-class').hidden=!model.texture;
    const unit=model.texture?t('Blocks applied','已计分组数'):t('Rules applied','已投票的规则数');
    range.setAttribute('aria-label',unit);
    q('.cf-params input').setAttribute('aria-label',model.texture?t('Inspect block','查看组'):t('Inspect rule','查看规则'));
    q('.cf-params input').max=count;
    const m=c.models[k];
    accuracy.textContent=t('Test ','测试 ')+(m.correct/100).toFixed(2)+'%';
    accuracy.title=m.correct+' / 10,000';
    bench.querySelector('.program-size').textContent=m.total.toLocaleString('en-US')+' B';
    Object.assign(task,model.texture?textureGuide(model,t):describe(model,t),{dt:Math.min(.15,11/count)});
    q('.cf-params pre').textContent=Array.from({length:Math.ceil(model.weights.length/16)},(_,j)=>
      (16*j).toString(16).padStart(4,'0')+'   '+hex(model.weights.subarray(16*j,16*j+16))).join('\n');
    if(handle)URL.revokeObjectURL(handle);
    handle=URL.createObjectURL(new Blob([model.weights],{type:'application/octet-stream'}));
    q('.cf-file').href=handle;q('.cf-file').download='cifar100-'+key+'-weights.bin';
    source();hide();reset();
  }
  function markPhoto(){
    raster(q('.cf-photo'),rgb);
    q('.cf-example strong').textContent=truth===null?t('Your photo','自选照片'):label(truth);
    q('.cf-photo').setAttribute('aria-label',q('.cf-example strong').textContent);
    elements.forEach((b,i)=>b.setAttribute('aria-pressed',i===example));
    const b=elements[example];
    if(b){const list=b.parentElement;list.scrollLeft=b.offsetLeft-(list.clientWidth-b.offsetWidth)/2}
  }
  function selectPhoto(i){
    example=i;truth=images[3074*i+1];rgb=images.subarray(3074*i+2,3074*(i+1));markPhoto();
  }
  function sample(i){hide();selectPhoto(i);reset();restart();url()}
  function url(step){
    const loc=new URL(location.href);
    loc.searchParams.set('model',key);
    if(example>=0)loc.searchParams.set('example',example);else loc.searchParams.delete('example');
    if(step!=null)loc.searchParams.set('rule',step);else loc.searchParams.delete('rule');
    history.replaceState(null,'',loc);
  }
  let overlay=null;
  function reset(){
    if(state?.patch||overlay)raster(q('.cf-photo'),rgb);
    overlay=null;
    state=model.texture?fresh(model):prepare(model,rgb);active=applied=0;best=null;current=null;final=false;started=false;
    engine=model.texture?'Wasm':'JS';
  }
  function* tick(){
    if(model.texture){
      if(!started){
        started=true;
        yield* nested('encode',encode(machine,state,rgb));
      }
      const i=applied;
      active=i+1;
      yield {line:10,value:'i = '+i};
      const w=model.words[i*100];
      yield {line:11,value:'w[0] = '+w.toString(2).padStart(5,'0')+' · 100 × 5 bits'};
      invoke('addBlock',()=>addBlock(state,i));
      applied++;best=invoke('argmax',()=>argmax(state.scores));
      current=invoke('detail',()=>detail(state,i,best));
      yield {line:12,value:label(best)+' · '+(current.vote>=0?'+':'')+current.vote+' → '+state.scores[best]};
      if(applied===count){
        final=true;
        yield {line:13,value:'#'+best+' · '+label(best)};
        return true;
      }
      return false;
    }
    if(!started){
      started=true;
      yield {line:0,value:'3 × 32 × 32 · '+(example<0?t('Local photo','本机图片'):'#'+example)};
      yield {line:1,value:model.weights.length+' B · '+hex(model.weights.subarray(0,5))+' …'};
      yield {line:2,value:key==='py17'?'3,520 B':t('256 tiles','256 个区域')};
      yield {line:3,value:t('100 classes','100 个类别')};
    }
    const i=applied;
    active=i+1;
    yield {line:4,value:'i = '+i};
    const row=model.terms[i];
    yield {line:5,value:row.refs.join(', ')+' · u '+row.threshold+' · v '+row.scale};
    current=invoke('inspect',()=>inspect(state,i));
    yield {line:6,value:'z = '+current.feature};
    yield {line:7,value:'vote = '+current.vote};
    invoke('apply',()=>apply(state,current));
    applied++;
    best=invoke('argmax',()=>argmax(state.scores));
    if(key==='wasm42'&&runWasm){
      const w=invoke('runWasm',()=>runWasm(rgb,applied));
      if(w.best!==best||w.votes[i]!==current.vote||!state.scores.every((v,j)=>v===w.scores[j]))throw Error('WASM / JS score mismatch');
      best=w.best;engine='Wasm + JS';
    }
    yield {line:8,value:row.ids.length+t(' classes · ',' 类 · ')+(current.vote>0?'+':'')+current.vote};
    if(applied===count){
      final=true;
      yield {line:9,value:'#'+best+' · '+label(best)};
      return true;
    }
    return false;
  }
  function draw(){
    range.value=applied||1;
    q('.cf-scrub span').textContent=(model.texture?t('Block ','组 '):t('Rule ','规则 '))+applied+' / '+count;
    if(overlay!==state.patch&&model.texture){
      overlay=state.patch;
      const canvas=q('.cf-photo');
      raster(canvas,rgb);
      if(overlay){
        const {mirror,spacing,radius}=overlay,ctx=canvas.getContext('2d');
        ctx.fillStyle='#ff7338';
        for(let j=0;j<16;j++){
          const x=radius+1+j%4*spacing, y=radius+1+Math.floor(j/4)*spacing;
          ctx.fillRect(mirror?31-x:x,y,1,1);
        }
      }
    }
    const order=Array.from({length:100},(_,i)=>i).sort((i,j)=>state.scores[j]-state.scores[i]||i-j);
    const lo=Math.min(0,state.scores[order[4]]),hi=Math.max(1,state.scores[order[0]]);
    rows.forEach((el,i)=>{
      const id=order[i],val=state.scores[id];
      el.firstChild.textContent=best==null?'—':label(id);
      el.lastChild.textContent=best==null?'—':val;
      el.querySelector('i').style.width=(best==null?0:100*(val-lo)/(hi-lo))+'%';
      el.classList.toggle('cf-right',id===truth&&best!=null);
    });
    const note=q('.cf-footnote');
    note.textContent=state.patch?(state.patch.mirror?t('Mirror','镜像'):t('Original','原图'))+' · 4 × 4 · '+state.patch.spacing+' px':
      best==null?t('Waiting for votes','等待投票'):truth===null?t('No reference label','没有参考标签'):
      (final?t('Final rank','最终名次'):t('Label rank','标签排名'))+'  '+(order.indexOf(truth)+1)+' / 100';
    q('.cf-bottom span').textContent=example<0?t('Local · center crop','仅在本机处理 · 中心裁剪'):t('Test image ','测试图 ')+'#'+example+' · 32 × 32 RGB';
    if(!sheet.hidden)paramsText();
  }
  function seek(k){
    const end=Math.max(1,clamp(k,count));
    reset();seekTo(()=>end<count&&applied===end);
  }
  function readout(){
    return [[final?t('Result','结果'):t('Leader','领先'),best==null?'—':label(best)],[model.texture?t('Leader Δ','领先类得分变化'):t('Vote','票值'),current?.vote??'—'],
      [t('Weights','参数'),model.weights.length.toLocaleString('en-US')+' B']];
  }
  function hide(){sheet.hidden=true}
  choose.onchange=()=>{changeModel(choose.value);restart();url()};
  range.oninput=()=>{const k=+range.value;seek(k);url(k)};
  q('.cf-end').onclick=()=>{seek(count);url(count)};
  q('.cf-prev').onclick=()=>sample((Math.max(0,example)+c.samples-1)%c.samples);
  q('.cf-next').onclick=()=>sample((example+1)%c.samples);
  q('.cf-inspect').onclick=()=>{
    seek(applied||1);if(model.texture)classId.value=String(best);sheet.hidden=false;paramsText();q('.cf-close').focus({preventScroll:true});
  };
  q('.cf-params input').oninput=e=>{const k=+e.target.value;seek(k);url(k)};
  q('.cf-close').onclick=hide;
  sheet.onkeydown=e=>{if(e.key==='Escape'){hide();e.stopPropagation()}};
  const input=q('input[type=file]');
  q('.cf-photo-button').onclick=()=>input.click();
  input.onchange=async()=>{
    const f=input.files[0];if(!f)return;
    try{
      const photo=await localPhoto(f);if(signal.aborted)return;
      example=-1;truth=null;rgb=photo;
      hide();markPhoto();reset();restart();url();
    }catch{q('.cf-example strong').textContent=t('Unreadable image','无法读取图片')}
    input.value='';
  };
  const task={reset,readout,tick,draw,seek,lineDelay:()=>model.texture&&!state.q?0.095:0,
    time:()=>model.texture||key==='wasm42'?engine:key==='prefix1704'?'JS · 53':key,
    destroy(){if(handle)URL.revokeObjectURL(handle);box.remove()}};
  selectPhoto(example);changeModel(key);
  file('wasm/test.wasm','test.wasm.bin',c.wasm).then(input=>wasm(input,models.wasm42.weights)).then(run=>{
    if(signal.aborted)return;
    runWasm=run;
    if(key==='wasm42'&&applied){
      const w=invoke('runWasm',()=>runWasm(rgb,applied));
      if(w.best===best&&state.scores.every((v,j)=>v===w.scores[j])){engine='Wasm + JS';refresh()}
    }
  }).catch(()=>{/* The independently checked JavaScript implementation remains active. */});
  return task;
}
