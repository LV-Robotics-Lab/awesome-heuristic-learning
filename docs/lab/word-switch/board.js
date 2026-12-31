// Orthographic observer. Every contact box uses the measured qpos. The bed,
// carriage, arrows and colour cues are illustration only and never enter RGB.
const pad=[[-120,-88],[-40,-88],[40,-88],[120,-88]];
const hues=['#8cdccc','#eab27c','#c1aff3','#a2cfef'];
const ink='#132e34',mint='#7dd8bf',orange='#ffab79';
const baseAxes=[[1,0,0],[0,1,0],[0,0,1]];
const rect=(w,h)=>[[-w,-h],[w,-h],[w,h],[-w,h]];
const plus=(p,q,v=1)=>p.map((x,i)=>x+v*q[i]);
const mul=(x,y)=>x.reduce((a,b,i)=>a+b*y[i],0);
const clip=(x,a,b)=>Math.min(b,Math.max(a,x));
function axes([w,x,y,z]){
  return [[1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y)],
    [2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x)],
    [2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)]];
}
function tiles(e){
  return [...e.letters].map((letter,i)=>{
    const j=5+7*i,p=e.q.slice(j,j+3).map(v=>v*1e3),u=axes(e.q.slice(j+3,j+7));
    return {i,p,u,letter};
  });
}
function nearest(items,pt){
  if(!pt)return;
  const d=a=>Math.hypot(a.p[0]-pt[0],a.p[1]-pt[1]);
  return items.reduce((a,b)=>d(a)<d(b)?a:b);
}
function project(ctx,W,H,az,el){
  const ca=Math.cos(az),sa=Math.sin(az),ce=Math.cos(el),se=Math.sin(el);
  const h=[ca,-sa,0],v=[sa*se,ca*se,-ce],view=[sa*ce,ca*ce,se];
  const extent=rect(261,165).map(([x,y])=>[x,y,0]);
  const sx=Math.max(...extent.map(p=>Math.abs(mul(p,h))));
  const sy=Math.max(...extent.map(p=>Math.abs(mul(p,v))));
  const k=Math.min(W/(2*sx+18),H/(2*sy+23+41*ce));
  const at=p=>{
    const q=[p[0],p[1]-30,p[2]||0];
    return [W*.5+k*mul(q,h),H*.5+k*(mul(q,v)+17*ce)];
  };
  function path(points,fill,stroke,width=1,dash=[]){
    ctx.beginPath();
    points.forEach((p,i)=>{const [x,y]=at(p);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});
    if(points.length>2)ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width*k;ctx.setLineDash(dash.map(x=>x*k));ctx.stroke();ctx.setLineDash([])}
  }
  function face(c,a,b,w,h,fill,stroke,width,dash){
    const corners=rect(w,h).map(([x,y])=>plus(plus(c,a,x),b,y));
    path(corners,fill,stroke,width,dash);
  }
  function label(c,a,b,letter,size,color){
    const [x,y]=at(c),[x1,y1]=at(plus(c,a)),[x2,y2]=at(plus(c,b));
    ctx.save();ctx.transform(x1-x,y1-y,x2-x,y2-y,x,y);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='700 '+size+'px Arial, sans-serif';ctx.fillStyle=color;
    ctx.fillText(letter,0,size*.055);ctx.restore();
  }
  function block(p,r,colors,u=baseAxes){
    for(const i of [0,1,2]){
      const a=(i+1)%3,b=(i+2)%3;
      const w=mul(u[i],view);
      if(Math.abs(w)<1e-8)continue;
      const center=plus(p,u[i],w>0?r[i]:-r[i]);
      const tone=w<0&&i===2?colors[0]:colors[i];
      face(center,u[a],u[b],r[a],r[b],tone,colors[3]||tone,.64);
    }
  }
  function marker(point,axis,normal,rad,color){
    for(const i of [-1,1])for(const j of [-1,1]){
      const a=plus(plus(point,axis,rad*i),normal,rad*j);
      path([a,plus(a,axis,-7*i)],null,color,2.1);
      path([a,plus(a,normal,-7*j)],null,color,2.1);
    }
  }
  return {at,view,k,path,face,label,block,marker};
}
function draw(ctx,W,H,az,el,e){
  const {at,k,path,face,label,block,marker,view}=project(ctx,W,H,az,el);
  const [a,b]=baseAxes;
  const items=tiles(e);
  const q=e.q.slice(0,5).map(v=>v*1000);
  const [x,y,z,l,r]=q;
  const inMotion=e.kind==='motion';
  const selected=e.action?nearest(items,inMotion&&e.pos>=101&&e.pos<=106?[x,y]:e.action[0]):null;
  const dest=e.action?.[1];
  const overlay=['detect','loss','rotate','skip','assign','queue'].includes(e.kind);
  const assigned=new Map();
  if(overlay)e.match.forEach((j,i)=>assigned.set(nearest(items,e.blocks[j]).i,i));
  const bed=ctx.createLinearGradient(0,0,W,H);
  bed.addColorStop(0,'#275965');bed.addColorStop(.45,'#204953');bed.addColorStop(1,'#193c46');
  ctx.lineJoin='round';ctx.lineCap='round';
  block([0,30,-6],[261,165,6],['#102732','#0f2b32',bed,'#3b6267']);
  face([0,30,0],a,b,255,159,null,'#66929a66',.9);
  path([[-251,-44,0],[251,-44,0]],null,'#6699a56e',1.15);
  for(const y of [0,76,152])for(let x=-200;x<=200;x+=80){
    face([x,y,0],a,b,23,23,null,'#8cb0b932',1,[3,4]);
    path([[x-3,y,0],[x+3,y,0]],null,'#b2cdd054');
    path([[x,y-3,0],[x,y+3,0]],null,'#b2cdd054');
  }
  for(let i=0;i<4;i++){
    const p=[...pad[i],.2];
    const ok=e.report?.[i]?.[5],bad=e.report?.[i]?.[1]<15&&!ok;
    const moving=dest&&dest[0]===p[0]&&dest[1]===p[1];
    const edge=bad?'#f5a079':moving?orange:ok?mint:assigned.size?hues[i]:'#85aeb2';
    face(p,a,b,25,25,'#173945',edge,moving||bad||ok?2.4:1.3);
    label(p,a,b,String(i+1),14,edge);
  }
  for(const i of [-1,1])for(const j of [-1,1]){
    const p=[248*i,30+152*j,.1];face(p,a,b,2.2,2.2,'#8db4ba88');
    path([plus(p,a,-1.4),plus(p,a,1.4)],null,'#102931',1);
  }
  // Overlay matched candidate centres or the current, unmodified command.
  if(e.action){
    const [src,dst]=e.action;
    const s=[...src,.5],d=[...dst,.5];
    path([s,d],null,'#ffbc88',1.9,[5,5]);
    marker(d,a,b,24,orange);
  }
  if(overlay&&e.queue?.length)for(const [src,dst] of e.queue)
    path([[...src,.4],[...dst,.4]],null,'#f4c89d',1.2,[3,4]);
  for(const item of items){
    const [u,v]=item.u;
    const dx=1+item.p[2]*.11,dy=1+item.p[2]*.2;
    face([item.p[0]+dx,item.p[1]+dy,0],u,v,18.7,18.7,'#061b204f');
  }
  if(overlay)for(let i=0;i<e.match.length;i++){
    path([[...e.blocks[e.match[i]],.4],[...pad[i],.4]],null,hues[i],1.4,[3,4]);
  }
  items.sort((p,q)=>mul(p.p,view)-mul(q.p,view));
  for(const tile of items){
    const {i,p,u,letter}=tile,[a,b,n]=u,top=plus(p,n,9.05);
    const active=tile===selected||e.moved===i;
    const index=assigned.get(i),focused=index!=null||active;
    const tint=index!=null?hues[index]:active?orange:'#f5e8cc';
    const edge=active?'#deb37e':'#ddcbaa';
    block(p,[18,18,9],['#90735c','#c4a87f',edge,'#775f493d'],u);
    if(mul(n,view)>0){
      face(top,a,b,17.4,17.4,tint,'#fff6de99',.8);
      label(top,a,b,letter,24,ink);
      if(focused)marker(top,a,b,21.8,index!=null?hues[index]:orange);
      else if(overlay){
        const j=e.blocks.findIndex(([x,y])=>Math.hypot(x-p[0],y-p[1])<4);
        if(j>=0)marker(top,baseAxes[0],baseAxes[1],21.4,e.wide[j]?orange:mint);
      }
    }
  }
  // Two 5 × 24 × 26 mm pads. Their inner faces are x−l and x+r.
  // A light crossbar illustrates the gantry without obscuring the pick.
  const steel=['#527789','#8da8ae','#c2d9d7','#254851'];
  const copper=['#a85b34','#d8844e','#f9ad70','#824b34'];
  const dark=['#1d343b','#37545b','#587781','#223c40'];
  ctx.save();
  const fade=(inMotion||e.kind==='act') ? .97 : .56;
  ctx.globalAlpha=fade;
  const fingers=[[x-l-2.5,-1],[x+r+2.5,1]].sort((p,q)=>(p[0]-q[0])*view[0]);
  for(const [cx,sign] of fingers){
    block([cx,y,z+13],[2.5,12,13],copper);
    block([cx+sign*.4,y,z+29],[3.4,10,4],dark);
    block([cx+sign*.4,y,z+35],[3,6,3],steel);
  }
  block([x,y,z+41],[36,6.5,3.3],steel);
  block([x,y,z+46],[12,9,3.5],dark);
  block([x,y,z+51],[8,6,1.4],copper);
  ctx.restore();
}

