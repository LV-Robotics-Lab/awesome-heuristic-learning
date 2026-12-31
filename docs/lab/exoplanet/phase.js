import {number,focus} from './guide.js';

const colors={G:'#8be2c6',L:'#ffd593',O:'#bcaaff',E:'#83cbfd'};
const tau=2*Math.PI;
export function context(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(3,devicePixelRatio||1);
  if(!w||!h)return;
  if(canvas.width!==Math.round(w*d))canvas.width=Math.round(w*d);
  if(canvas.height!==Math.round(h*d))canvas.height=Math.round(h*d);
  const c=canvas.getContext('2d');
  c.setTransform(d,0,0,d,0,0);
  c.clearRect(0,0,w,h);
  return {c,w,h};
}
function line(c,x1,y1,x2,y2,color,width=1){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();
}
function dot(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,tau);c.fill();
}
function label(c,msg,x,y,color='#abb8b8',align='left',font='11px system-ui'){
  c.textAlign=align;c.textBaseline='middle';c.font=font;c.fillStyle=color;c.fillText(msg,x,y);
}

// This small illustration is a time marker. Its circles have fixed relative
// radii. Only the angle, event window and transit timing use catalog numbers.
function disk(c,x,y,r,elapsed,period,duration){
  const a=(elapsed/period-.25)*tau,da=Math.PI*Math.min(1,duration/period);
  const halo=c.createRadialGradient(x,y,0,x,y,r*1.55);
  halo.addColorStop(.18,'#ffbb551a');halo.addColorStop(.60,'#ff994422');halo.addColorStop(1,'#ff994400');
  dot(c,x,y,r*1.55,halo);
  c.beginPath();c.arc(x,y,r,0,tau);c.lineWidth=1.2;c.strokeStyle='#506165';c.stroke();
  c.beginPath();c.arc(x,y,r,Math.PI*1.5-da,Math.PI*1.5+da);
  c.lineWidth=3.5;c.strokeStyle='#ff9768';c.stroke();
  for(let i=0;i<24;i++){
    const p=i*tau/24,ca=Math.cos(p),sa=Math.sin(p),d=r+(i%6?3:6);
    line(c,x+r*ca,y+r*sa,x+d*ca,y+d*sa,i%6?'#435055':'#95b2b4');
  }
  const q=r*.695;
  const globe=c.createRadialGradient(x-q*.22,y-q*.18,q*.08,x,y,q);
  globe.addColorStop(0,'#fffaca');globe.addColorStop(.49,'#ffe39c');globe.addColorStop(.9,'#f9ad5c');globe.addColorStop(1,'#e77839');
  dot(c,x,y,q,globe);
  const relative=(elapsed-Math.round(elapsed/period)*period)/duration;
  if(Math.abs(relative)<.65){
    const px=x+relative*q*2.25;
    dot(c,px,y,q*.143,'#2f2228');dot(c,px+q*.018,y+q*.015,q*.127,'#111923');
  }
  dot(c,x+r*Math.cos(a),y+r*Math.sin(a),4.5,'#151e22');
  dot(c,x+r*Math.cos(a),y+r*Math.sin(a),3.4,'#fff1e4');
}

