import {short,windows} from './guide.js';

function surface(canvas){
  const {width:w,height:h}=canvas.getBoundingClientRect();
  if(w<4||h<4)return;
  const r=Math.min(devicePixelRatio||1,2.5),c=canvas.getContext('2d');
  canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);
  c.scale(r,r);
  c.font='11px ui-monospace, monospace';c.textBaseline='middle';
  return {c,w,h};
}

function envelope(c,x,y,w,h,data,peak,color){
  const count=Math.floor(w);
  c.fillStyle=color;
  for(let k=0;k<count;k++){
    const end=Math.ceil(data.length*(k+1)/count);
    let lo=0,hi=0;
    for(let i=Math.floor(data.length*k/count);i<end;i++){
      lo=Math.min(lo,data[i]);hi=Math.max(hi,data[i]);
    }
    c.fillRect(x+k,y+h*(.5-.49*hi/peak),1.02,Math.max(.7,h*.49*(hi-lo)/peak));
  }
}

function span(s,duration){
  if(!s?.crop)return [0,1];
  const [a,b]=s.crop.data,n=b-a-1;
  let first=0,last=27;
  if(s.e.kind==='block'&&s.e.start!==-1){
    first=s.reverse?16-s.e.start:s.e.start;last=first+11;
  }
  return [(a+n*first/27)*64/8000/duration,((a+n*last/27)*64+200)/8000/duration];
}

export function waveform(canvas,clip,s){
  const obj=surface(canvas);
  if(!obj)return;
  const {c,w,h}=obj,{mono,peak,rate}=clip;
  const [from,to]=span(s,mono.length/rate);
  c.fillStyle='#121714';c.fillRect(0,0,w,h);
  c.fillStyle='#1c2d26';c.fillRect(from*w,0,(to-from)*w,h);
  envelope(c,0,2,w,h-4,mono,peak,'#68756e');
  c.save();c.beginPath();c.rect(from*w,0,(to-from)*w,h);c.clip();
  envelope(c,0,2,w,h-4,mono,peak,'#91e0bc');c.restore();
  if(!s?.crop)return;
  c.fillStyle='#ffc596';for(const x of [from,to])c.fillRect(Math.round(w*x),0,1.5,h);
}

const light='#fac5a6',mint='#8fe2bd',muted='#afbeb4';
const color=(v,scale)=>{
  const k=Math.sqrt(Math.min(1,Math.abs(v/scale)));
  const [r,g,b]=v<0?[225,95,49]:[106,194,148];
  return 'rgb('+[23+r*k,32+g*k,29+b*k].map(Math.round).join(',')+')';
};

function bars(c,x,y,w,h,a,b,n){
  c.fillStyle=muted;c.textAlign='center';
  for(let i=0;i<=n;i++){
    const u=i/n;
    c.fillText(String(Math.round(a+(b-a)*u)),x+w*u,y+h+12);
  }
}

function series(g,clip,e,s,t){
  const {c,w,h}=g,x=19,y=9,W=w-38,H=h-30;
  const dur=clip.mono.length/clip.rate;
  const mode=e?.kind;
  if(mode==='valid'||mode==='crop'){
    const n=s.valid.frames,active=new Set(s.valid.data);
    c.fillStyle='#1e2823';c.fillRect(x,y,W,H);
    const [a,b]=s.crop?.data||[-1,-1];
    for(let j=0;j<n;j++){
      const dx=x+j*W/n;
      c.fillStyle=active.has(j)?mint:j>=a&&j<b?light:'#444c46';
      c.fillRect(dx,y+H*.26,Math.max(.75,W/n-1),H*.48);
    }
    bars(c,x,y,W,H,0,n-1,4);
    c.textAlign='left';c.fillStyle=muted;
    c.fillText(t('Frame index','帧下标'),x,y+H*.1);
    return {label:s.crop?'['+a+', '+b+') · '+(b-a)+t(' frames retained',' 帧保留'):
      active.size+' / '+n+t(' frames over threshold',' 帧达阈值')};
  }
  const data=e?.data||clip.mono;
  let peak=0;
  for(const v of data)peak=Math.max(peak,Math.abs(v));
  c.fillStyle='#19241f';c.fillRect(x,y,W,H);
  c.fillStyle='#314039';
  for(let i=0;i<5;i++)c.fillRect(Math.floor(x+W*i/4),y,1,H);
  envelope(c,x,y,W,H,data,peak||1,mint);bars(c,x,y,W,H,0,Math.round(dur*1000),4);
  return {label:t('Time (ms) · Peak ','时间 (ms) · 峰值 ')+short(peak)};
}

