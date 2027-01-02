import {tag} from '../program-view/view.js';

const colors=['#ff8c5b','#77efd2','#ffdf83','#a9baff','#ffb0cf'];
const color=i=>colors[i%colors.length];
const score=n=>n.toFixed(3);

export function display({$,t,signal},category){
  const canvas=$('.sb-picture canvas'),ctx=canvas.getContext('2d'),info=$('.sb-info'),coords=$('.sb-coords');
  const matches=$('.sb-matches'),total=$('.sb-total'),cut=$('.sb-cut');
  const inset=tag($('.sb-picture'),'div','sb-inset');
  const miniature=tag(inset,'canvas'),pixels=tag(inset,'span');
  const views=$('.sb-views output'),strip=$('.sb-strip');
  let photo,boxes,rasters,event,active=[],items=[],target=-1,hover=-1,highlight=-1,frame;
  const name=i=>category(boxes[i].label),threshold=()=>+cut.value/100;
  const selected=()=>hover>=0?hover:target;
  function draw(){
    if(!photo||!canvas.clientWidth)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const scale=Math.min(w/photo.width,h/photo.height),x=(w-photo.width*scale)/2,y=(h-photo.height*scale)/2;
    frame={x,y,scale};
    const px=Math.min(2,devicePixelRatio||1);
    const width=Math.round(w*px),height=Math.round(h*px);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    ctx.setTransform(px,0,0,px,0,0);
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(photo,x,y,w-2*x,h-2*y);
    const focus=selected(),current=event?.box?event.nb-1:-1;
    const captions=[];
    const box=(i,muted=false)=>{
      const b=boxes[i],bx=x+b.x0*scale,by=y+b.y0*scale;
      const bw=(b.x1-b.x0)*scale,bh=(b.y1-b.y0)*scale;
      const c=muted?'#f8e8da':color(i);
      ctx.save();
      if(focus>=0&&focus!==i)ctx.globalAlpha=.32;
      if(muted)ctx.setLineDash([5,3]);
      ctx.strokeStyle='#121817aa';ctx.lineWidth=4;ctx.strokeRect(bx,by,bw,bh);
      ctx.strokeStyle=c;ctx.lineWidth=i===focus?3:2;ctx.strokeRect(bx,by,bw,bh);
      if(i===focus){ctx.fillStyle=c+'26';ctx.fillRect(bx,by,bw,bh)}
      if(!muted&&(focus===i||(focus<0&&active.indexOf(i)<4))){
        captions.push({str:name(i)+' '+score(b.score),bx,by,bw,bh,c});
      }
      ctx.restore();
    };
    for(const i of active)if(i!==focus)box(i);
    if(focus>=0)box(focus);
    if(focus<0&&current>=0&&boxes[current].score<threshold())box(current,true);
    // Draw captions last. Prefer an outside corner so one rectangle never
    // crosses another rectangle's label or the top-left image dimensions.
    ctx.font='600 11px system-ui,sans-serif';ctx.textBaseline='middle';
    const taken=[[0,0,info.offsetWidth+12,info.offsetHeight+12]];
    if(current>=0||focus>=0)taken.push([0,h-35,240,35]);
    for(const {str,bx,by,bw,bh,c} of captions){
      const tw=ctx.measureText(str).width+10;
      const choices=[[bx-1,by-19],[bx-1,by+bh+1],[bx+bw-tw,by-19],[bx+2,by+2],[bx+bw-tw-2,by+2],[bx,by+bh-20]];
      const valid=choices.filter(([u,v])=>u>=0&&v>=0&&u+tw<=w&&v+18<=h&&
        !taken.some(([l,k,a,d])=>u+tw>=l&&v+18>=k&&u<=l+a&&v<=k+d));
      const place=valid.find(([u,v])=>!captions.some(o=>u+tw>o.bx&&u<o.bx+o.bw&&v+18>o.by&&v<o.by+o.bh))||valid[0];
      if(!place)continue;
      const [tx,ty]=place;taken.push([tx,ty,tw,18]);
      ctx.fillStyle=c;ctx.fillRect(tx,ty,tw,18);
      ctx.fillStyle='#0c1916';ctx.fillText(str,tx+5,ty+9);
    }
    for(const item of items)item.classList.toggle('sb-focused',+item.value===focus);
    const idx=focus>=0?focus:current;
    coords.hidden=idx<0;
    if(idx<0)coords.textContent='';
    if(idx>=0){
      const b=boxes[idx],label=name(idx)+' '+score(b.score);
      coords.textContent=label+' · '+Math.round(b.x0)+','+Math.round(b.y0)+' → '+Math.round(b.x1)+','+Math.round(b.y1);
    }
  }
  function point(e){
    if(!frame)return -1;
    const rect=canvas.getBoundingClientRect();
    const x=(e.clientX-rect.left-frame.x)/frame.scale,y=(e.clientY-rect.top-frame.y)/frame.scale;
    return active.find(i=>{
      const b=boxes[i];
      return x>=b.x0&&x<b.x1&&y>=b.y0&&y<b.y1;
    })??-1;
  }
  function focus(i){if(hover===i)return;hover=i;draw()}
  function toggle(i){target=i===target?-1:i;hover=-1;draw()}
  canvas.onpointermove=e=>{if(e.pointerType==='mouse')focus(point(e))};
  canvas.onpointerleave=()=>focus(-1);
  canvas.onclick=e=>toggle(point(e));
  function renderBoxes(){
    const nb=event?.nb||0;
    const next=Array.from({length:nb},(_,i)=>i).filter(i=>boxes[i].score>=threshold());
    if(!next.includes(target))target=-1;
    if(!next.includes(hover))hover=-1;
    if(next.length!==active.length||next.some((n,i)=>active[i]!==n)){
      active=next;
      matches.replaceChildren();
      items=active.map(i=>{
        const btn=tag(matches,'button','',name(i)+' '+score(boxes[i].score));
        btn.type='button';btn.value=i;btn.style.color=color(i);
        btn.onpointerenter=e=>{if(e.pointerType==='mouse')focus(i)};
        btn.onpointerleave=()=>focus(-1);btn.onclick=()=>toggle(i);
        btn.onfocus=()=>focus(i);btn.onblur=()=>focus(-1);
        return btn;
      });
    }
    if(!next.length)matches.textContent=event?.total==null?t('Reading image','读取图片'):
      nb===event.total?t('No box above cutoff','没有达标的框'):t('Reading boxes','读取检测框');
    total.textContent=event?.total==null?'':nb<event.total?t('Read ','已读 ')+nb+' / '+event.total:t('Shown ','显示 ')+active.length+' / '+nb;
    draw();
  }
  function inspect(i){
    const nr=event?.nr||0;
    highlight=i<nr?i:-1;
    const n=highlight>=0?highlight:nr-1;
    views.textContent=n<0?t('View sizes','视图尺寸'):'#'+(n+1)+' · '+rasters[n].join('×');
    Array.from(strip.children).forEach((btn,k)=>btn.classList.toggle('sb-current',k===n));
    inset.hidden=n<0||(highlight<0&&event?.pos!==89&&event?.pos!==85);
    if(inset.hidden)pixels.textContent='';
    else{
      const [w,h]=rasters[n];
      const k=Math.min(96/Math.max(...rasters.slice(0,nr).map(r=>r[0])),66/Math.max(...rasters.slice(0,nr).map(r=>r[1])));
      miniature.width=Math.max(1,Math.round(w*k*2));miniature.height=Math.max(1,Math.round(h*k*2));
      miniature.style.width=miniature.width/2+'px';
      miniature.getContext('2d').drawImage(photo,0,0,miniature.width,miniature.height);
      pixels.textContent=t('Size ','尺寸 ')+w+'×'+h;
    }
  }
  function renderViews(){
    const nr=event?.nr||0;
    if(strip.children.length===nr){inspect(highlight);return}
    while(strip.children.length>nr)strip.lastChild.remove();
    for(let i=strip.children.length;i<nr;i++){
      const b=tag(strip,'button'),size=rasters[i];
      b.type='button';b.title='#'+(i+1)+' · '+size.join(' × ');b.setAttribute('aria-label',b.title);
      const thumb=tag(b,'canvas');
      thumb.width=64;thumb.height=Math.max(1,Math.round(64*size[1]/size[0]));
      thumb.getContext('2d').drawImage(photo,0,0,64,thumb.height);
      b.onpointerenter=()=>inspect(i);b.onpointerleave=()=>inspect(-1);
      b.onfocus=b.onclick=()=>inspect(i);b.onblur=()=>inspect(-1);
    }
    if(nr){
      const side=Math.max(...rasters.slice(0,nr).flat());
      Array.from(strip.children).forEach((btn,i)=>{
        btn.firstChild.style.width=100*rasters[i][0]/side+'%';
        btn.firstChild.style.maxHeight=100*rasters[i][1]/side+'%';
      });
    }
    inspect(highlight);
  }
  cut.oninput=()=>{$('.sb-options output').textContent=threshold().toFixed(2);renderBoxes()};
  const resize=new ResizeObserver(draw);
  resize.observe(canvas);signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return {
    reset(p,b,r){
      photo=p;boxes=b;rasters=r;items=[];active=[];target=hover=highlight=-1;event=frame=null;
      matches.replaceChildren();strip.replaceChildren();
    },
    paint(e){
      event=e;
      info.textContent=photo.width+' × '+photo.height+(e?.time!=null?' · '+e.time.toFixed(0)+' ms':'');
      renderBoxes();renderViews();
    }
  };
}
