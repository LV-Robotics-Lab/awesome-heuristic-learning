// Draw only measurements made on this exposure. All marks are separate from
// the RGB buffer supplied to Python. The viewer never receives object poses.
const width=1280,height=840;
function element(tag,name,parent){
  const el=document.createElement(tag);
  el.className=name;
  if(tag==='button')el.type='button';
  parent.append(el);
  return el;
}
function raster(name,parent){
  const canvas=element('canvas',name,parent);
  canvas.width=width;canvas.height=height;
  return canvas.getContext('2d',{alpha:name!=='evo-rgb'});
}
const letter=id=>'JEPA'[id];
function project(H,x,y){
  const [u,v,w]=H.map(r=>r[0]*x+r[1]*y+r[2]);
  return [639.5+u/w,419.5+v/w];
}

function feature(f,e){
  f.last=e;
  switch(e.kind){
    case 'desk':f.desk=e.layer;break;
    case 'extreme':f.extreme=e.corners;break;
    case 'edge':f.edges[e.j]=e.line;break;
    case 'corners':f.corners=e.corners;break;
    case 'top':f.H=e.matrix;break;
    case 'mask':f.masks[e.id]=new Uint32Array(e.layer.slice().buffer);break;
    case 'pose':f.poses[e.id]=e.pose;break;
    case 'segment':(f.paths[e.id]??=[]).push(...e.points);break;
    case 'target':f.target=e.index;break;
  }
}
function annotate(ctx,f){
  ctx.clearRect(0,0,width,height);
  ctx.lineCap=ctx.lineJoin='round';
  const edge='#83ffe4',shadow='#052320c9';
  function stroke(color,size=5){
    ctx.strokeStyle=shadow;ctx.lineWidth=size+6;ctx.stroke();
    ctx.strokeStyle=color;ctx.lineWidth=size;ctx.stroke();
  }
  function dot([x,y],r,color){
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
    ctx.fillStyle=color;ctx.fill();
    ctx.lineWidth=4;ctx.strokeStyle=shadow;ctx.stroke();
  }
  function path(points,color,size=5){
    ctx.beginPath();ctx.moveTo(...points[0]);
    for(const xy of points.slice(1))ctx.lineTo(...xy);
    stroke(color,size);
  }
  if(f.desk&&!f.corners){
    if(!f.tint){
      const tile=document.createElement('canvas');tile.width=427;tile.height=280;
      const mask=tile.getContext('2d'),image=mask.createImageData(427,280),d=image.data;
      for(let i=0;i<f.desk.length;i++)if(f.desk[i]){
        const k=4*i;d[k]=24;d[k+1]=246;d[k+2]=190;d[k+3]=100;
      }
      mask.putImageData(image,0,0);f.tint=tile;
    }
    ctx.drawImage(f.tint,0,0,1281,840);
  }
  if(f.corners)path([...f.corners,f.corners[0]],edge);
  else f.edges.forEach(([a,b,c],j)=>{
    const ends=[f.extreme[j],f.extreme[(j+1)%4]];
    path(ends.map(([x,y])=>j%2?[-(b*y+c)/a,y]:[x,-(a*x+c)/b]),edge);
  });
  for(const point of f.corners||f.extreme||[])dot(point,10,edge);
  const current=f.last.id;
  if(f.masks[current]&&['mask','project','box','axis'].includes(f.last.kind)){
    ctx.fillStyle='#fdffbeee';
    for(const index of f.masks[current])ctx.fillRect(index%width,index/width|0,1,1);
  }
  f.poses.forEach(([x,y,a],i)=>{
    const color=i<2?'#b8ff68':'#ffcb76';
    const xy=project(f.H,x,y),u=24*Math.cos(a),v=24*Math.sin(a);
    const route=f.paths[i];
    if(route?.length){
      // These are XY references passed to joints(), all projected onto the
      // top plane. Only the main MuJoCo scene shows the actual 3D movement.
      ctx.setLineDash([12,12]);
      path(route.map(([px,py])=>project(f.H,px,py)),color,5);
      ctx.setLineDash([]);
      const target=route[f.target??route.length-1];
      if(target)dot(project(f.H,target[0],target[1]),12,color);
    }
    path([project(f.H,x-u,y-v),project(f.H,x+u,y+v)],color);
    path([project(f.H,x-v*.55,y+u*.55),project(f.H,x+v*.55,y-u*.55)],color);
    const left=x<0,px=xy[0]+(left?50:-50),py=xy[1]-46;
    dot([px,py],25,shadow);
    ctx.font='bold 34px system-ui';ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(letter(i),px,py);
  });
}
function caption(f,t){
  const e=f.last,unit=t(' px',' 像素');
  switch(e.kind){
    case 'desk':return t('Table mask · ','桌面掩膜 · ')+e.count+unit;
    case 'extreme':return t('Four rough corners','桌面初估四角');
    case 'edge':return t('Table edge ','桌边 ')+(e.j+1)+' / 4 · '+e.count+unit;
    case 'corners':case 'matrix':return t('Fitted tabletop','拟合桌面');
    case 'top':case 'inverse':return t('Letter plane · 24 mm','字母顶面 · 24 毫米');
    case 'groups':return t('Color masks · J E P A','颜色掩膜 · J E P A');
    case 'mask':return letter(e.id)+' · '+e.count+unit;
    case 'project':return letter(e.id)+' · '+e.center.map(x=>x.toFixed(1)).join(', ')+' mm';
    case 'box':case 'axis':return letter(e.id)+' · '+(e.angle*180/Math.PI).toFixed(2)+'°';
    case 'pose':return letter(e.id)+t(' grasp · ',' 抓点 · ')+e.pose.slice(0,2).map(x=>x.toFixed(1)).join(', ')+' mm';
    case 'segment':return letter(e.id)+t(' · XY plan ',' · 平面规划 ')+e.count+'/150';
    case 'queue':case 'target':return t('Grasps + XY plan','抓取点与平面规划')+(f.target===undefined?'':' · '+(f.target+1)+'/150');
    default:return t('RGB input · 1280 × 840','RGB 输入 · 1280 × 840');
  }
}