export function curves(api){
  const {$,t,signal}=api;
  const canvas=$('.exo-light'),rail=$('.exo-bin'),output=$('.exo-sample'),channel=$('.exo-channel');
  let star,series,ev,bounds=[],view='L',index=40;
  for(const k of ['G','L','O','E'])channel.add(new Option(k,k));
  function draw(){
    if(!star)return;
    const box=context(canvas);if(!box)return;
    const {w,h,c}=box,selected=focus(ev);
    const period=star.period*24,duration=star.duration;
    // The dataset gives spans, not original timestamps for individual bins.
    const dt=(index/(series[view].length-1)-.5)*(view==='L'?8*duration:period);
    const phase=dt/period,folded=phase>0.5||phase<-.5?phase-Math.round(phase):phase;
    const local=dt/(8*duration);
    const width=Math.min(w*.345,Math.max(105,h*.54));
    const cut=Math.round(h*.625),rad=Math.max(15,Math.min((cut-40)/2-7,(width-19)/2));
    const dx=width/2,dy=(cut-33)/2;
    disk(c,dx,dy,rad,dt,period,duration);
    const hour=Math.abs(dt)>=100?number(dt/24,4)+' d':number(dt,4)+' h';
    label(c,'Δt ≈ '+hour,dx,cut-22,'#fbe3be','center',w<355?'10px monospace':'11px monospace');
    label(c,t('Timing sketch','时序示意'),dx,cut-7,'#a5b4b4','center');
    bounds=[];
    function drawPlot(keys,left,top,width,height){
      const main=keys[0],isLocal=main==='L',cursor=isLocal?local:folded;
      const x=left+3,y=top+20,widthIn=width-6,heightIn=height-37;
      if(heightIn<8)return;
      const al=keys.flatMap(k=>Array.from(series[k]));
      const lo=Math.min(...al),hi=Math.max(...al),span=hi-lo||1;
      const fx=i=>x+widthIn*i/(series[main].length-1);
      const fy=v=>y+heightIn*(hi===lo?.5:.07+.86*(hi-v)/span);
      const on=keys.some(k=>selected[k]),name=keys.includes(view)?view:main;
      const marked=selected[main],ll=series[main].length;
      c.fillStyle=on?'#28302d':'#1a2327';c.fillRect(x,y,widthIn,heightIn);
      if(Array.isArray(marked)){
        for(const [a,b] of marked){
          const ax=fx(Math.max(0,a-.5)),bx=fx(Math.min(ll-1,b-.5));
          c.fillStyle='#ffac6832';c.fillRect(ax,y,bx-ax,heightIn);
        }
      }
      for(let j=1;j<4;j++)line(c,x+widthIn*j/4,y,x+widthIn*j/4,y+heightIn,'#839b9d32');
      line(c,x,y+heightIn/2,x+widthIn,y+heightIn/2,'#839b9d26');
      let at=x;
      for(const k of keys){
        label(c,k,at,top+9,colors[k],'left','bold 12px monospace');
        if(k===view)line(c,at,top+16,at+8,top+16,colors[k],2);
        at+=14;
      }
      const full=w>465;
      const caption=main==='O'?t('Odd / even','奇 / 偶次'):isLocal?t('Local','局部'):t('Global','整周期');
      label(c,caption,at,top+9,on?'#ffb28e':'#d6e1de');
      if(on)line(c,x,y,x,y+heightIn,'#ff9b6d',2);
      if(Math.abs(cursor)<=.50000001){
        const ix=Math.max(0,Math.min(ll-1,Math.round((cursor+.5)*(ll-1))));
        const val=series[name][ix];
        const show=full?'['+ix+'] '+number(val,7):number(val,6);
        label(c,show,x+widthIn,top+9,colors[name],'right','11px monospace');
      }
      c.lineJoin='round';c.lineCap='round';
      for(const k of keys){
        const values=series[k];c.lineWidth=k===view?1.9:1.25;
        c.strokeStyle=colors[k];c.beginPath();
        for(let j=0;j<values.length;j++){
          const px=fx(j),py=fy(values[j]);
          if(j)c.lineTo(px,py);else c.moveTo(px,py);
        }
        c.stroke();
      }
      if(Math.abs(cursor)<=.50000001){
        const ix=Math.max(0,Math.min(ll-1,Math.round((cursor+.5)*(ll-1))));
        const px=fx(ix);
        line(c,px,y-1,px,y+heightIn+1,'#fff8deaa');
        for(const k of keys)dot(c,px,fy(series[k][ix]),2.6,colors[k]);
      }
      label(c,isLocal?'−4T':'−P/2',x,y+heightIn+10);
      label(c,'0',x+widthIn/2,y+heightIn+10,'#97a8a9','center');
      label(c,isLocal?'+4T':'+P/2',x+widthIn,y+heightIn+10,'#97a8a9','right');
      bounds.push({x,top,widthIn,height,keys,fx,fy});
    }
    drawPlot(['G'],width+5,0,w-width-7,cut/2);
    drawPlot(['O','E'],width+5,cut/2,w-width-7,cut/2);
    drawPlot(['L'],2,cut,w-4,h-cut);
    rail.max=series[view].length-1;rail.value=index;
    rail.setAttribute('aria-valuetext',view+'['+index+'] = '+series[view][index]);channel.value=view;
    output.textContent=view+'['+index+'] = '+number(series[view][index],8);
    output.title=String(series[view][index]);
    canvas.dataset.time=String(dt);canvas.dataset.channel=view;canvas.dataset.index=index;
    canvas.setAttribute('aria-label',t('Folded light curves','折叠光变')+' · '+star.id+' · '+output.textContent+' · Δt ≈ '+hour);
  }
  function point(e){
    const r=canvas.getBoundingClientRect(),x=e.clientX-r.x,y=e.clientY-r.y;
    const b=bounds.find(b=>x>=b.x-5&&x<=b.x+b.widthIn+5&&y>=b.top&&y<b.top+b.height);
    if(!b)return;
    api.pause();
    const n=series[b.keys[0]].length-1;
    index=Math.min(n,Math.max(0,Math.round((x-b.x)/b.widthIn*n)));
    const dist=k=>Math.abs(b.fy(series[k][index])-y);
    view=b.keys.reduce((k,l)=>dist(k)<=dist(l)?k:l);
    draw();
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);point(e)};
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))point(e)};
  channel.onchange=()=>{
    api.pause();const f=+canvas.dataset.time;
    view=channel.value;
    const end=series[view].length-1,span=view==='L'?8*star.duration:star.period*24;
    let frac=f/span;
    if(view!=='L'&&Math.abs(frac)>.5)frac-=Math.round(frac);
    index=Math.min(end,Math.max(0,Math.round((.5+frac)*end)));draw();
  };
  rail.oninput=()=>{api.pause();index=+rail.value;draw()};
  const resize=new ResizeObserver(draw);resize.observe(canvas);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return {
    update(row,e){
      if(star!==row){
        star=row;view='L';index=40;
        const a=row.light;
        series={G:a.subarray(0,201),L:a.subarray(201,282),O:a.subarray(282,483),E:a.subarray(483)};
      }
      ev=e;draw();
    }
  };
}
