// Only camera pixels, completed measurements and the current first-frame
// annotation reach this renderer. A label map never feeds the next frame.
const mint=[69,249,222],rose=[255,95,138],amber=[255,211,66];
const css=([r,g,b],a=1)=>'rgba('+r+','+g+','+b+','+a+')';
const offsets=[-8,-4,-3,-2,-1,0,1,2,3,4,8];
const count=n=>n.toLocaleString('en-US');

export function regionsOf(mask,w,objects){
  const rows=Array.from({length:objects},()=>[0,0,0]);
  for(let i=0;i<mask.length;i++){
    const k=mask[i]-1;
    if(k<0)continue;
    rows[k][0]++;rows[k][1]+=i%w;rows[k][2]+=Math.floor(i/w);
  }
  return rows.map(([n,x,y])=>[n,n?x/n:null,n?y/n:null]);
}

function asRGB(src,shape){
  const out=new ImageData(shape.width,shape.height);
  for(let i=0,j=0;i<src.length;i+=3,j+=4){
    out.data[j]=src[i];out.data[j+1]=src[i+1];out.data[j+2]=src[i+2];out.data[j+3]=255;
  }
  return out;
}
function labels(ctx,base,mask,w,h,palette){
  const out=new ImageData(base.data.slice(),w,h),px=out.data;
  for(let i=0,j=0;i<mask.length;i++,j+=4){
    const id=mask[i],x=i%w;
    const edge=(x>0&&mask[i-1]!==id)||(x<w-1&&mask[i+1]!==id)||
      (i>=w&&mask[i-w]!==id)||(i<mask.length-w&&mask[i+w]!==id);
    if(!id&&!edge)continue;
    if(!id){px[j]=13;px[j+1]=33;px[j+2]=40;continue}
    const color=palette[id-1];
    const a=edge||x>1&&x<w-2&&(mask[i-2]!==id||mask[i+2]!==id||mask[i-w*2]!==id||mask[i+w*2]!==id)?1:.25;
    for(let v=0;v<3;v++)px[j+v]=px[j+v]*(1-a)+color[v]*a;
  }
  ctx.putImageData(out,0,0);
}
function paths(ctx,history,palette){
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  palette.forEach((color,k)=>{
    let pen=false;
    ctx.beginPath();
    for(const row of history){
      const [n,x,y]=row[k];
      if(!n){pen=false;continue}
      if(pen)ctx.lineTo(x,y);else ctx.moveTo(x,y);
      pen=true;
    }
    ctx.strokeStyle='rgba(1,16,22,.75)';ctx.lineWidth=5;ctx.stroke();
    ctx.strokeStyle=css(color);ctx.lineWidth=2.35;ctx.stroke();
    const [n,x,y]=history.at(-1)[k];
    if(n){
      ctx.beginPath();ctx.arc(x,y,11,0,2*Math.PI);
      ctx.fillStyle='#0d222a';ctx.fill();ctx.strokeStyle=css(color);ctx.lineWidth=2;ctx.stroke();
      ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold 14px system-ui';ctx.fillText(String(k+1),x,y);
    }
  });
  ctx.restore();
}
function field(ctx,surface,e,palette,w,h){
  const {visual,view}=e;
  const [width,height]=e.viewSize||(visual==='posterior'?[480,270]:[160,90]);
  const data=new ImageData(width,height),px=data.data,n=width*height;
  const keys=['texture','color'].includes(visual)?new Uint16Array(view.buffer,view.byteOffset,n):null;
  const heat=['map','posterior','lift'].includes(visual);
  for(let i=0,j=0;i<n;i++,j+=4){
    let r,g,b,a=255;
    if(heat){
      const left=view[i],right=palette.length===2?view[n+i]:0;
      const p=left/255,q=right/255;
      r=9+p*(palette[0][0]-9)+q*(mint[0]-9);
      g=24+p*(palette[0][1]-24)+q*(mint[1]-24);
      b=36+p*(palette[0][2]-36)+q*(mint[2]-36);
      a=185+Math.max(p,q)*60;
    }else if(visual==='rgb'){
      r=view[3*i];g=view[3*i+1];b=view[3*i+2];
    }else if(visual==='color'){
      const k=keys[i];
      r=(k>>8)*16+8;g=(k>>4&15)*16+8;b=(k&15)*16+8;
    }else if(visual==='texture'){
      const k=keys[i],contrast=(k>>9)/7;
      r=10+contrast*228+(k>>6&7)*2;
      g=25+contrast*174+(k>>3&7)*6;
      b=35+contrast*66+(k&7)*9;a=213;
    }else if(visual==='gray')r=g=b=view[i];
    else{
      const p=visual==='confidence'?Math.sqrt(view[i]/255):view[i]/255;
      r=15+236*p*p;g=29+204*p;b=54+149*p*(2-p);a=214;
    }
    px[j]=r;px[j+1]=g;px[j+2]=b;px[j+3]=a;
  }
  surface.width=width;surface.height=height;
  surface.getContext('2d').putImageData(data,0,0);
  ctx.imageSmoothingEnabled=heat;
  ctx.drawImage(surface,0,0,w,h);
}

