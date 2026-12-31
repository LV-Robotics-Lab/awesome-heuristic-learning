// Coordinates come from geometry.encode and the live C++ u/v arrays.
// All normalized plots use a square viewport. No synthetic stroke ordering.
const lime='#8bebca',amber='#ffa67f',grid='#30453d';
export function pixels(canvas,image,k=0){
  canvas.width=canvas.height=105;
  const c=canvas.getContext('2d'),shape=c.createImageData(105,105);
  for(let i=0,src=k*11025;i<11025;i++){
    const val=image[src+i],j=i*4;
    shape.data[j]=shape.data[j+1]=shape.data[j+2]=val;shape.data[j+3]=255;
  }
  c.putImageData(shape,0,0);
}
const shifted=(p,d)=>d?p.map(([x,y],i)=>[x+d[2*i],y+d[2*i+1]]):p;
const fmt=n=>(n>0?'+':'')+n.toFixed(4);

export function field(canvas,popup,signal,t){
  const c=canvas.getContext('2d');
  let latest,places=[];
  function render(){
    if(!latest||!canvas.clientWidth||!canvas.clientHeight)return;
    const {state,selection,reverse}=latest;
    const w=canvas.clientWidth,h=canvas.clientHeight,r=Math.min(2,devicePixelRatio||1);
    canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);
    c.setTransform(r,0,0,r,0,0);
    c.fillStyle='#14231e';c.fillRect(0,0,w,h);
    popup.hidden=true;places=[];
    const short=Math.min(w,h);
    function line(x,y,u,v,alpha=.65){
      c.strokeStyle=grid;c.globalAlpha=alpha;
      c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
    }
    for(let i=-6;i<=6;i++){
      const xx=w/2+i*short*.18,yy=h/2+i*short*.18;
      line(xx,0,xx,h,i===0?1:.58);line(0,yy,w,yy,i===0?1:.58);
    }
    c.globalAlpha=1;
    if(!state?.skeleton){
      c.fillStyle='#b5c6ba';c.font='12px system-ui';c.textAlign='center';
      c.fillText(t('Extract strokes','提取笔画'),w/2,h/2);return;
    }
    const ref=state.gallery?.[selection],live=state.fits?.[selection];
    const raw=!state.normalize;
    const sample=state.samples?.[0];
    let query=sample||state.normalize||state.skeleton;
    if(raw)query=query.map(([x,y])=>[(x-52)/105,(y-52)/105]);
    const flip=Boolean(reverse&&ref);
    const p=flip?ref:query,q=flip?query:ref,d=flip?live?.v:live?.u;
    const start=flip?lime:amber,end=flip?amber:lime;
    const warped=shifted(p,d);
    let span=.642;
    for(const a of [p,q,warped])if(a)for(const [x,y] of a)span=Math.max(span,Math.abs(x)+.06,Math.abs(y)+.06);
    const scale=short/(2*span),view=([x,y])=>[w/2+x*scale,h/2+y*scale];
    const point=(xy,color,radius,alpha=1,open=false)=>{
      c.beginPath();c.arc(...view(xy),radius,0,2*Math.PI);c.globalAlpha=alpha;
      if(open){c.lineWidth=1.6;c.strokeStyle=color;c.stroke()}
      else{c.fillStyle=color;c.fill()}
      c.globalAlpha=1;
    };
    const radius=Math.max(1.3,Math.min(3,short*.0125));
    if(state.normalize&&sample)for(const xy of state.normalize)point(xy,amber,radius*.48,.28);
    if(q)for(const xy of q)point(xy,end,radius*1.56,.88,true);
    if(d){
      for(let i=0;i<p.length;i++){
        const [x,y]=view(p[i]),[a,b]=view(warped[i]);
        c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.strokeStyle=start;
        c.lineWidth=1;c.globalAlpha=.55;c.stroke();c.globalAlpha=1;
        point(p[i],start,radius*.58,.56);
      }
    }
    for(let i=0;i<p.length;i++){
      point(warped[i],start,sample?radius:Math.max(1,short/133));
      const [x,y]=view(warped[i]);
      places.push({i,x,y,from:p[i],dx:d?.[2*i]||0,dy:d?.[2*i+1]||0});
    }
  }
  canvas.addEventListener('pointermove',e=>{
    const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;
    let best=18,chosen;
    for(const p of places){
      const dist=Math.hypot(p.x-x,p.y-y);
      if(dist<best){best=dist;chosen=p}
    }
    popup.hidden=!chosen;
    if(chosen)popup.textContent='#'+(chosen.i+1)+'  Δ '+fmt(chosen.dx)+'  '+fmt(chosen.dy);
  },{signal});
  canvas.addEventListener('pointerleave',()=>popup.hidden=true,{signal});
  const observer=new ResizeObserver(render);
  observer.observe(canvas);
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  return (state,selection,reverse)=>{latest={state,selection,reverse};render()};
}

export function pencil(canvas,onchange,signal){
  const c=canvas.getContext('2d',{willReadFrequently:true});
  canvas.width=canvas.height=105;
  let last,active;
  function clear(){
    c.fillStyle='#fff';c.fillRect(0,0,105,105);
    c.strokeStyle=c.fillStyle='#000';c.lineWidth=3.75;c.lineCap=c.lineJoin='round';
    active=null;last=null;
  }
  function draw(e){
    const b=canvas.getBoundingClientRect();
    const p=[105*(e.clientX-b.left)/b.width,105*(e.clientY-b.top)/b.height];
    c.beginPath();
    if(!last){c.arc(...p,c.lineWidth/2,0,2*Math.PI);c.fill()}
    else{c.moveTo(...last);c.lineTo(...p);c.stroke()}
    last=p;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(active!==null||e.button!==0)return;
    active=e.pointerId;canvas.setPointerCapture(active);draw(e);
  },{signal});
  canvas.addEventListener('pointermove',e=>{if(active===e.pointerId)draw(e)},{signal});
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(event,e=>{
      if(active!==e.pointerId)return;
      active=null;last=null;
      onchange();
    },{signal});
  }
  clear();
  return {clear,read(){
    const p=c.getImageData(0,0,105,105).data;
    return Uint8Array.from({length:11025},(_,i)=>p[i*4]);
  }};
}
