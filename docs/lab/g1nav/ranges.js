// The display copy has integer millimetres. The controller sees the unrounded
// scan. Follow hl_clean/sensors.py for projection, including axial camera z.
export function point(scan,kind,k){
  const a=scan[kind],row=Math.floor(k/a.w),col=k%a.w,d=a.mm[k]/1000;
  if(!d)return null;
  let x,y,z;
  if(kind==='depth'){
    const f=a.w/(2*Math.tan(44*Math.PI/180));
    x=d;y=d*((a.w-1)*.5-col)/f;z=d*((a.h-1)*.5-row)/f;
  }else{
    const az=2*Math.PI*col/a.w-Math.PI,el=(-48+88*row/(a.h-1))*Math.PI/180;
    x=d*Math.cos(az)*Math.cos(el);y=d*Math.sin(az)*Math.cos(el);z=d*Math.sin(el);
  }
  const {rot:r,origin:o}=scan;
  return [o[0]+r[0]*x+r[1]*y+r[2]*z,o[1]+r[3]*x+r[4]*y+r[5]*z,o[2]+r[6]*x+r[7]*y+r[8]*z];
}

export function rangeImage(canvas,kind,scan){
  const a=scan?.[kind],ctx=canvas.getContext('2d');
  if(!a){ctx.clearRect(0,0,canvas.width,canvas.height);return}
  const {w,h,mm}=a,im=ctx.createImageData(w,h);
  for(let i=0;i<mm.length;i++){
    const j=kind==='depth'?i:h*w-1-i;
    const d=mm[i];
    const q=Math.sqrt(Math.max(0,1-Math.min(d/8000,1)));
    const tone=d?Math.pow(q,4.5):0;
    const c=kind==='depth'?[17+138*tone,41+203*tone,56+199*tone]:[44+208*tone,32+149*tone,30+68*tone];
    im.data.set(d?[...c,255]:[11,19,21,255],4*j);
  }
  canvas.width=w;canvas.height=h;ctx.putImageData(im,0,0);
}

export function sample(canvas,event,kind,scan){
  const a=scan?.[kind];
  if(!a)return;
  const rect=canvas.getBoundingClientRect(),cell=(v,n)=>Math.max(0,Math.min(n-1,Math.floor(v*n)));
  let col=cell((event.clientX-rect.left)/rect.width,a.w),row=cell((event.clientY-rect.top)/rect.height,a.h);
  if(kind==='lidar'){col=a.w-1-col;row=a.h-1-row}
  const k=row*a.w+col;
  return {row,col,mm:a.mm[k],xyz:point(scan,kind,k)};
}
