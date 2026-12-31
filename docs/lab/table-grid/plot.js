const ink='#13828c',accepted='#147c60',reject='#ad4558',amber='#df661a';

function image(data){
  if(!data)return null;
  const {width,height,pixels,mask}=data;
  if(!pixels||pixels.length!==width*height)return null;
  const plane=document.createElement('canvas');
  plane.width=width;plane.height=height;
  const cx=plane.getContext('2d'),tile=cx.createImageData(width,height);
  for(let i=0;i<pixels.length;i++){
    const j=i*4,v=pixels[i];
    tile.data[j]=mask?v?17:244:v;
    tile.data[j+1]=mask?v?111:247:v;
    tile.data[j+2]=mask?v?116:243:v;
    tile.data[j+3]=255;
  }
  cx.putImageData(tile,0,0);
  return plane;
}

export function dimensions(e){
  return e?.rows?.length&&e?.cols?.length?(e.rows.length-1)+' × '+(e.cols.length-1):'';
}
export function candidates(e){
  const axes=[];
  for(const [which,a] of (e?.axes||[]).entries()){
    if(!a)continue;
    for(let i=0;i<a.at.length;i++){
      axes.push({which,i,at:a.at[i],native:a.native?.[i],consensus:a.consensus?.[i],final:a.final?.[i]});
    }
  }
  return axes;
}
export function closest(points){
  const distance=p=>Math.abs(p.final??p.consensus??p.native??Infinity);
  return points.reduce((best,p)=>!best||distance(p)<distance(best)?p:best,null);
}

export function plot(canvas,signal,pick){
  const cx=canvas.getContext('2d',{alpha:false});
  const cache=new WeakMap();
  let focus=null,current=null,marks=[],selected=-1;
  function draw(){
    const rec=canvas.parentNode.getBoundingClientRect();
    if(!rec.width||!rec.height||!current)return;
    const {e,data,plain}=current;
    if(!cache.has(data))cache.set(data,image(data));
    const raster=cache.get(data);
    if(!raster)return;
    const W=data.width,H=data.height;
    const scale=Math.min((rec.width-6)/W,(rec.height-6)/H);
    const dpr=Math.min(2.5,Math.max(1,devicePixelRatio));
    const hi=Math.max(scale*dpr,1);
    canvas.width=Math.round(W*hi);canvas.height=Math.round(H*hi);
    canvas.style.width=(W*scale)+'px';canvas.style.height=(H*scale)+'px';
    cx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    cx.drawImage(raster,0,0);
    marks=[];
    if(!e||plain||data.mask)return;
    const {rows,cols,axis}=e;
    function line(which,at,color,dash=false,width=1.45){
      const mid=Math.max(0,Math.min(at,which?W:H));
      cx.save();cx.beginPath();
      if(which){cx.moveTo(mid,0);cx.lineTo(mid,H)}
      else {cx.moveTo(0,mid);cx.lineTo(W,mid)}
      cx.setLineDash(dash?[5/scale,4/scale]:[]);
      cx.lineWidth=width/scale;cx.strokeStyle=color;cx.stroke();cx.restore();
    }
    if(e.possible)for(const at of e.possible)line(axis,at,amber,true);
    if([167,169,173,174].includes(e.pos)){
      for(const p of candidates(e))if(e.pos===167||axis===p.which){
        const n=p.final??p.consensus??p.native;
        line(p.which,p.at,n==null?ink:n>0?accepted:reject,n==null||n<=0,n>0?1.6:.92);
      }
    }
    if(!rows.length||!cols.length){
      for(const y of rows)line(0,y,ink);
      for(const x of cols)line(1,x,ink);
    }else{
      const boxes=(e.spans.length||e.last)?e.spans:e.accepted;
      const spanByCell=new Map();
      for(const a of boxes){
        const [row,col,h,w]=a;
        if(row<0||col<0||row+h>=rows.length||col+w>=cols.length)continue;
        for(let i=row;i<row+h;i++)for(let j=col;j<col+w;j++)spanByCell.set(i+'/'+j,a);
      }
      const dense=(rows.length-1)*(cols.length-1)>6500;
      if(dense){
        for(const y of rows)line(0,y,ink);
        for(const x of cols)line(1,x,ink);
      }else{
        for(let i=0;i<rows.length-1;i++)for(let j=0;j<cols.length-1;j++){
          const b=spanByCell.get(i+'/'+j);
          if(b&&(b[0]!==i||b[1]!==j))continue;
          const x=cols[j],y=rows[i],w=cols[j+(b?.[3]||1)]-x,h=rows[i+(b?.[2]||1)]-y;
          marks.push({x,y,w,h,i,j,rs:b?.[2]||1,cs:b?.[3]||1});
          cx.strokeStyle=b?'#0e8366':ink;cx.lineWidth=(b?1.6:1)/scale;
          if(b){cx.fillStyle='#34be8d47';cx.fillRect(x,y,w,h)}
          cx.strokeRect(x,y,w,h);
        }
      }
    }
    if(focus){
      line(focus.which,focus.at,'#fffefa',false,4.6);
      line(focus.which,focus.at,amber,false,2.4);
      cx.beginPath();cx.arc(focus.which?focus.at:7/scale,focus.which?7/scale:focus.at,3.4/scale,0,Math.PI*2);
      cx.fillStyle=amber;cx.fill();
    }
    if(marks[selected]){
      const a=marks[selected];
      cx.fillStyle='#ff9d5f5e';cx.fillRect(a.x,a.y,a.w,a.h);
      cx.strokeStyle=amber;cx.lineWidth=2/scale;cx.strokeRect(a.x,a.y,a.w,a.h);
    }
  }
  canvas.onclick=ev=>{
    if(!marks.length)return;
    const b=canvas.getBoundingClientRect();
    const x=(ev.clientX-b.left)*current.data.width/b.width;
    const y=(ev.clientY-b.top)*current.data.height/b.height;
    selected=marks.findIndex(m=>m.x<=x&&m.y<=y&&x<m.x+m.w&&y<m.y+m.h);
    if(selected>=0){focus=null;pick(marks[selected]);draw()}
  };
  canvas.onkeydown=ev=>{
    if(!marks.length||!['ArrowLeft','ArrowUp','ArrowDown','ArrowRight'].includes(ev.key))return;
    ev.preventDefault();
    selected=Math.max(0,Math.min(marks.length-1,selected+(['ArrowLeft','ArrowUp'].includes(ev.key)?-1:1)));
    focus=null;pick(marks[selected]);draw();
  };
  const ro=new ResizeObserver(draw);ro.observe(canvas.parentNode);
  signal.addEventListener('abort',()=>ro.disconnect(),{once:true});
  return function render(data,e,mark,plain){
    selected=-1;focus=mark;
    current=data?{data,e,plain}:null;canvas.hidden=!data;
    if(data)draw();
  };
}
