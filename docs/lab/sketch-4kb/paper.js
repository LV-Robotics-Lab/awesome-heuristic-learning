// Only viewer graphics live here. The solver never sees a canvas, a target
// category, the rest of the official test drawing, or the diagnostic charts.
export function shape(figure){
  // Geometric view of the released integer representation, before fitting.
  // These points are for inspecting the decoder, not for completing ink.
  return figure.map(row=>Array.from({length:36},(_,point)=>{
    const t=point/35;
    return [0,1].map(axis=>{
      let n=row[axis]+(t-.5)*row[10+axis];
      for(let harmonic=1;harmonic<=4;harmonic++)n+=Math.sin(3.14*harmonic*t)*row[2*harmonic+axis];
      return n;
    });
  }));
}
function transform(lines,width,height,padding,square=false){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const stroke of lines)for(const [x,y] of stroke){
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
  }
  const scale=square ? .84*Math.min(width,height)/Math.max(.5,x1-x0,y1-y0):
    Math.min((width-padding*2)/Math.max(.5,x1-x0),(height-padding*2)/Math.max(.5,y1-y0));
  return (x,y)=>[width/2+(x-(x1+x0)/2)*scale,height/2+(y-(y1+y0)/2)*scale];
}
function start(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return null;
  const ratio=Math.min(3,Math.max(1.6,devicePixelRatio||1));
  const a=Math.round(w*ratio),b=Math.round(h*ratio);
  if(canvas.width!==a||canvas.height!==b){canvas.width=a;canvas.height=b}
  const ctx=canvas.getContext('2d');
  ctx.setTransform(a/w,0,0,b/h,0,0);
  ctx.clearRect(0,0,w,h);
  ctx.lineCap=ctx.lineJoin='round';
  return {ctx,w,h};
}
function draw(ctx,project,lines,color,weight,dashes=[]){
  ctx.strokeStyle=ctx.fillStyle=color;ctx.lineWidth=weight;ctx.setLineDash(dashes);
  for(const line of lines){
    if(!line.length)continue;
    let point=project(...line[0]),length=0;
    ctx.beginPath();ctx.moveTo(...point);
    for(const p of line.slice(1)){
      const next=project(...p);
      length+=Math.hypot(next[0]-point[0],next[1]-point[1]);point=next;
      ctx.lineTo(...point);
    }
    ctx.stroke();
    if(length<weight*.6){ctx.beginPath();ctx.arc(...point,.76*weight,0,2*Math.PI);ctx.fill()}
  }
  ctx.setLineDash([]);
}

export function length(s){
  let value=0;
  for(let i=1;i<s.length;i++)value+=Math.hypot(s[i][0]-s[i-1][0],s[i][1]-s[i-1][1]);
  return value;
}
// Only clip the *current*, already accepted stroke. A paused or reviewed
// event renders in full. Later strokes do not exist until the next call.
export function through(s,left){
  const out=[s[0]];
  for(let i=1;i<s.length&&left>0;i++){
    const [x,y]=s[i-1],dx=s[i][0]-x,dy=s[i][1]-y,d=Math.hypot(dx,dy);
    out.push(d<=left?s[i]:[x+dx*left/d,y+dy*left/d]);
    left-=d;
  }
  return out;
}
export function sheet(canvas,{ink,hand,completed,accepted,proposal,reference,reveal,next,markers}){
  const frame=start(canvas);
  if(!frame)return;
  const {w,h,ctx}=frame,unit=Math.min(w,h);
  const size=unit/1080,pen=hand?11*size:Math.max(2.3,unit*.011);
  const project=hand?(x,y)=>[x*size,y*size]:
    transform([...(reveal?reference:ink),...proposal],w,h,0,true);
  if(reveal)draw(ctx,project,reference,'#108774',pen*.83,[5,6]);
  if(next&&completed){
    draw(ctx,project,proposal.slice(1),'#b8b0cb',pen*.58,[3,6]);
    draw(ctx,project,proposal.slice(0,1),'#7242bc',pen);
  }else{
    draw(ctx,project,proposal,completed?'#7242bc':'#a994d0',pen*.94,completed?[]:[6,4]);
  }
  draw(ctx,project,accepted,'#6414af',pen);
  draw(ctx,project,ink,'#111',pen);
  if(markers)for(const stroke of markers)for(const p of stroke){
    ctx.beginPath();ctx.arc(...project(...p),Math.max(2.45,pen*.72),0,2*Math.PI);
    ctx.fillStyle='#e67339';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.stroke();
  }
  if(ink.length&&!completed){
    const tip=accepted.at(-1)?.at(-1)||ink.at(-1).at(-1);
    const at=project(...tip);
    ctx.beginPath();ctx.arc(...at,Math.max(4,pen*1.28),0,2*Math.PI);
    ctx.fillStyle='#e66437';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.8;ctx.stroke();
  }
}
export function thumbnail(canvas,figure,selected=-1){
  const frame=start(canvas);
  if(!frame||!figure)return;
  const {w,h,ctx}=frame,paths=shape(figure);
  const project=transform(paths,w,h,Math.max(5,Math.min(w,h)*.105));
  const pen=Math.max(1.7,Math.min(3.5,w*.018));
  draw(ctx,project,paths,selected<0?'#483763':'#aaa1b8',pen);
  if(paths[selected])draw(ctx,project,[paths[selected]],'#d4592b',pen*1.3);
}
export function scores(canvas,event){
  const frame=start(canvas);
  if(!frame)return;
  const {ctx,w,h}=frame;
  const width=w/97;
  // Match the author's bar heights. The text exposes the raw explained
  // fraction, while the bars use the negative log of residual variance.
  const bars=Array.from({length:97},(_,i)=>-Math.log(Math.max(.0001,1-(event?.scores[i]||0))));
  const high=Math.max(1e-6,...bars);
  for(let i=0;i<97;i++){
    const leader=event?.best?.id===i+1;
    const seen=event?.figure>i;
    const height=Math.max(1.8,bars[i]/high*(h-2));
    ctx.fillStyle=leader?'#ffb784':seen?'#c6acec':'#526060';
    const size=leader?Math.max(3,width):Math.max(.85,width*.72);
    ctx.fillRect(i*width+(width-size)*.5,h-height,size,height);
  }
}
