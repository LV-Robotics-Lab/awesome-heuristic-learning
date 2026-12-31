import {weight} from './detector.js';
import {num} from './guide.js';

const hot='#ffad80',mint='#85dfbd',dim='#abbdb0',ink='#e3eee7',faint='#35463b';
const clip=(a,m,n)=>Math.min(n,Math.max(a,m));
function setup(canvas){
  const w=Math.floor(canvas.clientWidth),h=Math.floor(canvas.clientHeight);
  if(!w||!h)return null;
  const d=Math.min(devicePixelRatio||1,2),ctx=canvas.getContext('2d');
  if(canvas.width!==Math.round(w*d))canvas.width=Math.round(w*d);
  if(canvas.height!==Math.round(h*d))canvas.height=Math.round(h*d);
  ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
  ctx.font='11px ui-monospace, SFMono-Regular, Menlo, monospace';
  const box=(x,y,width,height,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,width,height)};
  const text=(s,x,y,c=dim,align='left')=>{ctx.fillStyle=c;ctx.textAlign=align;ctx.fillText(s,x,y)};
  const line=(ax,ay,bx,by,c,width=1)=>{
    ctx.strokeStyle=c;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();
  };
  return {w,h,ctx,box,text,line};
}
function wave(g,pcm,e,cn){
  const {w,h,text,box,line,ctx}=g;
  const y0=4,H=clip(h*.23,43,79),mid=y0+H/2;
  const secs=(pcm.length/16000).toFixed(2)+' s';
  const stop=cn?Math.min(w,(e?.frame||0)*320/pcm.length*w):w;
  const start=cn?Math.max(0,stop-20480/pcm.length*w):0;
  box(0,y0,w,H,'#101512');box(start,y0,stop-start,H,'#223d31');
  line(0,mid,w,mid,'#405949');
  let peak=1;
  for(const v of pcm)peak=Math.max(peak,Math.abs(v));
  const f=(H*.45)/peak;
  for(let j=0;j<w;j++){
    const i=Math.floor(j*pcm.length/w),k=Math.floor((j+1)*pcm.length/w);
    let lo=0,hi=0;
    for(let a=i;a<k;a++){lo=Math.min(lo,pcm[a]);hi=Math.max(hi,pcm[a])}
    box(j,mid-hi*f,1,Math.max(.65,(hi-lo)*f),j>=start&&j<stop?mint:'#526759');
  }
  if(cn){
    for(const x of [w*9600/pcm.length,w*(pcm.length-9600)/pcm.length]){
      ctx.setLineDash([2,3]);line(x,y0,x,y0+H,'#7d9386');ctx.setLineDash([]);
    }
    line(stop-.5,y0,stop-.5,y0+H,hot,1.5);
  }else{
    for(let j=1;j<32;j++)line(w*j/32,y0+H-3,w*j/32,y0+H,'#87ad95');
  }
  text('0',0,y0+H+12);
  text(cn?'−600 ms  ·  PCM16  ·  +600 ms':'16 kHz  ·  32 × 500',w/2,y0+H+12,dim,'center');
  text(secs,w,y0+H+12,dim,'right');
  return y0+H+22;
}

