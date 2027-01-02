import {num,vertex} from './trace.js';

const swatches=['#ffa270','#95dfbf','#87bfff','#f6d272','#bf9bfa','#e897bf','#6cd7dc','#c5e479','#ff7872','#b7c6d3','#e4b48a','#93a1ff','#fbccda','#79cca1','#d7be76','#cfeae8'];
const paint=i=>i<0?'#3a4643':swatches[i]||'hsl('+(i*137.50776%360)+' 72% '+(58+6*(i%4))+'%)';

function dot(ctx,x,y,r,fill,stroke='',line=1){
  ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.lineWidth=line;ctx.strokeStyle=stroke;ctx.stroke()}
}
function stroke(ctx,a,b,color,width=1){
  ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function text(ctx,label,x,y,size,color){
  ctx.font='600 '+size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;
  ctx.fillText(label,x,y+.2);
}
function crown(ctx,x,y,r){
  ctx.save();ctx.translate(x,y);ctx.scale(r,r);ctx.fillStyle='#152721';
  ctx.beginPath();ctx.moveTo(-.68,-.33);ctx.lineTo(-.29,-.08);ctx.lineTo(0,-.56);ctx.lineTo(.29,-.08);
  ctx.lineTo(.68,-.33);ctx.lineTo(.44,.32);ctx.lineTo(-.44,.32);ctx.closePath();ctx.fill();
  ctx.fillRect(-.45,.43,.9,.13);
  for(const [dx,dy] of [[-.68,-.4],[0,-.65],[.68,-.4]])dot(ctx,dx,dy,.095,'#152721');
  ctx.restore();
}
function classify(g,colors,clique){
  const classes=new Set(),placed=[],outsiders=[],conflict=new Set();
  for(let i=0;i<g.n;i++){
    if(colors[i]>=0){placed.push(i);classes.add(colors[i])}
    else outsiders.push(i);
  }
  const holes=new Int16Array(g.n);
  let collisions=0,canAdd=0,canSwap=0;
  if(clique){
    for(const i of outsiders){
      for(const j of placed)if(!g.has(i,j))holes[i]++;
      if(holes[i]===0)canAdd++;
      if(holes[i]===1)canSwap++;
    }
  }else{
    for(const i of placed)for(const j of g.adj[i])if(i<j&&colors[i]===colors[j]){
      collisions++;conflict.add(i);conflict.add(j);
    }
  }
  return {classes,placed,outsiders,conflict,holes,collisions,canAdd,canSwap};
}

export function sceneView({panel,signal,tr:t}){
  const $=q=>panel.querySelector(q),canvas=$('.kg-canvas'),ctx=canvas.getContext('2d');
  const focusText=$('.kg-focus'),caption=$('.kg-caption'),stats=[...panel.querySelectorAll('.kg-stats section')];
  let state,coords=[],hover=-1,bounds;
  function paintBoard(g,s,data,focus,clique,cx,cy,size,marks,kind){
    const n=Math.round(Math.sqrt(g.n)),pitch=size/n;
    const x0=cx-size/2,y0=cy-size/2;
    const queen=kind===3&&pitch>=16;
    const p=coords=Array.from(s,(_,i)=>[x0+(i%n+.5)*pitch,y0+((i/n|0)+.5)*pitch]);
    ctx.save();
    ctx.beginPath();ctx.roundRect(x0-2,y0-2,size+4,size+4,6);ctx.fillStyle='#6c7b70';ctx.fill();
    ctx.beginPath();ctx.roundRect(x0,y0,size,size,5);ctx.clip();
    for(let i=0;i<g.n;i++){
      const [x,y]=p[i],adj=focus>=0&&g.has(focus,i);
      ctx.fillStyle=(i%n+(i/n|0))%2?'#2b3831':'#405047';ctx.fillRect(x-pitch/2,y-pitch/2,pitch+.4,pitch+.4);
      if(adj){
        ctx.fillStyle='#f8ce8b25';ctx.fillRect(x-pitch/2,y-pitch/2,pitch,pitch);
        if(s[i]<0)dot(ctx,x,y,Math.max(1.1,pitch*.072),'#f8df9d');
      }
    }
    if(focus>=0)for(const j of g.adj[focus]){
      stroke(ctx,p[focus],p[j],'#ffe4a422',.75);
    }
    for(let i=0;i<g.n;i++){
      const [x,y]=p[i],active=i===focus,marked=marks.includes(i),placed=s[i]>=0;
      if(placed){
        const color=clique?'#96e1ba':paint(s[i]),r=pitch*.385;
        ctx.globalAlpha=focus>=0&&!active&&!marked&&!clique&&s[focus]!==s[i]&&!g.has(focus,i)?.64:1;
        dot(ctx,x,y+.9,r,'#0e1715');
        dot(ctx,x,y,r,color,data.conflict.has(i)?'#ff614b':'',1.7);
        if(queen||clique)crown(ctx,x,y,r);
        else if(pitch>=14)text(ctx,String(s[i]+1),x,y,Math.min(14,pitch*.43),'#13241e');
        ctx.globalAlpha=1;
      }
      if(active||marked){
        ctx.beginPath();ctx.roundRect(x-pitch*.48,y-pitch*.48,pitch*.96,pitch*.96,3);
        ctx.strokeStyle=active?'#fff':'#fdd47e';ctx.lineWidth=active?2:1.5;ctx.stroke();
      }
    }
    ctx.restore();
  }

  function paintGraph(g,s,data,focus,clique,cx,cy,size,marks){
    const {placed,outsiders,holes}=data;
    const p=coords=Array(g.n);
    const radius=size/2;
    const order=clique?outsiders:[...s.keys()];
    // The outer rings retain vertex order across recolorings.
    function ring(items,maxRadius,minRadius){
      const layers=Math.min(9,Math.max(1,Math.ceil(items.length/(size*.51))));
      for(let i=0;i<items.length;i++){
        const j=i%layers;
        const phi=-Math.PI/2+2*Math.PI*i/items.length;
        const distance=radius*(layers===1?maxRadius:maxRadius-(maxRadius-minRadius)*j/(layers-1));
        p[items[i]]=[cx+distance*Math.cos(phi),cy+distance*Math.sin(phi)];
      }
    }
    ring(order,.94,clique?.71:.42);
    if(clique)ring(placed,.47,.31);
    const y=focus>=0?p[focus]:null;
    if(clique){
      for(let i=0;i<placed.length;i++)for(let j=0;j<i;j++){
        stroke(ctx,p[placed[i]],p[placed[j]],placed.length>35?'#96dfbc0b':'#96dfbc36',.8);
      }
    }
    if(y){
      const targets=clique?placed:g.adj[focus];
      for(const i of targets){
        if(i===focus)continue;
        const hazard=clique?!g.has(focus,i):s[i]>=0&&s[i]===s[focus];
        stroke(ctx,y,p[i],hazard?'#ff845b':targets.length>150?'#c1eaf119':'#c1eaf14c',hazard?1.5:.8);
      }
    }
    for(let i=0;i<g.n;i++){
      if(i===focus)continue;
      const member=s[i]>=0,emphasis=marks.includes(i),neighbor=y&&g.has(i,focus);
      const color=clique?member?'#97e3c0':holes[i]===0?'#a6c8ff':holes[i]===1?'#ffa072':'#4a5b53':paint(s[i]);
      const scale=clique&&member?Math.max(1.65,Math.min(7,radius*1.28/placed.length)):
        Math.max(1.1,Math.min(5,size/(g.n<250?54:96)));
      const [x,z]=p[i];
      ctx.globalAlpha=!clique&&y&&!neighbor&&!emphasis?.41:1;
      dot(ctx,x,z,scale,color,emphasis?'#fff':data.conflict.has(i)?'#ff795d':'',1.2);
      ctx.globalAlpha=1;
    }
    if(y){
      dot(ctx,...y,8,'#1a2824','#fff',1.8);
      dot(ctx,...y,5,clique?'#ff945b':paint(s[focus]));
    }else if(!clique){
      text(ctx,String(data.classes.size),cx,cy-5,21,'#d7f5e3');
      text(ctx,t('colors','颜色'),cx,cy+14,11,'#b8cbc2');
      for(const i of data.conflict)for(const j of g.adj[i])if(i<j&&s[i]===s[j])stroke(ctx,p[i],p[j],'#ff734f88',1.1);
    }
  }
  function draw(){
    if(!state)return;
    const {graph:g,run,packet,colors:s,queen,info:data}=state;
    const clique=run.task==='clique',focus=hover>=0?hover:packet.focus;
    const pixel=Math.min(2,devicePixelRatio||1);
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w<=0||h<=0)return;
    if(canvas.width!==Math.round(w*pixel)||canvas.height!==Math.round(h*pixel)){
      canvas.width=Math.round(w*pixel);canvas.height=Math.round(h*pixel);
    }
    ctx.setTransform(pixel,0,0,pixel,0,0);ctx.clearRect(0,0,w,h);
    const size=Math.min(w,h)-12;
    const marks=hover<0?packet.affected:[];
    if(queen)paintBoard(g,s,data,focus,clique,w/2,h/2,size,marks,packet.kind);
    else paintGraph(g,s,data,focus,clique,w/2,h/2,size,marks);
    bounds={w,h};
    if(focus>=0){
      const klass=s[focus]<0?t('Open','空'):clique?t('In clique','在团内'):'C'+(s[focus]+1);
      focusText.textContent=vertex(focus)+' · '+klass+' · '+t('deg ','度 ')+g.adj[focus].length;
    }else focusText.textContent=num(g.n)+t(' vertices · ',' 个顶点 · ')+num(g.m)+t(' edges',' 条边');
    const msg=queen?t('Gold dots mark attacks.','金点标出攻击范围。'):clique?
      t('Green members · Blue can join · Orange can swap','绿色成员 · 蓝色可加入 · 橙色可交换'):
      t('Edges from focus · Red conflicts','当前点的边 · 红色冲突');
    caption.textContent=msg;
    canvas.setAttribute('aria-label',focusText.textContent+' · '+msg);
  }
  function inspect(e){
    if(!state||!bounds)return;
    const rect=canvas.getBoundingClientRect();
    const x=(e.clientX-rect.left)*bounds.w/rect.width,y=(e.clientY-rect.top)*bounds.h/rect.height;
    let best=state.queen?Math.min(bounds.w,bounds.h)/Math.sqrt(coords.length)*.7:13,id=-1;
    coords.forEach(([a,b],i)=>{const d=Math.hypot(x-a,y-b);if(d<best){best=d;id=i}});
    if(hover!==id){hover=id;draw()}
  }
  canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')inspect(e)},{signal});
  canvas.addEventListener('pointerdown',inspect,{signal});
  canvas.addEventListener('pointerleave',()=>{hover=-1;draw()},{signal});
  const resize=new ResizeObserver(draw);resize.observe(canvas);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return (graph,run,packet,colors,queen)=>{
    const clique=run.task==='clique';
    const info=classify(graph,colors,clique);
    state={graph,run,packet,colors,queen,info};hover=-1;
    const labels=clique?[[t('Members','团成员'),info.placed.length],[t('Can join','可加入'),info.canAdd],[t('One swap','可交换'),info.canSwap]]:
      [[t('Colors','已用颜色'),info.classes.size],[t('Uncolored','未着色'),info.outsiders.length],[t('Conflicts','冲突'),info.collisions]];
    stats.forEach((section,i)=>{
      section.querySelector('span').textContent=labels[i][0];section.querySelector('b').textContent=num(labels[i][1]);
      section.dataset.warning=String(!clique&&i===2&&labels[i][1]>0);
    });
    canvas.dataset.members=String(info.placed.length);
    canvas.dataset.signature=colors.join(',');
    draw();
  };
}
