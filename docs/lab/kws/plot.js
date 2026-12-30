import {names,prettyNumber as number} from './program.js';

const mint='#86e4c0',amber='#ff9c61',dim='#acbbb9',ink='#e8eeeb';
const mono='ui-monospace, SFMono-Regular, Menlo, monospace';
const bounded=(x,l,h)=>Math.min(h,Math.max(l,x));
function fit(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));
  const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);return {c,w,h,dpr};
}
function label(c,text,x,y,color=dim,size=11,align='left'){
  c.fillStyle=color;c.font=size+'px '+mono;
  c.textAlign=align;c.textBaseline='middle';c.fillText(text,x,y);
}
function rule(c,x,y,u,v,color='#394445'){
  c.strokeStyle=color;c.lineWidth=1;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function peak(a){let p=0;for(const x of a)p=Math.max(p,Math.abs(x));return p||1}
function waveform(c,a,w,h,shade){
  const m=peak(a)*2;
  c.fillStyle=shade;
  for(let i=0;i<w;i++){
    let lo=0,hi=0;
    for(let j=Math.floor(i*a.length/w),stop=Math.ceil((i+1)*a.length/w);j<stop;j++){
      lo=Math.min(lo,a[j]);hi=Math.max(hi,a[j]);
    }
    c.fillRect(i,h*(.5-hi/m),.9,Math.max(1,(hi-lo)/m*h));
  }
}
// The small transport always plays the complete, unmodified input WAV.
export function transport(root,t,svg,signal){
  const audio=root.querySelector('audio'),button=root.querySelector('.kws-listen');
  const canvas=root.querySelector('.kws-wave'),progress=root.querySelector('.kws-progress');
  let handle,pcm,raf=0;
  function draw(){
    if(!pcm)return;
    const {c,w,h}=fit(canvas);
    waveform(c,pcm,w,h,'#8bc7b9');
  }
  function progressBar(){
    const fraction=bounded(audio.currentTime/(pcm?.length/16000||1),0,1);
    progress.style.left=100*fraction+'%';canvas.setAttribute('aria-valuenow',Math.round(100*fraction));
    if(!audio.paused&&!audio.ended)raf=requestAnimationFrame(progressBar);
  }
  function changed(){
    cancelAnimationFrame(raf);progressBar();
    button.innerHTML=svg(audio.paused?'play':'pause');
    button.title=audio.paused?t('Play recording','播放录音'):t('Pause recording','暂停录音');
    button.setAttribute('aria-label',button.title);
  }
  function play(){
    if(!pcm)return;
    if(audio.paused)audio.play().catch(()=>{button.title=t('Playback unavailable','无法播放录音')});
    else audio.pause();
  }
  function seek(f){if(pcm){audio.currentTime=bounded(f,0,1)*pcm.length/16000;changed()}}
  function clear(){
    audio.pause();cancelAnimationFrame(raf);
    if(handle)URL.revokeObjectURL(handle);
    handle=null;
  }
  const ro=new ResizeObserver(draw);ro.observe(canvas);
  signal.addEventListener('abort',()=>{clear();ro.disconnect()},{once:true});
  button.onclick=play;
  for(const type of ['play','pause','ended','seeked'])audio.addEventListener(type,changed,{signal});
  canvas.onpointerdown=e=>{const b=canvas.getBoundingClientRect();seek((e.clientX-b.left)/b.width)};
  canvas.onkeydown=e=>{
    if(!pcm)return;
    if(e.key===' '||e.key==='Enter')play();
    else if(e.key==='Home'||e.key==='End')seek(e.key==='Home'?0:1);
    else if(e.key==='ArrowRight'||e.key==='ArrowLeft')seek(audio.currentTime*16000/pcm.length+(e.key==='ArrowRight'?.05:-.05));
    else return;
    e.preventDefault();
  };
  changed();
  return {
    pause:()=>audio.pause(),
    set(samples,buffer){
      clear();pcm=samples;
      handle=URL.createObjectURL(new Blob([buffer],{type:'audio/wav'}));
      audio.src=handle;button.disabled=false;draw();changed();
    }
  };
}

// Low magnitudes remain visible with a square-root transfer curve. Readouts
// use the unsquashed arrays delivered at each Python suspension.
function color(v,rgba,k,signed){
  const u=Math.min(1,Math.sqrt(Math.abs(v)));
  const base=[13,23,27],end=signed?(v<0?[84,205,215]:[255,156,90]):[236,194,115];
  const mid=signed?(v<0?[30,101,128]:[174,65,49]):[34,148,141];
  const a=u<.58?base:mid,b=u<.58?mid:end,f=u<.58?u/.58:(u-.58)/.42;
  for(let j=0;j<3;j++)rgba[k+j]=a[j]+(b[j]-a[j])*f;
  rgba[k+3]=255;
}
function tiles(e,have,t){
  const a=e.data,shape=e.shape,n=e.kind,scale=peak(a);
  const grid=(rows,cols,title='',from=0,signed=false,values=a,max=scale)=>({
    rows,cols,title,from,signed,values,max,index:(x,y)=>from+y*cols+x
  });
  const mel=(values,title,max)=>({
    ...grid(40,101,title,0,true,values,max),index:(x,y)=>(39-y)*101+x,
    info:(x,y)=>'mel '+(39-y)+' · '+(x*10)+' ms'
  });
  if(n==='power')return [{
    ...grid(257,101,'',0,false,a,Math.log1p(scale)),index:(x,y)=>x*257+256-y,
    map:x=>Math.log1p(x),info:(x,y)=>((256-y)*16000/512).toFixed(1)+' Hz · '+x*10+' ms'
  }];
  if(n==='heard'||n==='mel')return [mel(a,'',scale)];
  if(n==='aligned'){
    const before=have('heard').data,max=Math.max(scale,peak(before));
    return [mel(before,t('Heard','原声'),max),mel(a,t('Aligned','对齐'),max)];
  }
  if(n==='small'||n==='density'){
    const w=n==='small'?51:25;
    return [{...grid(20,w,'',0,true),index:(x,y)=>(19-y)*w+x}];
  }
  if(['grad','fine','coarse'].includes(n)){
    const [count,h,w]=n==='grad'?shape.slice(1):n==='fine'?[8,9,14]:[8,8,12];
    return Array.from({length:count},(_,j)=>({
      ...grid(h,w,360*j/count+'°',j*w*h),index:(x,y)=>(j*h+h-1-y)*w+x
    }));
  }
  if(n==='pair'||n==='pairs'){
    const offsets=n==='pair'?[e.fields]:[[0,3],[3,0],[3,3],[-3,3]];
    return offsets.map(([df,dt],i)=>({
      ...grid(36,40,'Δf '+df+' · Δt '+dt,i*1440),
      info:(x,y)=>Math.floor(y/6)*60+'°→'+(y%6)*60+'° · ['+Math.floor(x/8)+','+x%8+']'
    }));
  }
  if(n==='desc')return [
    grid(28,36,t('Fine','精细'),0),grid(20,25,t('Means','均值'),1008,true),
    grid(24,32,t('Coarse','粗略'),1508),grid(64,90,t('Pairs','配对'),2276)
  ];
  if(n==='z')return [grid(17,20,'',0,true)];
  if(n==='basis'){
    // All 58,311 values in row order. Only the last partial row has blanks.
    return [grid(Math.ceil(a.length/300),300,'',0,true)];
  }
  return null;
}

export function plot(canvas,read,t,signal,inspect,open){
  const buffer=document.createElement('canvas');
  let e,have,pcm,areas=[],pick=null,screen;
  const latest=kind=>have?.(kind);
  const empty=t('Point or use the arrow keys','指向图形或使用方向键');
  const isScore=()=>['scores','bonus','pick'].includes(e?.kind);
  // Map a displayed value back to its exact matrix row or class column.
  function coordinate(){
    const i=pick?areas[pick.j]?.index(pick.x,pick.y):e?.kind==='pick'?e.data[0]:0;
    if(i==null||i<0||i>=e?.data.length)return;
    if(e?.kind==='desc')return ['project',i,0];
    if(e?.kind==='basis')return ['weights',i,0];
    if(e?.kind==='z')return ['weights',i+1,0];
    if(isScore())return ['weights',0,i];
  }
  inspect.onclick=()=>{const where=coordinate();if(where)open(...where)};
  const render=new ResizeObserver(draw);render.observe(canvas);
  signal.addEventListener('abort',()=>render.disconnect(),{once:true});
  function paint(){
    if(!screen)return;
    const {c,w,h}=screen;
    c.clearRect(0,0,w,h);
    c.imageSmoothingEnabled=false;c.drawImage(buffer,0,0,w,h);
    const where=coordinate();
    inspect.hidden=!where;
    if(where)inspect.title=where[0]+'['+where[1]+', '+where[2]+']';
    if(!pick||!areas[pick.j]){
      read.textContent=where&&w<370?t('Select a cell','选择一个格子'):empty;
      read.title=read.textContent;return;
    }
    const {j,x,y}=pick,box=areas[j],idx=box.index(x,y),value=box.values[idx];
    if(value==null){read.textContent='—';return}
    const X=box.x+box.w*(x+.5)/box.cols,Y=box.y+box.h*(y+.5)/box.rows;
    const W=Math.max(3,box.w/box.cols),H=Math.max(3,box.h/box.rows);
    c.lineWidth=1;c.strokeStyle='#fff';c.strokeRect(X-W/2,Y-H/2,W,H);
    const prefix=box.info?.(x,y)??'['+idx+']';
    read.textContent=(box.title&&!box.info?box.title+' · ':'')+prefix+'  '+number(value);
    read.title=read.textContent;
  }
  function draw(){
    screen=fit(canvas);
    const {w,h,dpr}=screen;
    if(w<5||h<5)return;
    buffer.width=canvas.width;buffer.height=canvas.height;
    const c=buffer.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);
    c.imageSmoothingEnabled=false;c.fillStyle='#10191c';c.fillRect(0,0,w,h);
    areas=[];
    if(!pcm){label(c,t('Loading audio…','读取录音…'),w/2,h/2,dim,12,'center');paint();return}
    const kind=e?.kind,small=w<370;
    if(!e||['pad','trim','pre'].includes(kind)){
      const a=e?.data||pcm;
      rules(c,w,h);
      const W=w-16,H=h-32;
      c.save();c.translate(8,9);
      waveform(c,a,W,H,kind==='pre'?amber:mint);c.restore();
      label(c,'0',8,h-10);label(c,(a.length/16000).toFixed(3)+' s',w-8,h-10,dim,11,'right');
      areas.push({x:8,y:9,w:W,h:H,rows:1,cols:a.length,values:a,index:x=>x,
        info:i=>'['+i+'] '+(i/16).toFixed(2)+' ms'});
    }else if(['scores','bonus','pick'].includes(kind)){
      const values=kind==='pick'?latest('bonus').data:e.data;
      const max=peak(values)*1.04,step=h/6;
      const total=w/2,space=small?5:9,start=small?47:62,stop=small?38:48;
      const wide=total-start-stop;
      for(let i=0;i<12;i++){
        const x=i<6?0:total,y=(i%6+.5)*step,v=values[i];
        const winner=kind==='pick'&&e.data[0]===i,zero=x+start+wide*.5;
        const highlight=winner||kind==='bonus'&&i===10;
        if(highlight){c.fillStyle='#34332a';c.fillRect(x,y-step*.5,total,step)}
        label(c,names(i,t),x+space,y,highlight?amber:ink,small?10:12);
        c.fillStyle='#27373a';c.fillRect(x+start,y-3,wide,6);
        c.fillStyle=highlight?amber:v<0?'#4a96ac':mint;
        c.fillRect(zero,y-3,v/max*wide*.5,6);rule(c,zero,y-6,zero,y+6,'#839796');
        label(c,v.toFixed(2),x+total-space,y,highlight?amber:ink,small?10:12,'right');
      }
      rule(c,total,4,total,h-4);
      areas.push({x:0,y:0,w,h,cols:2,rows:6,values,index:(x,y)=>6*x+y,info:(x,y)=>names(6*x+y,t)});
    }else if(['loud','source','swing','flat'].includes(kind)){
      const energy=kind==='swing'||kind==='flat';
      const a=energy?latest('swing').fields:e.data;
      const min=energy?Math.min(...a):0,max=kind==='source'?100:Math.max(...a);
      const l=10,W=w-20,H=h-34,T=12;
      const Y=v=>T+H*(max-v)/Math.max(1e-9,max-min),X=i=>l+i*W/(a.length-1);
      rules(c,w,h);
      if(kind==='source'){
        c.setLineDash([4,4]);rule(c,l,T+H,l+W,T,'#a0acb1');c.setLineDash([]);
        rule(c,X(50),T,X(50),T+H,'#b88468');
      }
      if(energy){
        const median=Array.from(a).sort((u,v)=>u-v)[50],y=Y(median);
        c.setLineDash([4,3]);rule(c,l,y,l+W,y,amber);c.setLineDash([]);
        label(c,t('median ','中位数 ')+median.toFixed(2),w-10,Math.max(9,y-10),amber,11,'right');
      }
      c.beginPath();c.moveTo(X(0),Y(a[0]));
      for(let i=1;i<a.length;i++)c.lineTo(X(i),Y(a[i]));
      c.strokeStyle=mint;c.lineWidth=2;c.stroke();
      c.lineTo(X(a.length-1),T+H);c.lineTo(l,T+H);c.closePath();c.fillStyle='#3da09130';c.fill();
      label(c,'0',10,h-9);label(c,'500 ms',w/2,h-9,dim,11,'center');label(c,'1 s',w-10,h-9,dim,11,'right');
      areas.push({x:l,y:T,w:W,h:H,cols:a.length,rows:1,values:a,index:x=>x,info:x=>x*10+' ms'});
    }else {
      const list=tiles(e,latest,t);
      if(!list?.length)throw Error('Missing feature view');
      const nx=list.length<=2?list.length:list.length===4?2:list.length/2,ny=list.length/nx;
      const gap=list.length===1?0:6,W=(w-(nx-1)*gap)/nx,H=(h-(ny-1)*gap)/ny;
      for(const [j,g] of list.entries()){
        const {rows,cols,index,values,max}=g;
        const x=(j%nx)*(W+gap),y=Math.floor(j/nx)*(H+gap);
        const raster=document.createElement('canvas');raster.width=cols;raster.height=rows;
        const rc=raster.getContext('2d'),image=rc.createImageData(cols,rows);
        for(let r=0;r<rows;r++)for(let p=0;p<cols;p++){
          let v=values[index(p,r)];
          if(v==null)continue;
          if(g.map)v=g.map(v);
          color(v/max,image.data,4*(r*cols+p),g.signed);
        }
        rc.putImageData(image,0,0);
        const tag=g.title?16:0;
        if(g.title)label(c,g.title,x+3,y+7,ink,small?10:11);
        c.drawImage(raster,x,y+tag,W,H-tag);
        areas.push({...g,x,y:y+tag,w:W,h:H-tag});
      }
    }
    paint();
  }
  function rules(c,w,h){
    for(let i=1;i<4;i++){
      rule(c,8,(h-18)*i/4,w-8,(h-18)*i/4,'#253233');
      rule(c,w*i/4,8,w*i/4,h-20,'#253233');
    }
  }
  function point(ev){
    const b=canvas.getBoundingClientRect(),x=ev.clientX-b.left,y=ev.clientY-b.top;
    const j=areas.findIndex(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h);
    if(j<0)return;
    const box=areas[j];
    pick={j,x:Math.floor((x-box.x)*box.cols/box.w),y:Math.floor((y-box.y)*box.rows/box.h)};
    paint();
  }
  canvas.onpointermove=canvas.onpointerdown=point;
  canvas.onkeydown=ev=>{
    if(!areas.length)return;
    const key=ev.key;
    if(key==='Escape'){pick=null;paint();return}
    if(key==='Enter'&&!inspect.hidden){ev.preventDefault();inspect.click();return}
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(key))return;
    ev.preventDefault();
    pick??={j:0,x:0,y:0};
    if(key==='PageDown'||key==='PageUp'){
      pick.j=(pick.j+(key==='PageUp'?-1:1)+areas.length)%areas.length;pick.x=pick.y=0;
    }
    const a=areas[pick.j];
    pick.x=bounded(pick.x+(key==='ArrowRight')-(key==='ArrowLeft'),0,a.cols-1);
    pick.y=bounded(pick.y+(key==='ArrowDown')-(key==='ArrowUp'),0,a.rows-1);
    if(key==='Home')pick.x=0;
    if(key==='End')pick.x=a.cols-1;
    paint();
  };
  const update=(event,find,samples)=>{
    if(e===event&&pcm===samples)return;
    e=event;have=find;pcm=samples;pick=null;draw();
  };
  // When a weight row is edited, point back to the input it multiplies.
  update.mark=(name,row,column)=>{
    if(!areas.length)return;
    let i;
    if(name==='project'&&e?.kind==='desc')i=row;
    else if(name==='weights'&&e?.kind==='basis')i=row;
    else if(name==='weights'&&e?.kind==='z'&&row>=1&&row<=340)i=row-1;
    else if(name==='weights'&&isScore()){
      pick={j:0,x:Math.floor(column/6),y:column%6};paint();return;
    }else return;
    const j=areas.findIndex(g=>i>=g.from&&i<g.from+g.rows*g.cols);
    if(j<0)return;
    const {from,cols}=areas[j],k=i-from;
    pick={j,x:k%cols,y:Math.floor(k/cols)};paint();
  };
  return update;
}
