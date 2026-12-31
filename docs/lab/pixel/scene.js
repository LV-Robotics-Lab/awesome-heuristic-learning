// This camera never enters the controller. The policy receives a separate
// 96 x 96 frame produced by the WASM rasterizer before these overlays.
const contour=[[-60,0],[60,0],[60,30],[15,30],[15,120],[-15,120],[-15,30],[-60,30]];
const shape=new Path2D();
for(const [i,[x,y]] of contour.entries())if(i)shape.lineTo(x,y);else shape.moveTo(x,y);
shape.closePath();

function at(c,p,fn) {
  c.save();c.translate(p[0],p[1]);c.rotate(p[2]);fn();c.restore();
}
function dot(c,x,y,r,fill,border,w=2){
  c.beginPath();c.arc(x,y,r,0,2*Math.PI);
  if(fill){c.fillStyle=fill;c.fill()}
  if(border){c.lineWidth=w;c.strokeStyle=border;c.stroke()}
}

function board(c) {
  c.fillStyle='#f8f6ee';c.fillRect(0,0,512,512);
  c.fillStyle='#393e4618';
  for(let x=32;x<512;x+=32)for(let y=32;y<512;y+=32)c.fillRect(x-1,y-1,2,2);
  at(c,[256,256,Math.PI/4],()=>{
    c.fillStyle='#aae7bf';c.fill(shape);
    c.save();c.clip(shape);c.strokeStyle='#85d7a4';c.lineWidth=3;
    c.beginPath();
    for(let y=-130;y<250;y+=10){c.moveTo(-70,y);c.lineTo(70,y+80)}
    c.stroke();c.restore();c.strokeStyle='#239060';c.lineWidth=2.5;c.stroke(shape);
  });
}

function block(c,q) {
  at(c,q.slice(4,7),()=>{
    c.shadowColor='#0a16312e';c.shadowBlur=9;c.shadowOffsetY=6;
    const paint=c.createLinearGradient(-40,-20,15,120);
    paint.addColorStop(0,'#56687f');paint.addColorStop(1,'#283846');
    c.fillStyle=paint;c.fill(shape);c.shadowColor='transparent';
    c.strokeStyle='#1e2c38';c.lineWidth=2;c.stroke(shape);
    c.beginPath();c.moveTo(-56,3);c.lineTo(56,3);
    c.strokeStyle='#dbe8ee6b';c.lineWidth=1.5;c.stroke();
    dot(c,0,45,3,'#a6b4c3');
  });
}

function plan(c,s) {
  const chunk=s.chunk||s.proposed;
  if(!chunk)return;
  const start=Math.max(0,s.issued-s.camera);
  const points=[s.physical.slice(0,2),...chunk.slice(start,8)];
  c.lineWidth=2;c.strokeStyle='#245bb7';c.setLineDash([4,5]);
  c.beginPath();
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.stroke();c.setLineDash([]);
  for(const [x,y] of points.slice(1))dot(c,x,y,3.6,'#3b79dc','#f7fbff',1.4);
}

export function scene(canvas) {
  const c=canvas.getContext('2d',{alpha:false});
  c.scale(canvas.width/512,canvas.height/512);
  c.lineCap=c.lineJoin='round';
  const texture=document.createElement('canvas');
  texture.width=canvas.width;texture.height=canvas.height;
  const bg=texture.getContext('2d');
  bg.scale(texture.width/512,texture.height/512);board(bg);
  return s=>{
    c.drawImage(texture,0,0,512,512);
    const q=s.physical;
    if(s.trail.length>1){
      c.beginPath();
      s.trail.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
      c.lineWidth=4.5;c.strokeStyle='#4186e745';c.stroke();
    }
    block(c,q);
    if(s.pose)at(c,s.pose,()=>{
      c.lineWidth=2.8;c.strokeStyle='#ff753b';c.setLineDash([7,5]);c.stroke(shape);
    });
    plan(c,s);
    const [x,y]=q;
    c.shadowColor='#003f8b44';c.shadowBlur=8;c.shadowOffsetY=4;
    dot(c,x,y,15,'#1854bf',null);
    c.shadowColor='transparent';
    dot(c,x,y,11.5,'#437eec','#83b4ff');
    dot(c,x,y,3,'#fff');
    if(s.target){
      const [a,b]=s.target;
      dot(c,a,b,8,null,'#fff',4);dot(c,a,b,8,null,'#d94716',2.75);
      c.strokeStyle='#cc3a11';c.lineWidth=2;c.beginPath();
      c.moveTo(a-4,b);c.lineTo(a+4,b);c.moveTo(a,b-4);c.lineTo(a,b+4);c.stroke();
    }
    c.lineWidth=5;c.strokeStyle='#abb3ad';c.strokeRect(5,5,501,501);
    c.lineWidth=1;c.strokeStyle='#f2f0eb';c.strokeRect(8,8,495,495);
  };
}

export function raster(canvas) {
  const c=canvas.getContext('2d',{alpha:false});
  const image=c.createImageData(96,96);
  let last;
  return bytes=>{
    if(!bytes||bytes===last)return;
    last=bytes;
    const rgb=bytes.length===96*96*3;
    const a=image.data;
    for(let i=0;i<96*96;i++){
      const p=i*4;
      a[p]=rgb?bytes[i*3]:bytes[i];
      a[p+1]=rgb?bytes[i*3+1]:bytes[i];
      a[p+2]=rgb?bytes[i*3+2]:bytes[i];
      a[p+3]=255;
    }
    c.putImageData(image,0,0);
  };
}
