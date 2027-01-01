// Schematic instrument, drawn here from the setup in Tomanek & Stutts.
// Probe spacing on screen is illustrative. The six temperatures are data.
import {digits,labels} from './guide.js';

const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const point=i=>.151+i*.155;
const tau=2*Math.PI;
const pale='#ecf5f7',amber='#ff994e',aqua='#72e1d3',blue='#91b8ff';
const palette=[[0,81,158,194],[9,83,178,177],[24,186,210,130],[40,255,182,75],[64,253,104,49],[85,229,63,69]];

function thermal(value){
  const v=clamp(value,0,85);
  for(let i=1;i<palette.length;i++){
    const a=palette[i-1],b=palette[i];
    if(v<=b[0]){
      const c=(v-a[0])/(b[0]-a[0]);
      return 'rgb('+a.slice(1).map((x,j)=>Math.round(x*(1-c)+b[j+1]*c)).join(',')+')';
    }
  }
}
function surface(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w<2||h<2)return;
  const s=Math.min(window.devicePixelRatio||1,2);
  const x=Math.round(w*s),y=Math.round(h*s);
  if(canvas.width!==x||canvas.height!==y){canvas.width=x;canvas.height=y}
  const ctx=canvas.getContext('2d');
  ctx.setTransform(s,0,0,s,0,0);ctx.clearRect(0,0,w,h);
  return {w,h,ctx};
}
function gradient(ctx,x,y,X,Y,stops){
  const fill=ctx.createLinearGradient(x,y,X,Y);
  for(const [at,color]of stops)fill.addColorStop(at,color);
  return fill;
}
function path(ctx,points,color,width=1){
  ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.stroke();
}
function oval(ctx,x,y,a,b,color,outline=null){
  ctx.beginPath();ctx.ellipse(x,y,a,b,0,0,tau);ctx.fillStyle=color;ctx.fill();
  if(outline){ctx.strokeStyle=outline;ctx.lineWidth=1;ctx.stroke()}
}
function rect(ctx,x,y,w,h,fill,r=0){
  ctx.fillStyle=fill;
  if(r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
  else ctx.fillRect(x,y,w,h);
}

const polished=[[0,'#566571'],[.06,'#8d9da6'],[.22,'#e7eef2'],[.28,'#fff'],[.37,'#c8d4db'],
  [.54,'#9daab2'],[.72,'#65747e'],[.91,'#344653'],[1,'#788592']];
const brass=[[0,'#ffe2a9'],[.25,'#c8793e'],[.52,'#ffe0a6'],[.7,'#a45320'],[1,'#582a16']];
function fixture(canvas,temperatures,selected,trace,cooling){
  const output=surface(canvas);if(!output)return;
  const {ctx:c,w,h}=output;
  const y=h*.63,r=Math.min(w*.047,h*.132),left=w*.043,right=w*.955;
  const first=point(0)*w,last=point(5)*w;
  const xScale=clamp(w/560,.63,1.42),tight=w<430;
  const x1=w*.023,x2=w*.120;
  const color=gradient(c,first,0,last,0,temperatures.map((x,i)=>[i/5,thermal(x)]));
  const dark=gradient(c,0,y-r,0,y+r,polished);
  c.lineCap='round';c.lineJoin='round';
  // Recessed insulation block, open at the front to show the heater.
  c.shadowColor='#050a0bba';c.shadowBlur=9;c.shadowOffsetY=5;
  rect(c,x1,y-r*1.65,x2-x1,3.3*r,'#73736c',5);
  c.shadowBlur=0;c.shadowOffsetY=0;
  rect(c,x1+1,y-r*1.65+1,x2-x1-2,3.3*r-4,
    gradient(c,0,y-r*1.65,0,y+r*1.65,[[0,'#d1cdb3'],[.12,'#f4f2e6'],[.9,'#aaa99a'],[1,'#d9d6c6']]),4);
  rect(c,x1+w*.014,y-r*1.36,x2-x1,2.72*r,'#2e3030',3);
  for(let n=0;n<30;n++){
    const x=x1+w*(.004+(n%15)*.006),a=y+(n>=15?1:-1)*1.5*r;
    path(c,[[x,a-1.5],[x+1.7,a+1]],'#706e5e65');
  }
  // The heater brightness follows the first measured temperature only.
  const powerTint=clamp(temperatures[0]/80,0,1);
  const glow=c.createRadialGradient(w*.08,y,1,w*.08,y,r*2.1);
  glow.addColorStop(0,'rgba(255,113,34,'+powerTint*.68+')');glow.addColorStop(1,'#ff672000');
  rect(c,0,0,w,h,glow);
  // Brushed cylinder. The thermographic stripe is a schematic interpolation.
  c.shadowBlur=12;c.shadowOffsetY=6;
  rect(c,left,y-r,right-left,2*r,dark);
  c.shadowBlur=0;c.shadowOffsetY=0;
  c.globalAlpha=.25;rect(c,left,y-r,right-left,2*r,color);
  c.globalAlpha=1;
  for(let n=0;n<32;n++){
    const sy=y-r+2*r*(n+.5)/32;
    path(c,[[left,sy],[right,sy]],n%3?'#25374614':'#ffffff30',.55);
  }
  path(c,[[left,y-r*.46],[right,y-r*.46]],'#eff8fa8c',1.3);
  rect(c,first,y+.15*r,last-first,.43*r,'#151e25b0',2);
  rect(c,first,y+.2*r,last-first,.31*r,color,1.5);
  oval(c,right,y,.26*r,r,'#b9c9cf','#e6f3f7');
  oval(c,right+.03*r,y,.2*r,r*.88,gradient(c,right-.2*r,y-r,right+.2*r,y+r,[[0,'#c1cfd6'],[.74,'#53626b'],[1,'#a0adb5']]));
  // Copper-colored winding over an insulated heater, schematic gauge.
  c.save();
  const metal=gradient(c,0,y-r*1.3,0,y+r*1.3,brass);
  const step=w*.012,coil=w*.047;
  function wind(x,width,stroke){
    c.beginPath();c.moveTo(x,y-r*.99);
    c.bezierCurveTo(x+step*.25,y-r*1.46,x+step*1.65,y-r*.86,x+step*.94,y+r*.74);
    c.quadraticCurveTo(x+step*.87,y+r*1.15,x+step*.54,y+r*1.08);
    c.lineWidth=width;c.strokeStyle=stroke;c.stroke();
  }
  for(let j=0;j<6;j++){
    const x=coil+step*j;
    wind(x,step*.78,'#4a2718');wind(x,step*.61,metal);
    wind(x+step*.13,step*.18,'rgba(255,233,178,'+(.36+.59*powerTint)+')');
  }
  for(let j=0;j<2;j++){
    const x=coil+step*(j?5.54:.54);
    const terminal=y+r*1.98;
    const wire=[[x,y+r*1.02],[x,terminal-3],[x-3,terminal],[0,terminal+j*3]];
    path(c,wire,'#10161a',3.5*xScale);
    path(c,wire,j?'#c57441':'#ffbd6b',1.9*xScale);
  }
  c.restore();
  // Thermocouple bead, clamp and twin leads at each of the six recorded positions.
  for(let i=0;i<6;i++){
    const x=w*point(i),inlet=i===0||i===5;
    const active=i===selected;
    const hi=inlet?aqua:amber;
    const stage=trace.ops.at(-1)?.tag;
    const focus=inlet?['read','ends','input','drive'].includes(stage):['prediction','truth'].includes(stage);
    const size=xScale*(active?1.08:1),pad=6.1*size;
    if(active||focus){
      c.globalAlpha=active?.24:.1;
      rect(c,x-1.7*pad,h*.27,3.4*pad,h*.54,hi,pad);c.globalAlpha=1;
    }
    const wireY=y-r-8*size;
    for(const j of [-1,1]){
      const x0=x+2.5*j*size;
      c.beginPath();c.moveTo(x0,wireY+1);
      c.bezierCurveTo(x0,wireY-6*size,x0+3*size,wireY-5*size,x0+2*size,h*.29);
      c.strokeStyle='#111a20';c.lineWidth=3.2*size;c.stroke();
      c.strokeStyle=j===1?'#d8d6b4':hi;c.lineWidth=1.1*size;c.stroke();
    }
    const jacket=gradient(c,x-pad,y,x+pad,y,[[0,'#24313b'],[.22,'#536570'],[.4,'#82919c'],[.65,'#3c4851'],[1,'#0d161c']]);
    rect(c,x-pad,wireY,pad*2,10*size,jacket,1.5*size);
    rect(c,x-pad-1,y-r-.5,2*pad+2,2.7*size,'#191e24',1.1);
    oval(c,x,y-r+size,pad*.34,pad*.3,'#fee5a0','#ad642f');
    if(active){
      path(c,[[x,y+.45*r],[x,y+r+4*size]],'#16222da6',2.1);
      oval(c,x,y+.36*r,3.1*size,3.1*size,hi,'#f9fcff');

    }
  }
  // Rates are in °C/s, not watts. Arrows are scaled for legibility.
  if(cooling)for(const [index,rate]of cooling.entries()){
    if(!Number.isFinite(rate)||Math.abs(rate)<.01)continue;
    const x=point(index+1)*w;
    const room=h-(y+r)- (tight?5:14);
    const len=Math.min(room-3,6+(room-9)*Math.sqrt(Math.min(1,Math.abs(rate)/6)));
    const near=y+r+3,far=near+len;
    const [a,b]=rate>0?[near,far]:[far,near];
    const tint=rate>0?'#ffab69':'#96e7e2';
    const width=selected===index+1?2.4:1.5;
    path(c,[[x,a],[x,b]],tint,width);
    path(c,[[x-3,b-4*Math.sign(rate)],[x,b],[x+3,b-4*Math.sign(rate)]],tint,width);
  }
  // Ticks on the support scale correspond to probe index, never to metres.
  if(!tight)for(let j=0;j<=50;j++){
    const x=first+j*(last-first)/50;
    path(c,[[x,h-4],[x,h-(j%10?7:11)]],j%10?'#6f858d69':'#a2bcc4a0',1);
  }
}

const calc=x=>Math.round(x*10)/10;
function graph(canvas,packet,key,other,run,index,residual,t){
  const output=surface(canvas);if(!output)return;
  const {ctx:c,w,h}=output;
  const {history,frame}=packet;
  const held=index>0&&index<5;
  const tiny=w<440;
  const x0=tiny?34:40,x1=w-(tiny?14:21),y0=11,y1=h-22;
  const lineData=[],j=index-1;
  const streams=[];
  const series=(color,dash,get)=>streams.push({color,dash,get});
  const read=f=>held?f.truth?.[j]:f.ends[index===0?0:1];
  const forecast=(f,k)=>residual?f.states[k]?.errors?.[j]:f.states[k]?.prediction?.[j];
  if(held){
    series(blue,[4,3],x=>forecast(x,other));
    series(amber,[],x=>forecast(x,key));
  }
  if(!held||!residual)series(pale,[],read);
  let lo=held&&residual?-2:(held?-4:-2),hi=held&&residual?2:(held?[40,60,80]:[40,70,90])[Math.floor(run.id/3)];
  for(const s of streams){
    const values=[];
    const write=f=>{
      const v=s.get(f);
      if(Number.isFinite(v)){
        lo=Math.min(lo,v);hi=Math.max(hi,v);values.push([f.n,v]);
      }
    };
    for(const f of history)write(f);
    if(history.at(-1)!==frame)write(frame);
    lineData.push(values);
  }
  const range=hi-lo;
  let step=10**Math.floor(Math.log10(range/3.5));
  step*=[1,2,2.5,5,10].find(m=>m*step>=range/4.6)??10;
  lo=lo>=-4&&!(held&&residual)?Math.min(lo,-step*.15):Math.floor(lo/step)*step;
  hi=Math.ceil(hi/step)*step;
  const last=frame.n,span=run.count;
  const X=n=>x0+(x1-x0)*n/span;
  const Y=v=>y1-(v-lo)/(hi-lo)*(y1-y0);
  c.lineWidth=1;c.lineJoin='round';c.lineCap='round';
  c.font='10.5px system-ui';c.textBaseline='middle';
  for(let i=0;i<=5;i++){
    const x=X(i*span/5);
    path(c,[[x,y0-1],[x,y1]],'#35444388');
    c.fillStyle='#a8bab9';c.textAlign=i===5?'right':'center';
    c.fillText(i===5?'300 s':String(i*60),x,y1+12);
  }
  c.textAlign='right';
  for(let v=hi;v>=lo-1e-10;v-=step){
    path(c,[[x0,Y(v)],[x1,Y(v)]],v===0?'#688087':'#40504f91');
    c.fillStyle='#a8bab9';
    c.fillText(Math.abs(v)>999?Number(v).toPrecision(2):String(calc(v)),x0-5,Y(v),x0-7);
  }
  if(held&&last>0&&!residual){
    const fill=c.createLinearGradient(x0,y0,x0,y1);
    fill.addColorStop(0,'#ffb35840');fill.addColorStop(1,'#d5611520');
    c.beginPath();
    for(const [n,v] of lineData[1])c.lineTo(X(n),Y(v));
    for(let i=lineData[2].length-1;i>=0;i--){const [n,v]=lineData[2][i];c.lineTo(X(n),Y(v))}
    c.closePath();c.fillStyle=fill;c.fill();
  }
  const x=X(last);
  path(c,[[x,y0],[x,y1]],'#a5bfbc81',1);
  for(const [i,s] of streams.entries()){
    const values=lineData[i];
    if(!values.length)continue;
    c.beginPath();
    for(const [n,v]of values)c.lineTo(X(n),Y(v));
    c.strokeStyle=s.color;c.lineWidth=s.color===pale?1.5:2;
    c.setLineDash(s.dash);c.stroke();c.setLineDash([]);
    const [ix,vy]=values.at(-1);
    const dot=s.color===pale?2.5:3;
    oval(c,X(ix),Y(vy),dot,dot,s.color,'#151f26');
  }
  if(held&&!residual&&lineData[1].length&&lineData[2].length){
    const a=lineData[1].at(-1),b=lineData[2].at(-1);
    if(a[0]===b[0]&&Math.abs(Y(a[1])-Y(b[1]))>7){
      path(c,[[X(a[0])+5,Y(a[1])],[X(a[0])+5,Y(b[1])]],amber,1.3);
    }
  }
  canvas.title=t('Choose a time to recompute','点选时刻，重新积分');
  return {x0,x1};
}

export function apparatus(panel,t,signal,chooseTime){
  const $=s=>panel.querySelector(s);
  const top=$('.yr-cylinder'),plot=$('.yr-plot'),cells=Array.from(panel.querySelectorAll('[data-probe]'));
  const keys=labels(t);
  let last,limits;
  const set=(s,v)=>{const x=$(s);if(x.textContent!==v)x.textContent=v};
  cells.forEach((b,i)=>b.style.left=point(i)*100+'%');
  function redraw(){
    if(!last||signal.aborted)return;
    const {run,packet,active,index,residual,other}=last;
    const {frame,trace,history}=packet;
    const selected=frame.states[active],rest=frame.states[other];
    const prior=history.at(-1).states[active];
    const theta=[frame.ends[0],...(selected?.prediction||prior.prediction),frame.ends[1]];
    fixture(top,theta,index,trace,selected?.cooling);
    limits=graph(plot,packet,active,other,run,index,residual,t);
    const held=index>0&&index<5,j=index-1;
    const value=x=>digits(x,2);
    const rate=selected?.cooling?.[j];
    const title=t('Modeled cooling rate at this probe. Outward arrows show loss to air.','本测点模型散热率。箭头向外代表散热。');
    const cooling=$('.yr-cooling');
    cooling.title=title;
    set('.yr-cooling',held&&Number.isFinite(rate)?'TC'+(index+1)+' '+(rate<0?'↑ ':rate>0?'↓ ':' · ')+value(Math.abs(rate))+' °C/s':'');
    cooling.dataset.value=rate??'';
    const observed=held?frame.truth?.[j]:theta[index];
    const readout=d=>value(residual?d?.errors?.[j]:d?.prediction?.[j]);
    set('.yr-index','TC'+(index+1)+(held?'':t(' in',' 输入')));
    set('.yr-sensor b',held&&residual?t('Zero','零线'):t('Measured','实测'));
    set('.yr-sensor output',held&&residual?'0':value(observed));
    set('.yr-selected b',keys[active]);
    set('.yr-selected output',readout(selected));
    set('.yr-other b',keys[other]);
    const action=t('Change comparison model','切换对照模型');
    $('.yr-other').ariaLabel=action+' · '+keys[other];
    $('.yr-other').title=action;
    set('.yr-other output',readout(rest));
    $('.yr-selected').hidden=$('.yr-other').hidden=!held;
    $('.yr-error').disabled=!held;
    $('.yr-error').setAttribute('aria-pressed',String(held&&residual));
    set('.yr-error',held&&residual?t('Error','误差'):t('ΔT','温升'));
    $('.yr-error').title=held?t('Switch between excess temperature and signed error','切换温升与有符号误差'):t('Input measurements only','本测点仅为输入');
    $('.yr-sensor').classList.toggle('zero',held&&residual);
    cells.forEach((b,i)=>{
      const input=i===0||i===5;
      const temperature=input?theta[i]:selected?.prediction?.[i-1];
      b.setAttribute('aria-pressed',String(i===index));
      const desc=t(input?'Measured input':'Predicted temperature rise',input?'实测输入':'预测温升');
      b.title='TC'+(i+1)+' · '+desc+' '+value(temperature)+' °C';
      b.setAttribute('aria-label',b.title);
      b.querySelector('output').textContent=Number.isFinite(temperature)&&Math.abs(temperature)<.005?'0.00':value(temperature);
    });
    plot.ariaLabel='TC'+(index+1)+' · '+t(held&&residual?'Signed error':'Temperature above ambient',
      held&&residual?'有符号误差':'相对于环境的温升')+' · °C';
  }
  let dragging=false;
  const move=e=>{
    if(!dragging||!limits)return;
    const pos=clamp((e.clientX-plot.getBoundingClientRect().left-limits.x0)/(limits.x1-limits.x0),0,1);
    chooseTime(Math.round(pos*last.run.count));
  };
  plot.addEventListener('pointerdown',e=>{
    plot.setPointerCapture(e.pointerId);dragging=true;move(e);
  },{signal});
  plot.addEventListener('pointermove',move,{signal});
  plot.addEventListener('lostpointercapture',()=>dragging=false,{signal});
  const resize=new ResizeObserver(redraw);resize.observe(top);resize.observe(plot);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return {draw(packet,run,active,index,residual,other){
    last={packet,run,active,index,residual,other};redraw();
  }};
}
