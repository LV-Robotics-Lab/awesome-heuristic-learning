// Match the demonstration's stroke raster, scale, alpha sampling and integral
// recentering. These steps never touch a row from the official IDX test set.
const surface=n=>{const el=document.createElement('canvas');el.width=el.height=n;return el};
function center(image){
  let m=0,x=0,y=0;
  image.forEach((a,i)=>{m+=a;x+=a*(i%28);y+=a*(i/28|0)});
  if(!m)return;
  const dx=Math.round(13.5-x/m),dy=Math.round(13.5-y/m);
  const out=new Uint8Array(784);
  image.forEach((a,i)=>{
    const u=i%28+dx,v=(i/28|0)+dy;
    if(u>=0&&v>=0&&u<28&&v<28)out[u+28*v]=a;
  });
  return out;
}
function fit(canvas,x,y,size){
  const tmp=surface(28).getContext('2d'),scale=20/size;
  tmp.imageSmoothingQuality='high';
  tmp.drawImage(canvas,14-x*scale,14-y*scale,canvas.width*scale,canvas.height*scale);
  const alpha=tmp.getImageData(0,0,28,28).data;
  return center(Uint8Array.from({length:784},(_,i)=>alpha[4*i+3]));
}
export function drawing(canvas,change){
  const c=canvas.getContext('2d');
  c.lineCap=c.lineJoin='round';c.lineWidth=48;c.strokeStyle='#fff';
  let paths=[],pointer=null;
  function mark(points){
    c.beginPath();c.moveTo(...points[0]);
    for(const pt of points)c.lineTo(...pt);
    c.stroke();
  }
  function append(e){
    const box=canvas.getBoundingClientRect(),clamp=v=>Math.max(0,Math.min(560,v));
    const x=clamp(560*(e.clientX-box.left)/box.width),y=clamp(560*(e.clientY-box.top)/box.height);
    const path=paths.at(-1);path.push([x,y]);mark(path.slice(-2));
  }
  function finish(){
    pointer=null;
    if(!paths.length){change(null);return}
    let l=560,t=560,r=0,b=0;
    for(const path of paths)for(const [x,y] of path){
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
    }
    change(fit(canvas,(l+r)/2,(t+b)/2,Math.max(r-l,b-t)+48));
  }
  canvas.onpointerdown=e=>{
    if(pointer!==null||e.button!==0)return;
    pointer=e.pointerId;canvas.setPointerCapture(pointer);
    change(null);paths.push([]);append(e);
  };
  canvas.onpointermove=e=>{if(e.pointerId===pointer)append(e)};
  canvas.onpointerup=e=>{if(e.pointerId===pointer){append(e);finish()}};
  canvas.onlostpointercapture=e=>{if(e.pointerId===pointer)finish()};
  function erase(one){
    pointer=null;
    if(one)paths.pop();else paths=[];
    c.clearRect(0,0,560,560);paths.forEach(mark);finish();
  }
  return {erase};
}

// Additional local file adapter. Native 28-square grayscale goes straight in
// with light ink. A pale opaque border selects dark ink. A transparent
// background selects alpha. Other dimensions are fitted before recentering.
export async function openImage(file){
  if(!['image/png','image/jpeg'].includes(file.type)||file.size>5*1024*1024)throw Error('PNG / JPEG · 5 MB');
  const img=await createImageBitmap(file);
  try{
    const native=img.width===28&&img.height===28;
    const scale=Math.min(1,560/Math.max(img.width,img.height));
    const w=Math.max(1,Math.round(scale*img.width)),h=Math.max(1,Math.round(scale*img.height));
    const canvas=surface(w);canvas.height=h;
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,w,h);
    const data=ctx.getImageData(0,0,w,h),rgba=data.data;
    let border=0,light=0,alpha=0;
    for(let i=0;i<w*h;i++){
      if(i>=w&&i<w*(h-1)&&i%w!==0&&i%w!==w-1)continue;
      border++;alpha+=rgba[i*4+3];
      light+=rgba[4*i]+rgba[4*i+1]+rgba[4*i+2];
    }
    const transparent=alpha/border<128,dark=!transparent&&light/(3*border)>127;
    let l=w,r=-1,t=h,b=-1;
    const ink=new Uint8Array(w*h);
    for(let i=0;i<w*h;i++){
      const k=4*i,g=(299*rgba[k]+587*rgba[k+1]+114*rgba[k+2])/1000;
      const a=ink[i]=transparent?rgba[k+3]:Math.round((dark?255-g:g)*rgba[k+3]/255);
      if(a>16){
        const x=i%w,y=i/w|0;
        l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
      }
      rgba[k]=rgba[k+1]=rgba[k+2]=255;rgba[k+3]=a;
    }
    if(r<l&&!native)throw Error('No ink');
    ctx.putImageData(data,0,0);
    const pixels=native?ink:fit(canvas,(l+r+1)/2,(t+b+1)/2,Math.max(r-l,b-t)+1);
    if(!pixels)throw Error('Empty');
    return {pixels,native,dark,transparent};
  }finally{img.close()}
}
