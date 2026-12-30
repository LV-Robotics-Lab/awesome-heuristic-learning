import {buffers} from './buffers.js';
import {byteCount,pages,factsPerInk} from './core.js';
import {source,sourceSpec,samples,labels,prepare} from './data.js';
import {fresh,predict} from './predict.js';
import {program} from './guide.js';
import {inspector,clamp} from './inspect.js';

function raster(canvas,rgb){
  const g=canvas.getContext('2d'),im=g.createImageData(32,32);
  for(let i=0;i<1024;i++){
    for(let ch=0;ch<3;ch++)im.data[4*i+ch]=rgb[1024*ch+i];
    im.data[4*i+3]=255;
  }
  g.putImageData(im,0,0);
}
// Display only buffers already written by the live WebAssembly computation.
// Keep the RGB frame separate from the signed tables H, G and v.
function sampled(canvas,e,field,n){
  const source=new Float32Array(e.memory.buffer,field?buffers.field+16*(16*64+16):buffers.image);
  canvas.width=canvas.height=n;
  const g=canvas.getContext('2d'),im=g.createImageData(n,n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const p=4*(y*n+x),q=4*(y*(field?64:n)+x);
    for(let k=0;k<3;k++)im.data[p+k]=255*(source[q+k]+.5);
    im.data[p+3]=255;
  }
  g.putImageData(im,0,0);
}
function featureMap(canvas,values,w=272,h=272){
  // Table widths differ by stage. Sample the complete range in each axis.
  const n=Math.min(272,h),stride=h/n;
  canvas.width=canvas.height=n;
  const g=canvas.getContext('2d'),im=g.createImageData(n,n);
  let amplitude=1e-12;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const v=values[Math.floor(y*stride)*w+Math.floor(x*w/n)];
    amplitude=Math.max(amplitude,Math.abs(v));
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=4*(y*n+x),value=values[Math.floor(y*stride)*w+Math.floor(x*w/n)];
    const a=Math.sqrt(Math.abs(value)/amplitude);
    im.data[i]=23+a*(value>0?232:77);
    im.data[i+1]=26+a*(value>0?108:159);
    im.data[i+2]=24+a*(value>0?34:227);
    im.data[i+3]=255;
  }
  g.putImageData(im,0,0);
}
function update(canvas,s){
  const {line,width,m:{e}}=s;
  const floats=ptr=>new Float32Array(e.memory.buffer,ptr);
  if(line===1)sampled(canvas,e,true,32);
  else if(line===3)sampled(canvas,e,false,width);
  else if(line===4)featureMap(canvas,floats(buffers.descriptors),new Int32Array(e.memory.buffer,buffers.places,1)[0],544);
  else if(line>=5&&line<=7)featureMap(canvas,floats(buffers.gram),544,544);
  else if(line===8)featureMap(canvas,floats(buffers.aggregate));
  else if(line===2)return;
  canvas.dataset.line=line+1;
}
async function local(file){
  const b=await createImageBitmap(file);
  try{
    const n=Math.min(b.width,b.height),canvas=document.createElement('canvas');
    canvas.width=canvas.height=32;
    const g=canvas.getContext('2d');
    g.fillStyle='#fff';g.fillRect(0,0,32,32);
    g.imageSmoothingQuality='high';
    g.drawImage(b,(b.width-n)/2,(b.height-n)/2,n,n,0,0,32,32);
    const data=g.getImageData(0,0,32,32).data;
    return Uint8Array.from({length:3072},(_,i)=>data[4*(i%1024)+(i>>10)]);
  }finally{b.close()}
}

