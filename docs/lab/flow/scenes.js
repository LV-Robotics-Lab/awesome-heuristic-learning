// Side views share a fixed scale in both columns. A tank stays in the cart
// frame. The oscillator is a four-variable model with no spatial fluid grid.
const ink='#d5e0da',dim='#93a8a5',hot='#ffa06c',aqua='#83d7d0';
function stroke(c,points,color,width=1.5){
  c.beginPath();
  for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function circle(c,x,y,r,fill){
  c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
}
function arrow(c,x,y,dx,dy,color,width=3){
  const length=Math.hypot(dx,dy);
  if(length<3)return;
  c.save();
  c.translate(x,y);c.rotate(Math.atan2(dy,dx));
  stroke(c,[0,0,length,0],color,width);
  const d=Math.min(length*.55,width*2);
  stroke(c,[length-d,-d*.78,length,0,length-d,d*.78],color,width);
  c.restore();
}
function marks(c,rows,right){
  c.textAlign='right';
  c.font='600 20px ui-monospace, monospace';
  for(const [label,y,color] of rows){
    c.fillStyle=color;c.fillText(label,36,y+7);
    c.setLineDash([4,5]);
    stroke(c,[39,y,right,y],color,1.75);
    c.setLineDash([]);
  }
}
function cart(c,{h,q,u,limit}){
  const x=i=>43+247*i/199,y=v=>254-97*v;
  const color=limit?'#ff795b':aqua;
  const fill=c.createLinearGradient(0,62,0,254);
  fill.addColorStop(0,'#62c8bc');fill.addColorStop(.6,'#23869b');fill.addColorStop(1,'#113d5a');
  c.fillStyle='#1e2a2b';c.fillRect(43,40,247,214);
  const curve=new Path2D();
  for(let i=0;i<200;i++)curve.lineTo(x(i),y(h[i]));
  const water=new Path2D(curve);water.lineTo(290,254);water.lineTo(43,254);
  c.fillStyle=fill;c.fill(water);
  c.strokeStyle=color;c.lineWidth=3.5;c.stroke(curve);
  marks(c,[['2',y(2),hot],['1',y(1),'#d2e4deaa'],['0',y(0),dim]],295);
  // Arrows sample the actual discharge. No cosmetic particles.
  for(let i=20;i<200;i+=40){
    const len=Math.min(36,Math.abs(q[i])*14)*Math.sign(q[i]);
    if(Math.abs(len)<6)continue;
    arrow(c,x(i)-len*.5,y(.32*h[i]),len,0,'#e3f9f3',2.5);
  }
  stroke(c,[39,40,39,259,294,259,294,40],ink,5);
  stroke(c,[32,40,46,40],ink,4);stroke(c,[287,40,301,40],ink,4);
  const peak=Math.max(...h);
  circle(c,x(h.indexOf(peak)),y(peak),4.5,limit?'#ff603b':ink);
  c.fillStyle='#606f70';c.fillRect(30,263,273,7);
  for(const x of [66,265]){
    circle(c,x,280,12,dim);circle(c,x,280,8,'#222f30');circle(c,x,280,3.5,ink);
  }
  stroke(c,[19,294,314,294],dim,3);
  for(let j=31;j<315;j+=18)stroke(c,[j,296,j-7,303],'#627174');
  stroke(c,[65,21,269,21],'#3b4747',2);
  circle(c,167,21,4,hot);
  arrow(c,167,21,99*u,0,hot,4);
}

function cylinder(c,{y,force}){
  const x=165,cy=165-230*y;
  const fill=c.createLinearGradient(0,0,0,320);
  fill.addColorStop(0,'#182324');fill.addColorStop(.7,'#19363f');fill.addColorStop(1,'#14282f');
  c.fillStyle=fill;c.beginPath();c.roundRect(36,21,272,282,12);c.fill();
  // The arrow glyphs indicate the incoming stream, not a computed wake.
  for(let j=0;j<5;j++)arrow(c,49,62+j*51,39,0,'#68abae',2.5);
  marks(c,[['.4',73,'#91b0b2'],['0',165,'#d7e8e6'],['−.4',257,'#91b0b2']],298);
  const mount=cy-32;
  stroke(c,[100,20,230,20],ink,4);
  for(let j=102;j<230;j+=13)stroke(c,[j,18,j+8,10],dim);
  // Spring and damper are in parallel.
  const spring=[145,21,145,26];
  for(let k=0;k<12;k++)spring.push(145+(k%2?11:-11),26+(mount-31)*(k+.5)/12);
  stroke(c,[...spring,145,mount-5,145,mount],ink,2.4);
  const joint=23+(mount-23)*.53;
  stroke(c,[185,21,185,joint],ink,2.4);
  stroke(c,[178,joint,192,joint],ink,3);
  stroke(c,[174,joint-8,174,joint+9,196,joint+9,196,joint-8],ink,2);
  stroke(c,[185,joint+9,185,mount],ink,2.4);
  stroke(c,[145,mount,185,mount],ink,3.2);
  const metal=c.createRadialGradient(x-9,cy-11,4,x,cy,34);
  metal.addColorStop(0,'#fbfffb');metal.addColorStop(.62,'#a4c0bf');metal.addColorStop(1,'#49666b');
  circle(c,x,cy,33,'#202d31');circle(c,x,cy,31.5,metal);
  circle(c,x,cy,22,'#96afac');circle(c,x,cy,20,'#dceae6');
  circle(c,x,cy,5,'#517679');
  stroke(c,[201,cy,228,cy],aqua,2);
  stroke(c,[228,165,228,cy],aqua,3);
  circle(c,228,cy,4,aqua);
  arrow(c,267,cy,0,-force*2900,hot,4);
}
export function drawControl(canvas,name){
  const c=canvas.getContext('2d',{alpha:false});
  const draw=name==='sloshing'?cart:cylinder;
  return state=>{
    c.setTransform(canvas.width/320,0,0,canvas.height/320,0,0);
    c.fillStyle='#171917';c.fillRect(0,0,320,320);
    c.lineCap='round';c.lineJoin='round';
    draw(c,state);
  };
}