export function board(canvas,signal){
  const ctx=canvas.getContext('2d');
  const image=document.createElement('canvas');
  image.width=520;image.height=400;
  const cam=image.getContext('2d'),pixels=cam.createImageData(520,400);
  let e,raw=false,buffer,last,az=-.045,el=.986,drag;
  function sensor(data){
    if(last===data)return;
    const rgba=pixels.data;
    for(let i=0,j=0;i<data.length;i+=3,j+=4){
      rgba[j]=data[i];rgba[j+1]=data[i+1];rgba[j+2]=data[i+2];rgba[j+3]=255;
    }
    cam.putImageData(pixels,0,0);last=data;
  }
  function paint(){
    const {width:w,height:h}=canvas.getBoundingClientRect();
    if(w<1||h<1)return;
    const d=Math.min(2.5,devicePixelRatio||1),W=Math.round(w*d),H=Math.round(h*d);
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
    if(!e)return;
    if(raw){
      if(!buffer)return;
      sensor(buffer);
      const k=Math.min((w-6)/520,(h-6)/400);
      ctx.imageSmoothingEnabled=k<1;
      ctx.drawImage(image,(w-520*k)/2,(h-400*k)/2,520*k,400*k);
    }else draw(ctx,w,h,az,el,e);
  }
  function reset(){az=-.045;el=.986;paint()}
  canvas.onpointerdown=ev=>{
    if(raw||ev.button!==0)return;
    drag=[ev.clientX,ev.clientY,az,el];canvas.setPointerCapture(ev.pointerId);
  };
  canvas.onpointermove=ev=>{
    if(!drag||raw)return;
    az=drag[2]+(ev.clientX-drag[0])*.008;
    el=clip(drag[3]+(ev.clientY-drag[1])*.006,.51,1.55);
    paint();
  };
  canvas.onpointerup=canvas.onlostpointercapture=canvas.onpointercancel=()=>{drag=null};
  canvas.ondblclick=reset;
  canvas.onkeydown=ev=>{
    if(raw)return;
    if(ev.key==='Home')reset();
    else if(ev.key==='ArrowLeft')az-=.12;
    else if(ev.key==='ArrowRight')az+=.12;
    else if(ev.key==='ArrowUp')el=clip(el+.1,.51,1.55);
    else if(ev.key==='ArrowDown')el=clip(el-.1,.51,1.55);
    else return;
    ev.preventDefault();paint();
  };
  const ro=new ResizeObserver(paint);ro.observe(canvas);
  signal.addEventListener('abort',()=>{ro.disconnect();last=buffer=e=null},{once:true});
  return {reset,show(event,data,camera){e=event;buffer=data;raw=camera;canvas.dataset.raw=String(raw);paint()}};
}