function support(ctx,e,palette,w,h,t){
  const data=e.view,n=palette.length,side=111,dx=134;
  const x=16,y=h-side-47;
  ctx.save();
  ctx.fillStyle='rgba(9,24,33,.93)';ctx.beginPath();ctx.roundRect(x,y,n*dx+2,side+34,10);ctx.fill();
  palette.forEach((color,j)=>{
    const [u,v]=e.shift[j];
    const left=x+13+j*dx,top=y+9;
    let peak=0;
    for(let k=0;k<121;k++)peak=Math.max(peak,data[j*121+k]);
    for(let k=0;k<121;k++){
      const a=data[j*121+k]/Math.max(1,peak);
      const cx=left+10*(k%11),cy=top+10*Math.floor(k/11);
      ctx.fillStyle=css(color,.115+.885*Math.sqrt(a));ctx.fillRect(cx,cy,9,9);
      if(offsets[k%11]===u&&offsets[Math.floor(k/11)]===v){
        ctx.strokeStyle='white';ctx.lineWidth=2;ctx.strokeRect(cx,cy,9,9);
      }
    }
    ctx.font='bold 13px ui-monospace, monospace';
    ctx.fillStyle=css(color);
    ctx.fillText('#'+(j+1)+'  ('+u+', '+v+')',left,top+126);
  });
  ctx.restore();
}
function histogram(ctx,e,palette,w,h,t){
  const dx=133,base=h-17;
  const width=dx*2+9,height=palette.length*42+32,x=(w-width)/2;
  ctx.save();ctx.fillStyle='rgba(9,24,33,.93)';ctx.beginPath();
  ctx.roundRect(x,base-height,width,height,9);ctx.fill();
  ctx.font='bold 14px system-ui';ctx.fillStyle='#ecf4f1';
  ctx.fillText(t('Color','颜色'),x+9,base-height+20);ctx.fillText(t('Texture','纹理'),x+dx+9,base-height+20);
  for(let c=0;c<palette.length;c++)for(let k=0;k<2;k++){
    ctx.fillStyle=css(palette[c]);
    const u=x+8+k*dx,v=base-height+24+(c+1)*42;
    for(let i=0;i<64;i++){
      const at=(c*2+k)*4096+i*64;
      let max=0;
      for(let q=0;q<64;q++)max=Math.max(max,e.view[at+q]);
      const height=Math.max(1,36*max/255);ctx.fillRect(u+i*2,v-height,1.7,height);
    }
  }
  ctx.restore();
}