function matrix(frame,t){
  const {e,cn,python,model}=frame;
  if(cn){
    if(e?.vector){
      const b=e.block;
      return {title:e.acc==null?t('Base features','基础特征'):t('Block ','块 ')+b+' · x × w',
        nx:64,ny:16,values:e.acc==null?e.vector:Float64Array.from(e.vector,(v,i)=>v*weight(model,b*1024+i))};
    }
    const values=new Uint8Array(1024);
    if(e)for(let i=0;i<64;i++){
      const j=((e.head+i)&63)*16;values.set(e.mel.subarray(j,j+16),i*16);
    }
    return {title:t('Mel window','梅尔频带窗'),nx:64,ny:16,values,limit:190,mel:true};
  }
  if(!e||e.kind==='frames')return null;
  if(e.kind==='score'){
    return {title:t('Contribution per weight','每项点积贡献'),nx:16,ny:10,
      values:Float64Array.from(python.features.data,(v,i)=>v*python.weights.data[i])};
  }
  const [nx,ny]=e.shape.length===2?e.shape:e.data.length===160?[16,10]:[e.data.length,1];
  const title=e.kind==='packed'?'uint8':e.complex?'Re('+e.kind+')':e.kind;
  return {title,nx,ny,values:e.data,log:e.kind==='magnitudes'||e.kind==='sums'||e.kind==='bands'};
}
function heat(g,m,y,H,cursor){
  const {ctx,box,w,text,line}=g;
  const {title,nx,ny,values,log,mel}=m;
  const label=title+' · '+nx+'×'+ny;
  const rawMin=Math.min(...values),rawMax=Math.max(...values);
  const cap=m.limit||Math.max(Math.abs(rawMin),Math.abs(rawMax),1e-15);
  const norm=v=>clip(log?Math.log1p(Math.abs(v))/Math.log1p(cap):Math.abs(v)/cap,0,1);
  text(label,0,y+10,ink);
  text(log?'log · |x|':rawMin<0?'−  /  +':'0  →  +',w,y+10,rawMin<0?hot:mint,'right');
  const top=y+17,height=Math.max(8,H-20);
  if(ny===1){
    const axis=top+height*(rawMin<0?.5:1);
    box(0,top,w,height,'#101512');
    for(let j=0;j<nx;j++){
      const v=values[j],b=norm(v)*height*(rawMin<0?.49:.98);
      box(j*w/nx+.8,axis+(v<0?0:-b),Math.max(1,w/nx-1.6),Math.max(1,b),v<0?hot:mint);
    }
    line(0,axis,w,axis,faint);
  }else{
    const W=Math.floor(w),Y=Math.floor(height);
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
      const v=values[ny*i+j],a=Math.sqrt(norm(v));
      const left=Math.floor(i*W/nx),right=Math.floor((i+1)*W/nx);
      const u=Math.floor((ny-j-1)*Y/ny),v2=Math.floor((ny-j)*Y/ny);
      const color=v<0?[255,146,97]:[104,235,188],start=[25,37,31];
      const fill='rgb('+start.map((r,k)=>Math.round(r+(color[k]-r)*a)).join(',')+')';
      box(left,top+u,right-left-(nx<45?.45:.12),Math.max(.8,v2-u-(ny<=20?.6:0)),fill);
    }
  }
  let index=cursor;
  if(index<0||index>=values.length){
    const max=Math.max(Math.abs(rawMin),Math.abs(rawMax));
    index=values.findIndex(v=>Math.abs(v)===max);
    if(mel){
      const last=values.slice(-16);
      index=1008+last.indexOf(Math.max(...last));
    }
  }
  const column=Math.floor(index/ny),row=index%ny;
  const x=column*w/nx,dy=(ny-1-row)*height/ny;
  ctx.strokeStyle='#ffcd94';ctx.lineWidth=1.3;
  ctx.strokeRect(x+.4,top+dy+.2,Math.max(1,w/nx-1.1),Math.max(1,height/ny-.6));
  return {top,height,nx,ny,index,readout:'['+column+(ny>1?', '+row:'')+'] = '+num(values[index])};
}
function timeline(g,y,H,frame){
  const {w,box,text,line,ctx}=g;
  const {e,scores,hits}=frame;
  const threshold=e?.threshold||5900;
  const min=Math.min(-6000,...scores.map(r=>r[1])),max=Math.max(12000,...scores.map(r=>r[1]));
  const x=st=>st*w/(e?.frames||1),v=s=>y+H-4-(s-min)/(max-min)*(H-9);
  box(0,y,w,H,'#101512');line(0,v(0),w,v(0),faint);
  ctx.setLineDash([4,3]);line(0,v(threshold),w,v(threshold),hot);ctx.setLineDash([]);
  text('Σ₅ ≥ '+threshold,4,clip(v(threshold)-5,y+10,y+H-4),hot);
  for(let j=0;j<scores.length;j++){
    const [f,s]=scores[j];
    if(j){const p=scores[j-1];line(x(p[0]),v(p[1]),x(f),v(s),mint,1.7)}
    box(x(f)-1.6,v(s)-1.6,3.2,3.2,mint);
  }
  for(const hit of hits)line(x(hit),y,x(hit),y+H,hot,2);

}
export function plot(canvas,frame,cursor,t){
  const g=setup(canvas);
  if(!g)return null;
  const top=wave(g,frame.display,frame.e,frame.cn),m=matrix(frame,t);
  const space=g.h-top,scoreH=frame.cn?clip(space*.32,48,86):0;
  let out=null;
  if(!m){
    const {text,w,box}=g;
    text(t('PCM · frame peaks','PCM · 每帧峰值'),0,top+11,ink);
    const H=Math.max(12,space-29);
    for(let i=0;i<32;i++){
      let peak=0;for(let j=i*500;j<(i+1)*500;j++)peak=Math.max(peak,Math.abs(frame.display[j]));
      box(i*w/32+1,top+19,w/32-2,H,'#1e3026');
      const bar=peak/32768*H;box(i*w/32+1,top+19+H-bar,w/32-2,bar,mint);
    }
    g.line(0,top+19+H,w,top+19+H,faint);
  }else out=heat(g,m,top,space-scoreH-(frame.cn?8:0),cursor);
  if(frame.cn)timeline(g,g.h-scoreH,scoreH,frame);
  return out;
}

export function rocPlot(canvas,ref,t){
  const g=setup(canvas);
  if(!g)return;
  const {w,h,line,text,ctx}=g;
  const x=a=>30+(w-41)*a,y=a=>h-20-(h-31)*a;
  for(let i=0;i<=4;i++){
    const p=i/4;
    line(x(0),y(p),x(1),y(p),faint);line(x(p),y(0),x(p),y(1),faint);
    text((p*100)+'',x(p),y(0)+14,dim,'center');
    if(i%2===0)text(p*100+'',x(0)-5,y(p)+3,dim,'right');
  }
  ctx.setLineDash([3,4]);line(x(0),y(0),x(1),y(1),'#6e8478');ctx.setLineDash([]);
  for(const [metric,color]of [[ref.pcm,mint],[ref.unit,hot]]){
    let a=0,b=0;
    for(const count of metric.falsePositiveCount){
      const next=count/metric.negative;
      line(x(a),y(b),x(next),y(b),color,1.6);
      line(x(next),y(b),x(next),y(b+1/metric.positive),color,1.6);
      a=next;b+=1/metric.positive;
    }
    line(x(a),y(b),x(1),y(b),color,1.6);
  }
  text(t('False positives % →','误报率 % →'),w-17,h-31,ink,'right');
  text(t('↑ Recall %','↑ 召回率 %'),w-17,h-47,ink,'right');
}