export function details(e,t,component){
  const {data:a,kind:k,shape}=e;
  const idx=t('index','下标'),time=t('Position','位置'),group=t('Component','分量'),coef=t('Coefficient','系数');
  const isFlat=['whole','locals','regional','block'].includes(k);
  const isGroup=['z','contributions','reverse'].includes(k);
  const nx=isFlat?a.length/41:isGroup?28:shape.at(-2);
  const ny=isFlat?41:isGroup?(k==='z'?20:41):shape.at(-1);
  const xLabel=isFlat?group:time;
  const yLabel=k==='posterior'?group:k==='power'?t('Frequency bin','频点'):k==='logmel'?t('Mel band','梅尔频带'):coef;
  const offset=(i,j)=>isGroup?(i*24+component)*ny+j:i*ny+j;
  const get=(i,j)=>a[offset(i,j)];
  const caption=(i,j)=>{
    let label;
    if(isFlat){
      let part='';
      if(k==='regional'||k==='locals'){
        const block=Math.floor(i/24)+(k==='locals'?1:0);
        part=(block===0?t('Whole','整词'):t('Region ','区间 ')+block)+' · ';
      }
      label=part+'G'+(1+i%24)+' / '+j;
    }else label='['+[i,...(isGroup?[component]:[]),j].join(', ')+']';
    return label+' = '+short(get(i,j));
  };
  return {nx,ny,get,caption,offset,xLabel,yLabel,isFlat,isGroup,idx};
}

export function matrix(canvas,clip,s,cursor,component,t){
  const g=surface(canvas);if(!g)return;
  const {c,w,h}=g,e=s?.e;
  if(!e||['gain','resample','normal','valid','crop'].includes(e.kind))return series(g,clip,e,s,t);
  if(['a','b','pick'].includes(e.kind))return;
  const desc=details(e,t,component);
  const {nx,ny,get,isFlat,caption,xLabel,yLabel}=desc;
  const left=33,top=22,W=w-left-7,H=h-top-20,dx=W/nx,dy=H/ny;
  let peak=0,best=0;
  const scale=e.kind==='power'?x=>Math.log1p(Math.abs(x)*1e2):x=>x;
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
    const v=Math.abs(get(i,j));
    if(v>peak){best=i*ny+j;peak=v}
  }
  const extent=scale(peak)||1;
  const box=(i,j)=>[left+i*dx,top+(ny-1-j)*dy];
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
    c.fillStyle=color(scale(get(i,j)),extent);
    const [x,y]=box(i,j);
    c.fillRect(x,y,dx+(dx>8?-.7:.4),dy+(dy>8?-.7:.4));
  }
  c.fillStyle=muted;c.textAlign='left';
  c.fillText(yLabel+' ↑',left,9);
  c.textAlign='right';
  c.fillText(xLabel+' →',left+W,9);
  for(const j of [0,Math.round((ny-1)/2),ny-1]){
    c.fillText(String(j),left-7,Math.min(top+H-3,Math.max(top+4,box(0,j)[1]+dy/2)));
  }
  c.textAlign='center';
  if(isFlat&&nx>24){
    const n=nx/24;
    for(let p=0;p<n;p++){
      const x=left+W*p/n;
      if(p){c.fillStyle='#81968a';c.fillRect(x,top,1,H)}
      c.fillStyle=muted;
      c.fillText(windows((n===4?p-1:p)*8,t).replace(t('Frames ','第 '),'').replace(t(' frames',' 帧'),''),x+W/(2*n),top+H+11);
    }
  }else{
    const last=nx-1;
    for(const i of new Set([0,Math.round(last*.25),Math.round(last*.5),Math.round(last*.75),last])){
      c.fillText(isFlat?'G'+(i+1):String(i),left+(i+.5)*dx,top+H+11);
    }
  }
  const index=cursor<0?best:Math.min(nx*ny-1,cursor);
  const i=Math.floor(index/ny),j=index%ny;
  const [x,y]=box(i,j);
  const bw=Math.max(dx,5),bh=Math.max(dy,5);
  c.strokeStyle='#1e2b20';c.lineWidth=3;c.strokeRect(x+(dx-bw)/2,y+(dy-bh)/2,bw,bh);
  c.strokeStyle='#fff';c.lineWidth=1.3;c.strokeRect(x+(dx-bw)/2,y+(dy-bh)/2,bw,bh);
  const pick=(x,y)=>Math.min(nx-1,Math.max(0,Math.floor((x-left)/dx)))*ny+
    Math.min(ny-1,Math.max(0,Math.floor((top+H-y)/dy)));
  return {label:caption(i,j),index,pick,nx,ny,peak};
}
