import {job,machine,operation} from './schedule.js';
const palette=['#ff7641','#008778','#477fde','#bd6392','#c9850f','#824ce0','#2492a5','#cd5158','#738820','#a56f4e'];
const tint=o=>palette[o.job%palette.length];
const dark='#132c36',orange='#fa5c27';

function context(canvas){
  const {width:w,height:h}=canvas.getBoundingClientRect();
  const dpi=Math.min(devicePixelRatio||1,2),width=Math.round(w*dpi),height=Math.round(h*dpi);
  if(!width||!height)return;
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  const c=canvas.getContext('2d');
  c.setTransform(dpi,0,0,dpi,0,0);
  c.clearRect(0,0,w,h);
  return {c,w,h};
}
function rect(c,x,y,w,h,r,fill){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
}
function poly(c,points,fill){
  c.beginPath();
  for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  c.closePath();c.fillStyle=fill;c.fill();
}
function text(c,x,y,v,size,fill=dark,align='left',weight=600){
  c.font=weight+' '+size+'px ui-monospace,Menlo,Consolas,monospace';
  c.fillStyle=fill;c.textAlign=align;c.textBaseline='middle';c.fillText(v,x,y);
}
function gradient(c,y,h,top,base){
  const g=c.createLinearGradient(0,y,0,y+h);
  g.addColorStop(0,top);g.addColorStop(1,base);return g;
}

// Machine geometry is illustrative. Workpieces, queues and progress use [start,end).
function press(c,station,time,x,y,scale,selected){
  const {current:o,queued}=station;
  const progress=o?(time-o.start)/o.p:0;
  c.save();c.translate(x,y);c.scale(scale,scale);
  c.fillStyle='#20384222';c.beginPath();c.ellipse(0,23,41,5,0,0,Math.PI*2);c.fill();
  if(selected){
    c.strokeStyle=orange;c.lineWidth=2;c.beginPath();c.ellipse(0,21,44,8,0,0,Math.PI*2);c.stroke();
  }
  // Bed, foot and work surface.
  poly(c,[-33,13,28,13,35,8,35,19,28,24,-33,24],'#4e6873');
  rect(c,-33,12,61,12,2,'#233e49');
  poly(c,[-33,13,28,13,35,8,-25,8],'#a1b5bd');
  rect(c,-24,7,43,5,1,'#546c79');
  for(let i=-21;i<20;i+=6)rect(c,i,7,1,4,.25,'#9dafb5');
  rect(c,-29,16,53,4,2,'#10252f');
  if(o)rect(c,-29,16,Math.max(1,53*progress),4,1.5,'#64eab9');
  // Frame, rear column, shadow and cutting head.
  poly(c,[-31,-24,-24,-29,34,-29,29,-24],'#fff');
  poly(c,[29,-24,34,-29,34,7,29,12],'#63808d');
  rect(c,-31,-24,60,13,2,gradient(c,-24,13,'#fff','#b3c8ce'));
  rect(c,-31,-13,9,25,1,gradient(c,-13,25,'#bacdd3','#e3f0f0'));
  rect(c,16,-14,13,26,1,gradient(c,-14,26,'#b6c9ce','#f5faf9'));
  rect(c,-29,-22,38,6,1,'#3e5b68');
  rect(c,-27,-20,34,2,1,'#79939e');
  rect(c,18,-9,9,14,1.5,'#1d3741');
  rect(c,20,-7,5,4,.7,o?'#5aefc2':'#6b808a');
  rect(c,20,0,2,2,1,'#f8987b');rect(c,24,0,2,2,1,'#a4bfc4');
  rect(c,20,-32,5,5,1,o?'#099e78':'#71888c');
  rect(c,21,-31,3,1,.5,o?'#98ffcf':'#a5b8be');
  if(o){
    poly(c,[-18,1,9,1,13,-2,-14,-2],'#fff');
    rect(c,-18,1,27,7,1.5,tint(o));
    poly(c,[9,1,13,-2,13,5,9,8],'#314b57');
    rect(c,-16,2,19,1,.5,'#ffffff9a');
  }
  // Use only the operation's elapsed fraction as a clock, including when paused.
  const dx=o?8*Math.sin(progress*8):0,dy=o?3+2*Math.sin(progress*19):0;
  rect(c,-7+dx,-14,5,10+dy,1,'#3a5360');
  rect(c,-5+dx,-7+dy,1.8,4,0,'#76949d');
  rect(c,-10+dx,-21,11,12,1.6,gradient(c,-21,12,'#98b2bb','#607a87'));
  rect(c,-9+dx,-21,9,3,1,selected?orange:'#288997');
  for(let i=0;i<Math.min(queued.length,4);i++){
    rect(c,-42,4-i*6,9,5,1,tint(queued[i]));
  }
  c.restore();
}