export async function load({view,zh,signal,seekTo,restart}){
  const t=(en,cn)=>zh?cn:en,names=labels(zh);
  const waiting=view.querySelector('.lab-loading');
  const progress=n=>{if(waiting)waiting.textContent=t('Checking model bytes','核对模型字节')+' · '+Math.floor(n*100/byteCount)+'%'};
  progress(0);
  const {images,m}=await prepare(signal,progress);
  signal.throwIfAborted();
  const bench=view.closest('.bench'),head=bench.querySelector('.stage-head');
  const score=document.createElement('span');
  score.className='cr-published';
  score.textContent=t('Published test 72.07%','原版测试 72.07%');
  score.title='7,207 / 10,000';
  head.insertBefore(score,head.lastChild);
  const params=new URLSearchParams(location.search);
  let example=clamp(params.get('example')??1,0,samples-1),truth,rgb,s,shown=0;
  const treatments=[t('Color','原色'),t('Chroma','色差'),t('Detail','细节'),t('Log','对数')];
  const box=document.createElement('div');box.className='cr';
  box.innerHTML=`
    <div class="cr-top">
      <div class="cr-example">
        <canvas width="32" height="32"></canvas>
        <div><span>${t('Label','标签')}</span> <b></b></div>
      </div>
      <div class="cr-progress">
        <div class="cr-inline"><span>${t('Features','特征')}</span><code></code></div>
        <div class="cr-maps">
          ${treatments.map(k=>'<div><canvas width="272" height="272" aria-label="'+k+'"></canvas><span>'+k+'</span></div>').join('')}
        </div>
        <div class="cr-track"><i></i></div>
        <small></small>
      </div>
      <div class="cr-ranks" hidden>
        <div class="cr-inline"><span>${t('Top five','前五名')}</span><span>${t('Points','分数')}</span></div>
        ${'<div class="cr-rank"><span></span><div><i></i></div><code></code></div>'.repeat(5)}
        <small></small>
      </div>
    </div>
    <div class="cr-controls">
      <span></span><input min="1" max="${pages}" type="range" aria-label="${t('Voting page','投票页码')}">
      <button class="cr-end">${t('Finish','到最后')}</button>
      <button class="cr-inspect">${t('Parameters','参数')}</button>
    </div>
    <div class="cr-strip">
      <button class="cr-prev" aria-label="${t('Previous test image','上一张测试图')}">‹</button>
      <div></div>
      <button class="cr-next" aria-label="${t('Next test image','下一张测试图')}">›</button>
      <button class="cr-local" title="${t('Crop and resize a local photo. The file stays on this device.','裁剪并缩放本机图片，文件留在设备上。')}">${t('My photo','本机图片')}</button>
      <input type="file" accept="image/jpeg,image/webp,image/png" hidden>
    </div>
    <div class="cr-foot"><a href="https://www.cs.toronto.edu/~kriz/cifar.html" target="_blank" rel="noopener noreferrer">CIFAR-100 ↗</a><span></span></div>`;
  view.append(box);
  const q=k=>box.querySelector(k);
  const range=q('.cr-controls input'),maps=Array.from(box.querySelectorAll('.cr-maps canvas'));
  const rows=Array.from(box.querySelectorAll('.cr-rank'));
  const strip=q('.cr-strip div');
  const thumbs=Array.from({length:samples},(_,i)=>{
    const b=document.createElement('button'),thumb=document.createElement('canvas');
    thumb.width=thumb.height=32;
    raster(thumb,images.subarray(i*3074+2,(i+1)*3074));
    b.title='#'+i+' · '+names[images[i*3074+1]];
    b.setAttribute('aria-label',b.title);
    b.onclick=()=>{select(i);reset();restart()};
    b.append(thumb);strip.append(b);
    return b;
  });
  const panel=inspector(box,names,t,m.model,j=>{seek(j);link()},()=>link());
  function link(){
    const url=new URL(location.href),p=url.searchParams;
    p.delete('model');
    if(example<0)p.delete('example');else p.set('example',example);
    if(s.applied&&example>=0)p.set('rule',s.applied);else p.delete('rule');
    const selected=panel.selection();
    if(selected&&example>=0){p.set('row',selected.row);p.set('class',selected.cls)}
    else {p.delete('row');p.delete('class')}
    history.replaceState(null,'',url);
  }
  function select(i,photo){
    example=i;
    truth=i<0?null:images[3074*i+1];
    rgb=i<0?photo:images.subarray(3074*i+2,(i+1)*3074);
    const canvas=q('.cr-example canvas'),label=i<0?t('Local photo','本机图片'):names[truth];
    raster(canvas,rgb);
    canvas.setAttribute('aria-label',label);
    q('.cr-example b').textContent=label;
    q('.cr-example span').hidden=i<0;
    q('.cr-foot span').textContent=i<0?t('Local · center crop','仅本机处理 · 中心裁剪'):
      t('Test image #','测试图 #')+i+' · 32 × 32 RGB';
    thumbs.forEach((b,k)=>b.setAttribute('aria-pressed',k===i));
    const b=thumbs[i];
    if(b)strip.scrollLeft=b.offsetLeft-(strip.clientWidth-b.offsetWidth)/2;
  }
  function reset(initial=false){
    s=fresh(m,rgb);shown=0;panel.hide();
    maps.forEach(canvas=>{
      canvas.width=canvas.height=32;
      delete canvas.dataset.line;canvas.classList.remove('active','computed');
    });
    if(initial!==true)link();
  }
  function seek(page){
    const target=clamp(page,1,pages);
    // If this exact photo has finished encoding, its in-memory measurements
    // can be used again. Recompute the scores from the bias on every seek.
    const ready=s.compressed===4;
    s=fresh(m,rgb);
    if(ready){s.views=s.published=24;s.compressed=4;s.scores.set(m.model.opening)}
    seekTo(()=>target<pages&&s.applied===target);
    if(params.has('class')||params.has('row')){
      panel.open(s,params.get('row')??1,params.get('class')??s.best,false);
      params.delete('class');params.delete('row');
    }
  }
  function draw(){
    const reading=s.best===null;
    range.value=s.applied||1;
    q('.cr-controls span').textContent=t('Page ','页 ')+s.applied+' / '+pages;
    q('.cr-progress').hidden=!reading;
    q('.cr-ranks').hidden=reading;
    box.dataset.line=s.line+1;
    if(reading){
      const v=s.published;
      for(let j=shown;j<s.compressed;j++){
        featureMap(maps[j],m.facts.subarray(j*factsPerInk,(j+1)*factsPerInk));
        maps[j].classList.add('computed');maps[j].dataset.line='10';
        shown=j+1;
      }
      if(s.line>0&&s.line<9)update(maps[s.ink],s);
      maps.forEach((el,j)=>el.classList.toggle('active',j===s.ink&&s.line<10));
      q('.cr-progress code').textContent=t('Views ','视角 ')+v+' / 24';
      q('.cr-track i').style.width=(100*v/24)+'%';
      q('.cr-progress small').textContent=s.line<0?t('Input ready','输入就绪'):s.value;
      return;
    }
    q('.cr-ranks .cr-inline span').textContent=s.line===11?'q[0] = '+s.pending[0]:t('Top five','前五名');
    const order=Array.from(s.scores.keys()).sort((a,b)=>s.scores[b]-s.scores[a]||a-b);
    const lo=s.scores[order.at(-1)],span=Math.max(1,s.scores[order[0]]-lo);
    rows.forEach((el,j)=>{
      const k=order[j],points=s.scores[k];
      el.firstChild.textContent=names[k];
      el.lastChild.textContent=points;
      el.querySelector('i').style.width=(100*(points-lo)/span)+'%';
      el.classList.toggle('cr-true',k===truth);
    });
    q('.cr-ranks small').textContent=truth===null?t('No reference label','无参考标签'):
      t('Label rank ','标签排名 ')+(order.indexOf(truth)+1)+' / 100';
    panel.show(s);
  }
  function readout(){
    if(s.best===null)return [
      [t('Treatment','处理方式'),treatments[s.ink]??'–'],
      [t('Views done','已算视角'),s.published+' / 24'],
      [t('Width','宽度'),s.line>=3&&s.line<=5?s.width+' px':'–']];
    return [
      [s.result!==null?t('Result','结果'):t('Leader','领先'),names[s.best]],
      [t('Page Δ','本页变化'),s.delta>0?'+'+s.delta:s.delta],
      [t('Choices','选择项'),(s.applied*6400).toLocaleString('en-US')]];
  }
  q('.cr-end').onclick=()=>{seek(pages);link()};
  range.oninput=()=>{seek(+range.value);link()};
  q('.cr-inspect').onclick=()=>{seek(s.applied||1);panel.open(s,1,s.best);link()};
  q('.cr-prev').onclick=()=>thumbs[(Math.max(0,example)+samples-1)%samples].click();
  q('.cr-next').onclick=()=>thumbs[(example+1)%samples].click();
  const input=q('.cr-strip input');
  q('.cr-local').onclick=()=>input.click();
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    try{
      const photo=await local(file);
      if(signal.aborted)return;
      select(-1,photo);reset();restart();
    }catch{q('.cr-foot span').textContent=t('Unable to decode photo','图片解码失败')}
    finally{input.value=''}
  };
  select(example);reset(true);
  return {...program(t),source,sourceSpec,language:'C',dt:.026,reset,seek,draw,readout,
    tick:()=>predict(s),lineDelay:()=>s.views<24?.007:0,
    time:()=>s.views<24?'Wasm SIMD':s.result!==null?'Wasm + JS':t('Voting','投票'),
    destroy(){panel.destroy();score.remove();box.remove()}};
}