export function display(panel,t){
  const viewport=panel.querySelector('.viewport');
  const card=document.createElement('div');
  card.className='evo-view';card.hidden=true;
  const image=element('button','evo-image',card);
  const rgb=raster('evo-rgb',image),marks=raster('evo-overlay',image);
  const data=rgb.createImageData(width,height);
  const when=element('span','evo-when',image);
  const bar=element('div','evo-toolbar',card);
  const buttons=[1,2].map(n=>{
    const button=element('button','evo-photo',bar);
    button.textContent='#'+n;
    button.setAttribute('aria-label',t('View image ','查看图像 ')+n);
    button.onclick=()=>{current=n-1;render()};
    return button;
  });
  const toggle=element('button','evo-mode',bar);
  toggle.textContent=t('Marks','标记');
  toggle.title=t('Colors, fitted edges, grasp crosses and dashed XY plans. Dots mark the queued targets.',
    '颜色、桌边、十字抓点和虚线平面轨迹。圆点对应程序队列中的目标。');
  const close=element('button','evo-close',bar);
  close.textContent='×';close.setAttribute('aria-label',t('Shrink','缩小'));
  const label=element('span','evo-summary',card);
  let current=0,photos=[],drawn=null,expanded=false,overlay=true;
  function expand(on){
    expanded=on;
    image.setAttribute('aria-expanded',String(on));
    card.dataset.open=String(on);
    image.title=on?t('Shrink image','缩小图像'):t('Inspect both images and the program’s measurements','放大查看图像与程序测量值');
    if(!on&&photos.length&&current!==photos.length-1){current=photos.length-1;render()}
  }
  image.onclick=()=>expand(!expanded);
  close.onclick=()=>{expand(false);image.focus({preventScroll:true})};
  toggle.onclick=()=>{overlay=!overlay;render()};
  card.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close.click()}};
  function render(){
    const f=photos[current];
    if(!f)return;
    if(drawn!==f){
      for(let i=0,j=0;i<f.pixels.length;){
        data.data[j++]=f.pixels[i++];data.data[j++]=f.pixels[i++];
        data.data[j++]=f.pixels[i++];data.data[j++]=255;
      }
      rgb.putImageData(data,0,0);drawn=f;
    }
    for(const [i,button] of buttons.entries()){
      button.disabled=!photos[i];button.setAttribute('aria-pressed',String(i===current));
    }
    marks.canvas.hidden=!overlay;
    toggle.setAttribute('aria-pressed',String(overlay));
    if(overlay)annotate(marks,f);
    when.textContent='#'+f.n+' · '+(f.cycle*.02).toFixed(2)+' s';
    label.textContent=overlay?caption(f,t):t('RGB input · 1280 × 840','RGB 输入 · 1280 × 840');
    image.setAttribute('aria-label',when.textContent+' · '+label.textContent);
    card.hidden=false;
  }
  expand(false);
  return {
    mount(){viewport.append(card)},
    clear(){photos=[];current=0;drawn=null;card.hidden=true;expand(false)},
    paint(updates){
      if(!updates?.length)return;
      let change=false;
      for(const e of updates){
        if(e.kind==='view'){
          current=e.n-1;
          photos[current]={...e,last:e,edges:[],masks:[],poses:[],paths:[]};
        }else feature(photos.at(-1),e);
        if(current===photos.length-1)change=true;
      }
      if(change)render();
    }
  };
}
