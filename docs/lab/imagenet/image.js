import {invoke} from '../calls.js';

// Match the center crop and Pillow's separable BILINEAR resize. Each pass
// rounds channels to bytes before the next pass. Coordinates are pixel edges.
function axis(n,target,start,end){
  const left=Math.fround(start),right=Math.fround(end);
  const ratio=Math.fround(right-left)/target;
  const width=Math.max(1,ratio);
  return Array.from({length:target},(_,j)=>{
    const center=left+(j+.5)*ratio;
    const lo=Math.max(0,Math.floor(center-width+.5));
    const hi=Math.min(n,Math.floor(center+width+.5));
    const coeff=Array.from({length:hi-lo},(_,k)=>Math.max(0,1-Math.abs(lo+k+.5-center)/width));
    const sum=coeff.reduce((a,b)=>a+b,0);
    return {lo,weights:Int32Array.from(coeff,x=>Math.floor(x/sum*4194304+.5))};
  });
}
function pass(source,dest,rows,dst,taps,sourceStep,targetStep,sourceLine,targetLine){
  for(let i=0;i<rows;++i){
    for(let j=0;j<dst;++j){
      const {lo,weights}=taps[j];
      const from=i*sourceLine+lo*sourceStep,to=i*targetLine+j*targetStep;
      let r=2097152,g=r,b=r;
      for(let k=0;k<weights.length;++k){
        const w=weights[k],p=from+k*sourceStep;
        r+=source[p]*w;g+=source[p+1]*w;b+=source[p+2]*w;
      }
      dest[to]=r>>22;dest[to+1]=g>>22;dest[to+2]=b>>22;
    }
  }
}
export function rectangle(src,w,h){
  if(w<=0||h<=0||src.length!==w*h*3)throw Error('Invalid RGB image');
  const short=Math.min(w,h);
  const units=Math.min(9,Math.floor(6*Math.max(w,h)/short));
  const long=short*units/6;
  const dx=w>=h?long:short,dy=w>=h?short:long;
  let x=(w-dx)/2,y=(h-dy)/2;
  if(units===6){x=Math.trunc(x);y=Math.trunc(y)}
  const width=w>=h?80*units:480,height=w>=h?480:80*units;
  const tmp=new Uint8Array(width*h*3),data=new Uint8Array(width*height*3);
  const horizontal=invoke('axis',()=>axis(w,width,x,x+dx));
  invoke('pass',()=>pass(src,tmp,h,width,horizontal,3,3,w*3,width*3));
  const vertical=invoke('axis',()=>axis(h,height,y,y+dy));
  invoke('pass',()=>pass(tmp,data,width,height,vertical,width*3,width*3,3,3));
  return {width,height,data};
}
export async function digest(bytes){
  const result=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(result),v=>v.toString(16).padStart(2,'0')).join('');
}
export async function decode(jpeg){
  const bitmap=await createImageBitmap(new Blob([jpeg]),{
    colorSpaceConversion:'none',premultiplyAlpha:'none',imageOrientation:'none'
  });
  const {width:w,height:h}=bitmap;
  if(!w||!h||w>8192||h>8192||w*h>18000000){
    bitmap.close();
    throw Error('Image dimensions are too large');
  }
  const ctx=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true});
  ctx.drawImage(bitmap,0,0);
  bitmap.close();
  const rgba=ctx.getImageData(0,0,w,h).data;
  const rgb=new Uint8Array(w*h*3);
  for(let j=0,i=0;j<rgba.length;j+=4){
    rgb[i++]=rgba[j];rgb[i++]=rgba[j+1];rgb[i++]=rgba[j+2];
  }
  return {rgb,width:w,height:h};
}