export function scene(screen,t,signal,stroke){
  const canvas=screen.querySelector('.ms-canvas'),ctx=canvas.getContext('2d',{alpha:false});
  const lens=screen.querySelector('.ms-lens'),detail=lens.getContext('2d');
  let inspected=null;
  const bars=screen.querySelector('.ms-numbers'),phase=screen.querySelector('.ms-phase');
  const label=screen.querySelector('.ms-probe'),surface=document.createElement('canvas');
  let base,source,inspector,w,h,palette,drag=null,cursor,editing=false;
  function load(info){
    w=canvas.width=info.width;h=canvas.height=info.height;
    palette=info.objects===2?[rose,mint]:[amber];source=base=inspector=drag=null;
    cursor=[Math.floor(w*.5),Math.floor(h*.5)];inspected=null;
    lens.hidden=true;
    bars.replaceChildren(...palette.map((color,j)=>{
      const item=document.createElement('span');
      item.innerHTML='<b>'+(j+1)+'</b><output></output>';
      item.style.setProperty('--tag',css(color));return item;
    }));
  }
  function show({event,frame,view,mask,posterior,history,paint,brush,edited}){
    if(!frame?.rgb)return;
    const {rgb}=frame;
    if(source!==rgb){source=rgb;base=asRGB(rgb,canvas)}
    const seed=frame.index===0;
    let layer=null,draw=false,caption=event?.title||t('First labels','首帧标注');
    if(paint){
      caption=t('Mark frame 1','标注第 1 帧');draw=true;
    }else if(view==='rgb')caption='RGB · '+w+' × '+h;
    else if(view==='posterior'){
      layer=posterior;
      caption=layer?t('Posterior','后验概率'):t('Waiting for posterior','尚无后验概率');
    }else if(view==='labels'){
      draw=!!mask;
      caption=draw?(seed?t('First labels','首帧标注'):t('Predicted labels','预测掩码')):t('Waiting for labels','尚无预测');
    }else if(event?.view){
      layer=event;
    }else if(mask&&(!event||['seed','output','previous'].includes(event.kind))){
      draw=true;
      caption=seed?t('First labels','首帧标注'):t('Predicted labels','预测掩码');
    }
    if(seed&&edited&&!paint&&draw)caption=t('Edited labels','自定义标注');
    if(layer?.kind==='search')caption='Δy '+layer.dy+' · '+layer.count+'/121';
    if(draw)labels(ctx,base,mask,w,h,palette);else ctx.putImageData(base,0,0);
    if(draw&&!paint&&history.length)paths(ctx,history,palette);
    if(layer){
      if(layer.visual==='matrix')support(ctx,layer,palette,w,h,t);
      else if(layer.visual==='histogram')histogram(ctx,layer,palette,w,h,t);
      else field(ctx,surface,layer,palette,w,h);
    }
    editing=paint;
    canvas.classList.toggle('ms-brush',editing);
    canvas.tabIndex=editing?0:-1;
    if(editing){
      const [x,y]=cursor;
      ctx.beginPath();ctx.arc(x,y,brush.radius,0,Math.PI*2);
      ctx.strokeStyle='#18242d';ctx.lineWidth=3;ctx.stroke();
      ctx.strokeStyle=brush.id?css(palette[brush.id-1]):'white';ctx.lineWidth=1.6;ctx.stroke();
    }
    phase.textContent=caption;phase.title=caption;
    const areas=history.at(-1);
    for(let i=0;i<palette.length;i++){
      const item=bars.children[i],r=areas?.[i];
      item.lastChild.textContent=r?count(r[0])+' px':'—';
      item.title=r?.[0]?t('Centroid ','质心 ')+r[1].toFixed(1)+', '+r[2].toFixed(1):'';
    }
    inspector={layer,mask:draw?mask:null,rgb};
    label.textContent=paint?t('Paint the mask','涂改掩码'):layer?.visual==='posterior'?'480 × 270':w+' × '+h;
    label.dataset.home=label.textContent;
    if(editing)inspected=null;
    inspect(inspected);
    canvas.dataset.view=draw?'labels':layer?.visual||'rgb';
    canvas.setAttribute('aria-label',caption+' · '+t('Frame ','第 ')+(frame.index+1)+t('',' 帧')+' · '+bars.textContent);
  }
  function point(event){
    const rect=canvas.getBoundingClientRect(),scale=Math.min(rect.width/w,rect.height/h);
    const x=Math.floor((event.clientX-rect.left-(rect.width-scale*w)/2)/scale);
    const y=Math.floor((event.clientY-rect.top-(rect.height-scale*h)/2)/scale);
    return x<0||x>=w||y<0||y>=h?null:[x,y];
  }
  function inspect(pos){
    inspected=pos;
    lens.hidden=editing||!pos||!inspector;
    label.classList.toggle('ms-point',!lens.hidden);
    if(!inspector||!pos){label.textContent=label.dataset.home||'';label.title='';return}
    const [x,y]=pos,{layer,rgb,mask}=inspector;
    if(!editing){
      lens.classList.toggle('ms-left',x>w/2);
      lens.classList.toggle('ms-bottom',y>h/2);
      detail.fillStyle='#0b161b';detail.fillRect(0,0,224,224);
      detail.imageSmoothingEnabled=false;
      detail.drawImage(canvas,x-35,y-35,71,71,0,0,224,224);
      for(const [stroke,line] of [['#07161e',6],['white',3]]){
        detail.beginPath();
        detail.arc(112,112,10,0,2*Math.PI);
        detail.strokeStyle=stroke;detail.lineWidth=line;detail.stroke();
      }
    }
    let text=x+', '+y+' · ';
    if(layer?.visual==='posterior'){
      const i=Math.floor(y*270/h)*480+Math.floor(x*480/w);
      text+='p ≈ '+palette.map((_,j)=>(layer.view[i+j*480*270]/255).toFixed(2)).join(' / ');
    }else if(mask)text+='#'+mask[y*w+x];
    else{
      const i=(y*w+x)*3;
      text+='RGB '+rgb.slice(i,i+3).join(' ');
    }
    label.textContent=text;label.title=text;
  }
  canvas.onpointerdown=event=>{
    const p=point(event);
    if(!p)return;
    if(!editing){inspect(p);return}
    event.preventDefault();canvas.setPointerCapture(event.pointerId);
    drag=cursor=p;stroke(p,p);
  };
  canvas.onpointermove=event=>{
    const p=point(event);
    if(editing&&p){
      cursor=p;
      if(drag){stroke(drag,p);drag=p}
      else stroke(null,p);
    }
    inspect(p);
  };
  canvas.onpointerleave=()=>inspect(null);
  canvas.onlostpointercapture=()=>{drag=null};
  canvas.onkeydown=e=>{
    if(!editing)return;
    const arrow={ArrowUp:[0,-1],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowRight:[1,0]}[e.key];
    if(arrow){
      cursor=cursor.map((n,i)=>Math.min((i?h:w)-1,Math.max(0,n+(e.shiftKey?12:3)*arrow[i])));
      stroke(null,cursor);
    }else if(e.code==='Space'||e.key==='Enter')stroke(cursor,cursor);
    else return;
    inspect(cursor);e.preventDefault();
  };
  signal.addEventListener('abort',()=>{source=base=inspector=null},{once:true});
  return {load,show};
}