export function renderFloor(canvas,chart,plan,state,t){
  const dim=context(canvas);if(!dim)return;
  const {c,w,h}=dim,{stations,time,selected}=state;
  const columns=Math.min(plan.M,Math.max(2,Math.round(Math.sqrt(plan.M*w/h*.98))));
  const rows=Math.ceil(plan.M/columns),cw=(w-10)/columns,ch=(h-8)/rows;
  const scale=Math.min(1.5,(cw-3)/91,(ch-21)/64);
  const font=Math.max(9,Math.min(12,cw/9,ch/6));
  c.fillStyle=gradient(c,0,h,'#e4edec','#c8dade');c.fillRect(0,0,w,h);
  c.fillStyle='#829da63c';
  for(let x=6;x<w;x+=16)for(let y=6;y<h;y+=16)c.fillRect(x,y,1.2,1.2);
  const boxes=[];
  for(const s of stations){
    const row=Math.floor(s.m/columns),nCol=Math.min(columns,plan.M-row*columns);
    const x=(s.m%columns+.5+(columns-nCol)/2)*cw+5,y=4+row*ch;
    const sy=y+(ch-19)/2+1,selectedCell=s.m===selected.machine;
    boxes.push([x-cw/2,y,cw,ch]);
    if(selectedCell){
      rect(c,x-cw/2+1,y+1,cw-2,ch-2,8,'#ffffff8f');
      c.lineWidth=1.5;c.strokeStyle=orange;c.stroke();
    }
    if(scale>.26)press(c,s,time,x,sy,scale,selectedCell);
    else rect(c,x-cw*.31,y+4,.62*cw,Math.max(ch-24,5),3,s.current?tint(s.current):'#9aafb6');
    // Never hide machine or job identifiers on a crowded floor.
    const o=s.current;
    const label='M'+(s.m+1)+(o?' '+job(o):s.done===plan.J?' ✓':' –');
    const baseline=y+ch-11;
    text(c,x,baseline,label,font,selectedCell?'#9b310d':o?dark:'#526872','center',700);
    if(o&&o.slack===0)rect(c,x-font*label.length*.3-5,baseline-2,3.5,4,2,orange);
    if(s.queued.length&&cw>=86)text(c,x+cw/2-6,y+10,'+'+s.queued.length,10,'#50616c','right');
  }
  canvas.setAttribute('aria-label',stations.map(s=>'M'+(s.m+1)+' '+(s.current?job(s.current):t('idle','空闲'))+' +'+s.queued.length).join(', '));
  const band=context(chart);
  if(!band)return {boxes};
  const {c:g,w:gw,h:gh}=band, left=30, width=gw-left-8, dy=(gh-8)/plan.M;
  const x=t=>left+t/plan.cost*width, y=m=>m*dy+4;
  for(let m=0;m<plan.M;m++){
    const distance=Math.abs(m-selected.machine)*dy;
    if(m===selected.machine||dy>=9||((m===0||m===plan.M-1)&&distance>8))
      text(g,left-5,y(m)+dy/2,'M'+(m+1),Math.max(8,Math.min(10,dy)),m===selected.machine?'#fff':'#aec1ba','right',500);
    g.fillStyle='#303b39';g.fillRect(left,y(m),width,dy-.5);
  }
  for(const o of plan.ops){
    const width=Math.max(.4,x(o.end)-x(o.start)-.5);
    g.globalAlpha=o.job===selected.job?1:o.start>time?.46:.77;
    g.fillStyle=tint(o);
    g.fillRect(x(o.start),y(o.machine),width,dy-.6);
    if(o.slack===0){
      g.globalAlpha=.95;g.fillStyle='#ffc392';
      g.fillRect(x(o.start),y(o.machine),width,Math.min(1.2,dy/3));
    }
  }
  g.globalAlpha=1;g.lineWidth=1.5;g.strokeStyle='#fff';
  g.strokeRect(x(selected.start),y(selected.machine),Math.max(1,x(selected.end)-x(selected.start)),dy-.2);
  g.fillStyle='#ffefe0';g.fillRect(x(time)-.8,0,1.6,gh);
  chart.setAttribute('aria-label',operation(selected)+' → '+machine(selected)+' · '+selected.start+'–'+selected.end);
  return {boxes,chart:{left,width,dy}};
}
