// Canvas views read numerical snapshots only. Index order throughout is
// direction → row → column, with no rotation of either the digit or the bins.
export const arrows=['→','↗','↑','↖','←','↙','↓','↘'];
const paper='#0d1311',gold='#ffdb87',mint='#8bdfc5',orange='#ff986e';
const cold=[106,224,210],warm=[255,139,94],ice=[240,245,231],sun=[255,201,120];
const colors=['#ff9163','#34413c','#83e2cb'];
const get=(canvas,color=paper)=>{
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=color;ctx.fillRect(0,0,canvas.width,canvas.height);
  return ctx;
};
export const peak=a=>a.reduce((k,x)=>Math.max(k,Math.abs(x)),1e-28);
export const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export const coord=(event,canvas)=>{
  const b=canvas.getBoundingClientRect();
  return [clamp((event.clientX-b.left)/b.width,0,.99999),clamp((event.clientY-b.top)/b.height,0,.99999)];
};
function shade(t,palette=cold){
  const c=t<0?warm:palette;
  const v=Math.min(1,Math.abs(t));
  return 'rgb('+c.map((x,i)=>Math.round([13,19,17][i]*(1-v)+x*v)).join(',')+')';
}
function grid(c,v,w,h,x,y,W,H,scale=peak(v),pal=cold,gap=0){
  const dx=W/w,dy=H/h;
  for(let k=0;k<v.length;k++){
    c.fillStyle=shade(v[k]/scale,pal);
    const i=k%w,j=k/w|0,a=Math.round(i*dx),b=Math.round(j*dy);
    c.fillRect(x+a,y+b,Math.round((i+1)*dx)-a-gap,Math.round((j+1)*dy)-b-gap);
  }
}
const circle=(c,x,y,r,color)=>{
  c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=color;c.fill();
};
const segment=(c,x,y,u,v,color,w=2,dash=[])=>{
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);
  c.setLineDash(dash);c.strokeStyle=color;c.lineWidth=w;c.stroke();c.setLineDash([]);
};
function ring(c,x,y,r,color,w){
  c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.strokeStyle=color;c.lineWidth=w;c.stroke();
}
const text=(c,content,x,y,size,color=mint,align='center')=>{
  c.font='500 '+size+'px ui-monospace, monospace';c.fillStyle=color;
  c.textAlign=align;c.textBaseline='middle';c.fillText(content,x,y);
};
function marker(c,x,y,w=30,h=w){
  c.strokeStyle='#11201c';c.lineWidth=6;c.strokeRect(x,y,w,h);
  c.strokeStyle=gold;c.lineWidth=3;c.strokeRect(x,y,w,h);
}
function vector(c,x,y,u,v,color){
  const cx=x+u,cy=y+v;
  segment(c,x,y,cx,cy,color,4);
  const q=Math.atan2(v,u);
  for(const d of [-.55,.55])
    segment(c,cx,cy,cx-13*Math.cos(q+d),cy-13*Math.sin(q+d),color,4);
}
export function hero(canvas,d,focus){
  const c=get(canvas),size=canvas.width,p=size/28,o=size/2;
  const ink=focus.raw?d.input:d.warp||d.input;
  grid(c,ink,28,28,0,0,size,size,255,ice);
  if(focus.raw)return;
  if(!d.warp&&d.axis){
    segment(c,o,0,o,size,mint,2,[8,8]);segment(c,0,o,size,o,mint,2,[8,8]);
    if(d.slope){
      const q=d.slope[0]*o;
      segment(c,o-q,0,o+q,size,gold,4,[10,7]);
    }
  }
  if(!d.window)return;
  const i=focus.cell%6,j=focus.cell/6|0;
  // The same R[y] × R[x] weights used by the two matrix products.
  for(let v=0;v<28;v++)for(let u=0;u<28;u++){
    const a=d.window[28*j+v]*d.window[28*i+u];
    if(a>.007){c.fillStyle='rgba(47,206,180,'+(.77*a)+')';c.fillRect(u*p,v*p,p,p)}
  }
  const center=k=>(4.5+3.8*k)*p;
  for(let v=0;v<6;v++)for(let u=0;u<6;u++){
    circle(c,center(u),center(v),4.6,'#15382dbb');circle(c,center(u),center(v),2.4,'#95e2ca');
  }
  const x=center(i),y=center(j),r=2.7*p;
  ring(c,x,y,r,'#261d13aa',7);ring(c,x,y,r,gold,3);
  if(d.compass){
    const dx=d.compass[focus.angle*2],dy=-d.compass[focus.angle*2+1];
    vector(c,x-dx*r*.65,y-dy*r*.65,1.3*r*dx,1.3*r*dy,gold);
  }
}

