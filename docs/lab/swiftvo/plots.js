const mint='#94f5cb',orange='#ffab6e',ink='#101813';
function line(c,x,y,u,v){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function arrow(c,x,y,u,v,color,emphasis=false){
  const a=Math.atan2(v-y,u-x),length=Math.hypot(u-x,v-y);
  c.lineCap='round';c.lineJoin='round';
  for(const b of [true,false]){
    c.strokeStyle=b?'#0b1916c0':color;c.lineWidth=(b?2.35:1.15)+(emphasis?.85:0);
    c.beginPath();
    if(length<1)c.arc(x,y,.7,0,2*Math.PI);
    else{
      c.moveTo(x,y);c.lineTo(u,v);
      const width=Math.max(1.7,Math.min(3.5,length/3));
      for(const j of [-1,1]){
        c.moveTo(u,v);c.lineTo(u-width*Math.cos(a+j*.51),v-width*Math.sin(a+j*.51));
      }
    }
    c.stroke();
  }
}
export function selection(frame,choice){
  let lag=choice;
  if(lag==null)lag=frame?.e?.kind==='pair'?frame.e.lag:frame?.grid?0:
    frame?.pairs?.[12]?12:frame?.pairs?.[4]?4:frame?.pairs?.[1]?1:0;
  const measured=lag===0?frame?.grid:frame?.pairs?.[lag];
  const delay=lag||1,previous=Math.max(0,(frame?.frame??0)-delay);
  return {lag,delay,previous,measured,cols:lag?8:30,rows:lag?4:18,
    sx:lag?56:16,sy:lag?72:16,left:lag?32:16,offset:frame?.offset};
}
export function indexOf(x,y,m){
  const clamp=(a,n)=>Math.max(0,Math.min(n-1,Math.floor(a)));
  return clamp((x-m.left)/m.sx,m.cols)+m.cols*clamp(y/m.sy,m.rows);
}
export function cell(m,i){
  const {lag,cols,sx,sy,left,measured,offset}=m;
  const x=left+(i%cols+.5)*sx,y=(Math.floor(i/cols)+.5)*sy;
  if(!measured)return {x,y,i};
  const shift=measured.peak[i],v=lag?0:offset[Math.floor(x/64)];
  const step=lag?4:1;
  // P is the older image and T is current. The voting code samples at
  // i+ceil(j/2) and i-floor(j/2), with opposite vertical offsets.
  const px=x+Math.ceil(shift/2)*step,py=y+v;
  const tx=x-Math.floor(shift/2)*step,ty=y-v;
  return {x,y,i,px,py,tx,ty,dx:-512*measured.horizontal[i],dy:-2*v,
    j:shift,weight:measured.weights[i],fit:lag?null:measured.adjusted[i]};
}
export function reader(data){
  const buffers=new Map();
  return k=>{
    if(buffers.has(k))return buffers.get(k);
    const img=document.createElement('canvas');img.width=512;img.height=288;
    const c=img.getContext('2d'),rgba=c.createImageData(512,288);
    for(let i=0,j=k*512*288*3;i<rgba.data.length;i+=4){
      rgba.data[i]=data[j++];rgba.data[i+1]=data[j++];rgba.data[i+2]=data[j++];rgba.data[i+3]=255;
    }
    c.putImageData(rgba,0,0);buffers.set(k,img);
    if(buffers.size>5)buffers.delete(buffers.keys().next().value);
    return img;
  };
}
export function camera(canvas,image,m,chosen,older){
  const c=canvas.getContext('2d');
  c.setTransform(2,0,0,2,0,0);c.drawImage(image,0,0);
  if(!m.measured)return;
  const peak=Math.max(1e-9,...m.measured.weights);
  c.fillStyle='rgb(6 18 16 / .15)';c.fillRect(0,0,512,288);
  for(let y=0;y<m.rows;y+=m.lag?1:2){
    for(let x=0;x<m.cols;x+=m.lag?1:2){
      const i=y*m.cols+x;
      if(chosen.i===i)continue;
      const p=cell(m,i);
      c.globalAlpha=.53+.47*Math.sqrt(p.weight/peak);
      arrow(c,p.x-p.dx/2,p.y-p.dy/2,p.x+p.dx/2,p.y+p.dy/2,mint);
    }
  }
  c.globalAlpha=1;
  const p=chosen,x=older?p.px:p.tx,y=older?p.py:p.ty;
  c.strokeStyle=ink;c.lineWidth=3;c.strokeRect(x-m.sx/2,y-m.sy/2,m.sx,m.sy);
  c.strokeStyle=orange;c.lineWidth=1.4;c.strokeRect(x-m.sx/2,y-m.sy/2,m.sx,m.sy);
  arrow(c,p.x-p.dx/2,p.y-p.dy/2,p.x+p.dx/2,p.y+p.dy/2,orange,true);
}
export function patches(canvas,oldImage,newImage,m,p){
  const c=canvas.getContext('2d');
  c.clearRect(0,0,canvas.width,canvas.height);
  if(!m.measured)return;
  c.imageSmoothingEnabled=false;
  const z=92/Math.max(m.sx,m.sy),w=m.sx*z,h=m.sy*z;
  for(const [k,img,cx,cy]of [[0,oldImage,p.px,p.py],[1,newImage,p.tx,p.ty]]){
    c.drawImage(img,cx-m.sx/2,cy-m.sy/2,m.sx,m.sy,k*98+(92-w)/2,(92-h)/2,w,h);
  }
}
export function trajectory(canvas,poses,color){
  const c=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
  c.clearRect(0,0,W,H);c.fillStyle=ink;c.fillRect(0,0,W,H);
  for(let i=1;i<7;i++){
    c.strokeStyle='#24382b';c.lineWidth=1;line(c,i*W/7,0,i*W/7,H);line(c,0,i*H/7,W,i*H/7);
  }
  if(!poses.length)return;
  const X=poses.map(a=>a[0]),Z=poses.map(a=>a[1]);
  const x0=Math.min(...X),z0=Math.min(...Z),dx=Math.max(...X)-x0,dz=Math.max(...Z)-z0;
  const scale=Math.min((W-106)/Math.max(dx,1e-8),(H-106)/Math.max(dz,1e-8));
  const point=([x,z])=>[W/2+(x-x0-dx/2)*scale,H/2-(z-z0-dz/2)*scale];
  c.beginPath();
  for(const pose of poses)c.lineTo(...point(pose));
  c.lineJoin='round';c.lineWidth=5;c.strokeStyle=color;c.stroke();
  const [a,b]=point(poses[0]);
  c.beginPath();c.arc(a,b,8,0,Math.PI*2);c.fillStyle='#eef7f0';c.fill();
  const end=poses.at(-1),[x,z]=point(end);
  c.beginPath();c.arc(x,z,7,0,Math.PI*2);c.fillStyle=color;c.fill();
  c.save();c.translate(x,z);c.rotate(end[2]);c.beginPath();
  c.moveTo(0,-38);c.lineTo(-11,-12);c.lineTo(0,-17);c.lineTo(11,-12);c.closePath();c.fill();c.restore();
  c.fillStyle='#b0bcb4';c.font='20px monospace';c.fillText('↑ Z',12,26);c.fillText('X →',W-59,H-14);
}
