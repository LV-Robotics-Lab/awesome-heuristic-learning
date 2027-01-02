// Both instruments read only observations that have already reached the playhead.
const ink='#edf4ef',dim='#a3afa8',blue='#95d4db',gold='#ebc66e',orange='#ff9467',mint='#94dfb7';
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
export const fmt=v=>typeof v==='number'?String(+v.toFixed(3)):'—';

function tools(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio||1);
  if(!w||!h)return;
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
  }
  const g=canvas.getContext('2d');
  g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);
  const box=(x,y,b,a,r,fill,stroke)=>{
    g.beginPath();g.roundRect(x,y,b,a,r);
    if(fill){g.fillStyle=fill;g.fill()}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke()}
  };
  const word=(s,x,y,align='left',fill=ink,n=12,weight=500)=>{
    g.textAlign=align;g.textBaseline='middle';g.fillStyle=fill;
    g.font=weight+' '+n+'px ui-monospace, Menlo, monospace';g.fillText(s,x,y);
  };
  const line=(a,b,c,d,color=ink,size=1)=>{
    g.strokeStyle=color;g.lineWidth=size;
    g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.stroke()
  };
  const dot=(x,y,r,color)=>{
    g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
  };
  return {w,h,g,box,line,word,dot}
}

export function scope(canvas,e,c,history,t){
  const s=tools(canvas);
  if(!s||!c)return;
  const {g,w,h,box,line,word,dot}=s;
  const clean=c.clean;
  const n=e?.n??-1,baseline=c.file.endsWith('baseline.py');
  const narrow=w<417;
  const pad=narrow?8:14;
  const r=Math.min((w*.37-2*pad)/2,(h-42)*.54,78);
  const cx=pad+r+7,cy=r+24,rhs=2*cx,span=w-rhs-pad;
  const font=narrow?10:12;
  const top=cy+27,L=pad+33,R=w-pad-5,B=h-26,H=B-top;
  const max=clean?460:1600,N=clean?50:70;
  const samples=history.slice(Math.max(0,n-N+1),n);
  if(e)samples.push(e);
  // A full-scale analog meter keeps its range even when the history zooms.
  box(.6,.6,w-1.2,h-1.2,10,'#19221f','#34443d');
  box(pad,10,r*2+14,cy+8,8,'#eee9d7','#f8f4de');
  const ang=v=>Math.PI*(1.13+.74*clamp(v/1023,0,1));
  const at=(v,radius)=>[cx+Math.cos(ang(v))*radius,cy+Math.sin(ang(v))*radius];
  for(let i=0;i<=32;i++){
    const f=i*1023/32;
    line(...at(f,r),...at(f,r*(i%4?.94:.86)),i<27?'#3f4b44':'#bd4e28',i%4?1:1.7);
  }
  for(const v of [0,512,1023]){
    const a=at(v,r*.66);
    word(v,a[0],a[1],'center','#4f5547',Math.max(8,Math.round(r*.17)),600);
  }
  const needle=(v,color,width)=>{
    if(!Number.isFinite(v))return;
    const [x,y]=at(v,.97*r);
    line(cx,cy,x,y,color,width);dot(x,y,1.5,color);
  };
  if(clean)needle(e?.y,'#267752',3);
  else if(!baseline&&e?.bg!=null)needle(e.bg+Math.max(9,4*(e.noise||0)),'#267752',3);
  needle(e?.x,'#cb4418',1.8);
  dot(cx,cy,5,'#304336');dot(cx,cy,2,'#8d9286');
  word(n<0?'—':e.x,cx,cy+10,'center','#38443b',13,700);
  if(clean){
    const m=e?.cycleEnd?e:null;
    const values=[[t('Reading','读数'),e?.x,orange],[t('Estimate','估计'),m?.y,mint],[t('Target','真值'),e?.target,ink]];
    for(const [i,[name,v,color]] of values.entries()){
      const mid=16+(i+.5)*(cy-4)/3;
      const before=rhs+(narrow?58:74),after=w-pad-(narrow?44:56);
      word(name,rhs,mid,'left',dim,font);
      word(typeof v==='number'?v.toFixed(1):'—',w-pad,mid,'right',color,font+1,650);
      if(after-before>19){
        box(before,mid-4,after-before,8,3,'#394641');
        if(v!=null)box(before,mid-4,(after-before)*v/1023,8,3,color);
      }
    }
  }else{
    const bg=e?.bg,alarm=e?.y===true;
    const state=e?.verdict==='tp'?t('Hit','命中'):e?.verdict==='fp'?t('False alarm','误报'):
      e?.verdict==='fn'?t('Miss','漏检'):e?.quiet?t('Quiet','静默'):n<14&&!baseline?t('Warm-up','预热'):t('Listening','检测中');
    const bright=e?.verdict==='tp'?mint:e?.verdict?orange:dim;
    dot(rhs+5,22,5,alarm?bright:'#3a4b43');
    word(state,rhs+17,22,'left',bright,font+1,650);
    if(!narrow)word(n>=0?(n/100).toFixed(2)+' s':'—',w-pad,22,'right',dim,font);
    const M=baseline?2:6,a=(span+3)/M;
    const patch=samples.slice(-M);
    const mid=cy*.47+9;
    for(let i=0;i<M;i++){
      const v=patch[i-M+patch.length]?.x;
      const high=v!=null&&bg!=null&&v>=bg+9;
      const color=high?mint:v!=null?'#33483f':'#26332d';
      const x=rhs+i*a;
      box(x,mid-11,a-4,22,4,color,v!=null&&!high?'#4b6056':null);
      if(v!=null&&a>24)word(v,x+(a-4)/2,mid,'center',high?'#113c29':ink,Math.min(12,Math.floor((a-5)*.47)));
    }
    const limit=bg!=null?bg+Math.max(9,4*(e.noise??0)):null;
    const desc=baseline?t('Change','变化')+'  '+(patch.length===2?patch[1].x-patch[0].x:'—')+' / 23':
      e?.quiet&&!alarm?t('Rearm','重新启用')+'  '+e.quiet*10+' ms':
      (narrow?t('Base','基准'):t('Background','背景'))+' '+fmt(bg)+'   '+t('Gate','门限')+' '+fmt(limit);
    word(desc,rhs,cy+2,'left',dim,font);
  }
  if(H<35)return;
  // The level strip is the actual 70-point queue or the last 50 estimates.
  let low=1023,high=0;
  for(const a of samples)for(const v of clean?[a.x,a.target,a.y]:[a.x])if(Number.isFinite(v)){low=Math.min(low,v);high=Math.max(high,v)}
  if(!samples.length){low=0;high=1023}
  const center=(low+high)*.5,step=Math.max(30,Math.ceil((high-low+8)/20)*10);
  low=Math.max(0,Math.floor((center-step)/10)*10);
  high=Math.min(1023,Math.ceil((center+step)/10)*10);
  const gap=(R-L)/N;
  const px=i=>R-(n-i+.5)*gap,py=v=>B-H*clamp((v-low)/(high-low),0,1);
  box(L,top,R-L,H,4,'#111815');
  for(const v of [low,Math.round((low+high)/2),high]){
    if(v!==high&&v!==low&&H<55)continue;
    line(L,py(v),R,py(v),'#31413a');
    word(v,L-5,py(v),'right',dim,font);
  }
  if(!clean&&!baseline){
    box(R-15*gap,top,9*gap,H,0,'rgba(137,212,224,.10)');
    box(R-6*gap,top,6*gap,H,0,'rgba(156,223,179,.12)');
    if(e?.bg!=null){
      line(R-15*gap,py(e.bg),R-6*gap,py(e.bg),blue,2);
      line(R-6*gap,py(e.bg+9),R,py(e.bg+9),mint,1.4);
    }
  }
  const drawSeries=(key,color,size)=>{
    g.strokeStyle=color;g.beginPath();let prev=false;
    for(const a of samples){
      if(a[key]==null){prev=false;continue}
      const x=px(a.n),y=py(a[key]);
      if(prev)g.lineTo(x,y);else g.moveTo(x,y);
      prev=true;
    }
    g.lineWidth=size;g.stroke();
  };
  if(clean){
    drawSeries('x','#aa735d',1);
    for(const a of samples)dot(px(a.n),py(a.x),1.4,orange);
    drawSeries('target',ink,1.7);drawSeries('y',mint,2.2);
  }else{
    for(const a of samples){
      const x=px(a.n),y=py(a.x);
      if(a.target)line(x,top,x,B,gold,1.6);
      if(a.y)dot(x,top+6,3.7,a.verdict==='tp'?mint:orange);
      if(a.verdict==='fn')word('×',x,top+8,'center',orange,14,600);
      line(x,B,x,y,'#506159',Math.max(1,gap*.5));dot(x,y,narrow?1.35:2.25,a.n===n?orange:ink);
    }
  }
  const left=clean?t('50 samples','50 个采样点'):baseline?t('70 samples','70 个采样点'):t('9 reference · 6 recent','9 点背景 · 6 点确认');
  word(left,pad,B+14,'left',dim,font);
  word((n+1)+' / '+max,w-pad,B+14,'right',dim,font);
}