function vectorWheel(c,values,angle){
  for(const radius of [74,140])ring(c,224,224,radius,'#334741',2);
  for(let i=0;i<8;i++){
    const dx=values[2*i],dy=-values[2*i+1],color=i===angle?gold:mint;
    vector(c,224,224,134*dx,134*dy,color);
    text(c,i,224+171*dx,224+171*dy,27,color);
  }
  circle(c,224,224,8,gold);
}
function miniGrid(c,d,focus){
  const a=d.weights||d.trits;
  const side=42,gap=4,x0=42,y0=25;
  for(let digit=0;digit<10;digit++){
    for(let a0=0;a0<8;a0++){
      const x=x0+a0*46,y=y0+digit*40;
      for(let i=0;i<36;i++){
        c.fillStyle=colors[a[288*digit+a0*36+i]];
        c.fillRect(x+7*(i%6),y+6*(i/6|0),6,5);
      }
      if(a0===focus.angle&&digit===focus.cls)marker(c,x-2,y-2,side+3,39);
    }
  }
}
function histogram(c,v,focus){
  const h=arrows.map((_,i)=>v[36*i+focus.cell]);
  const ceiling=peak(h);
  for(let i=0;i<8;i++){
    const x=11+i*54,y=374,r=h[i]/ceiling,sel=focus.angle===i;
    c.fillStyle='#1b3028';c.fillRect(x+5,72,35,302);
    c.fillStyle=sel?gold:mint;c.fillRect(x+5,y-302*r,35,302*r);
    text(c,arrows[i],x+22,409,34,sel?gold:mint);
  }
  text(c,'#'+focus.angle+'   '+(h[focus.angle]>=1000?h[focus.angle].toExponential(3):h[focus.angle].toFixed(4)),
    224,36,27,gold);
}
export function chart(canvas,d,key,focus){
  const c=get(canvas),a=focus.angle,cell=focus.cell;
  if(key==='input'){
    const sums=Array.from({length:28},(_,i)=>d.input.subarray(i*28,i*28+28).reduce((x,y)=>x+y,0));
    const high=peak(sums);
    sums.forEach((v,i)=>{
      c.fillStyle='#1c2a23';c.fillRect(18,16*i+2,412,12);
      c.fillStyle=mint;c.fillRect(18,16*i+2,412*v/high,12);
    });
  }else if(key==='axis'){
    for(let i=0;i<28;i++){
      c.fillStyle=shade(d.axis[i]/13.5);c.fillRect(35,i*16,378,16);
    }
    for(const [i,s] of [[1,'−13.5'],[14,'0'],[26,'+13.5']])
      text(c,s,224,i*16+9,28,i===14?mint:paper);
  }else if(key==='xy'||key==='yy'){
    const v=d.input.map((p,i)=>p*d.axis[i/28|0]*d.axis[key==='xy'?i%28:i/28|0]);
    grid(c,v,28,28,0,0,448,448);
  }else if(key==='slope'||key==='warp'){
    grid(c,d.input,28,28,0,0,448,448,255,ice);
    const delta=d.slope[0]*224;
    segment(c,224-delta,0,224+delta,448,gold,4,[10,8]);
    for(let y=48;y<448;y+=64){
      const shift=d.slope[0]*(y-224);
      const start=224+shift;
      if(Math.abs(shift)>12)vector(c,start,y,-shift,0,mint);
    }
  }else if(key==='grad'){
    const m=peak(d.grad);
    for(let i=0;i<2;i++){
      grid(c,d.grad.subarray(784*i,784*i+784),28,28,i*224,94,224,224,m);
      text(c,i?'gx  →':'gy  ↓',112+i*224,49,29);
    }
    text(c,'−',94,374,38,orange);text(c,'+',354,374,38,mint);
    for(let i=0;i<100;i++){c.fillStyle=shade((i-50)/50);c.fillRect(124+2*i,364,2,19)}
  }else if(key==='window'){
    const v=Float64Array.from({length:784},(_,i)=>d.window[28*(cell/6|0)+(i/28|0)]*d.window[28*(cell%6)+i%28]);
    grid(c,v,28,28,0,0,448,448,1);
    for(let j=0;j<6;j++)for(let i=1;i<28;i++)
      segment(c,(i-1)*16+8,426-92*d.window[28*j+i-1],i*16+8,426-92*d.window[28*j+i],cell%6===j?gold:'#8adfc59c',3);
  }else if(key==='compass')vectorWheel(c,d.compass,a);
  else if(['project','clip','cube','vertical'].includes(key)){
    const v=d[key],n=v.length/8,h=n/28;
    grid(c,v.subarray(a*n,a*n+n),28,h,0,0,448,448,peak(v),cold,h===6?3:0);
  }else if(['packed','radix'].includes(key)){
    grid(c,d.packed,24,24,8,8,432,432,255,sun,2);
    const k=(focus.cls*288+a*36+cell)%576;
    marker(c,8+(k%24)*18,8+Math.floor(k/24)*18,16);
  }else if(['trits','weights'].includes(key))miniGrid(c,d,focus);
  else if(key==='total'){
    grid(c,d.total,6,6,8,8,432,432,peak(d.total),cold,4);
    marker(c,8+72*(cell%6),8+72*(cell/6|0),68);
  }else histogram(c,d.features||d.hist,focus);
}

