// Orthographic projection on the supplied 3D target plane. The benchmark
// always scores Euclidean world-space errors, including the hidden axis.
const point=(a,k=0)=>[a[k],a[k+1],a[k+2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const minus=(a,b,f=1)=>a.map((x,i)=>x-f*b[i]);
const unit=a=>a.map(x=>x/Math.hypot(...a));
function plane(path,line){
  const first=point(path),all=[];
  for(let i=0;i<path.length;i+=3)all.push(minus(point(path,i),first));
  const longest=values=>values.reduce((a,b)=>dot(b,b)>dot(a,a)?b:a);
  const axis=unit(longest(all));
  const reject=v=>minus(v,axis,dot(v,axis));
  const a=line?[0,0,1]:longest(all.map(reject));
  const side=unit(reject(a));
  const normal=unit([axis[1]*side[2]-axis[2]*side[1],axis[2]*side[0]-axis[0]*side[2],axis[0]*side[1]-axis[1]*side[0]]);
  const right=unit(minus([1,0,0],normal,normal[0]));
  let up=unit(minus(rejectNormal([0,0,1]),right,right[2]));
  function rejectNormal(v){return minus(v,normal,dot(v,normal))}
  if(!up.every(Number.isFinite))up=side;
  const x=all.map(v=>dot(v,right)),y=all.map(v=>dot(v,up));
  const x0=Math.min(...x),x1=Math.max(...x),y0=Math.min(...y),y1=Math.max(...y);
  const scale=Math.min(316/(x1-x0+.037),178/(y1-y0+.037));
  function project(pos){
    const v=minus(pos,first);
    return [160+(dot(v,right)-(x0+x1)/2)*scale,92-(dot(v,up)-(y0+y1)/2)*scale];
  }
  return {project,scale};
}

export function armPlot(field,t){
  const panel=field('plane','<small></small><canvas width="320" height="184"></canvas><button type="button" class="arm-gains"></button>');
  const [label,canvas,msg]=panel.children,ctx=canvas.getContext('2d');
  let basis,key;
  label.textContent=t('Path plane','轨迹投影');
  msg.textContent=t('249 gains','249 个增益');
  msg.onclick=async()=>{
    msg.disabled=true;
    try{await (await import('./gains.js')).show(msg,t)}
    catch(e){msg.textContent=t('Retry','重试');msg.title=e.message}
    finally{msg.disabled=false}
  };
  function drawLine(x,color,width=3,dash=[]){
    ctx.beginPath();
    for(let i=0;i<x.length;i+=3)ctx.lineTo(...basis.project(point(x,i)));
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
  }
  function dotAt(coords,r,color,fill=true){
    ctx.beginPath();ctx.arc(...basis.project(coords),r,0,Math.PI*2);
    if(fill){ctx.fillStyle=color;ctx.fill()}else{ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke()}
  }
  return s=>{
    const id=s.mode+'/'+s.index;
    if(!basis||id!==key){basis=plane(s.reference,s.mode==='line');key=id}
    ctx.clearRect(0,0,320,184);
    ctx.fillStyle='#102421df';ctx.fillRect(0,0,320,184);
    ctx.lineWidth=1;ctx.strokeStyle='#27413c';ctx.beginPath();
    for(let i=0;i<=320;i+=40){ctx.moveTo(i,0);ctx.lineTo(i,184)}
    for(let i=12;i<=184;i+=40){ctx.moveTo(0,i);ctx.lineTo(320,i)}
    ctx.stroke();
    drawLine(s.reference,'#accdfa',4,[9,5]);
    if(s.nominal.length)drawLine(s.nominal,'#f6bd70',3);
    dotAt(s.target,.0125*basis.scale,'#ffa357',false);dotAt(s.target,4,'#ffa357');
    if(s.j||s.n>=150||s.stage==='trial'){
      drawLine(s.path,'#6ae6d2',3);
      dotAt(point(s.path,s.path.length-3),6,'#eafffd');
    }
    label.title=s.sigma?'σ 0.01 · '+t('3D score','三维计分'):t('Clean · 3D score','无噪声 · 三维计分');
  };
}