export function tiles(nodes,d,key,focus,examples){
  const stage=['features','hist','vertical','cube','clip','project'].find(x=>d[x]);
  const data=d[stage],n=data?.length/8,scale=data?peak(data):1;
  nodes.forEach((node,i)=>{
    const canvas=node.querySelector('canvas'),c=get(canvas),size=canvas.width;
    const label=node.querySelector('span');
    const active=focus.angle===i;
    node.setAttribute('aria-pressed',String(!!d.compass&&active));
    if(!d.compass){
      const e=examples[i];label.textContent=e?'#'+e.index:'—';
      if(e)grid(c,e.pixels,28,28,0,0,size,size,255,ice);
      node.disabled=!e;return;
    }
    node.disabled=false;
    label.textContent=arrows[i];
    if(!data){
      const dx=d.compass[2*i]*size*.31,dy=-d.compass[2*i+1]*size*.31;
      vector(c,size/2-dx,size/2-dy,2*dx,2*dy,active?gold:mint);return;
    }
    const w=n===36?6:28;
    grid(c,data.subarray(i*n,(i+1)*n),w,n/w,0,0,size,size,scale,active?sun:cold,w===6?2:0);
    if(n===36)marker(c,(focus.cell%6)*size/6,(focus.cell/6|0)*size/6,size/6-2);
  });
}
export function matrix(canvas,d,focus){
  const c=get(canvas),a=d.weights;
  const m=64,u=58,v=54;
  for(let j=0;j<8;j++)text(c,arrows[j],u+j*m+m/2,26,29,j===focus.angle?gold:mint);
  for(let i=0;i<10;i++){
    text(c,i,26,v+i*m+m/2,26,i===focus.cls?gold:mint);
    for(let j=0;j<8;j++){
      const x=u+j*m+2,y=v+i*m+2;
      for(let k=0;k<36;k++){
        c.fillStyle=colors[a[i*288+j*36+k]];
        c.fillRect(x+(k%6)*10,y+(k/6|0)*10,9,9);
      }
      if(i===focus.cls&&j===focus.angle)marker(c,x-2,y-2,62);
    }
  }
}
export function detail(canvas,d,focus){
  const c=get(canvas),s=canvas.width/6;
  for(let k=0;k<36;k++){
    const x=k%6*s,y=(k/6|0)*s;
    const val=d.weights[focus.cls*288+focus.angle*36+k];
    c.fillStyle=colors[val];c.fillRect(x,y,s-3,s-3);
    text(c,val,x+s/2,y+s/2,s*.48,val===1?'#a7bbb1':paper);
  }
  marker(c,(focus.cell%6)*s+1,(focus.cell/6|0)*s+1,s-4);
}
