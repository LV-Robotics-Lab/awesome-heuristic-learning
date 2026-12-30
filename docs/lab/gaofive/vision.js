// Flat, orthographic sensor. Geometry enters the rasterizer only. The policy
// below sees a 600 x 400 RGB array, with no geom IDs, object poses or labels.
const round=x=>Math.abs(x%1)===.5?2*Math.round(x/2):Math.round(x);
const W=600,H=400;
function using(fn){
  const hold=[];
  try{return fn(object=>{hold.push(object);return object})}
  finally{while(hold.length)hold.pop().delete()}
}
export function sensor(world){
  const {cv,colors,visual:{shapes},data:{gp,gr},offset:[ox,oy]}=world;
  return using(keep=>{
    const im=keep(new cv.Mat(H,W,cv.CV_8UC3,new cv.Scalar(...colors[0])));
    const hull=keep(new cv.Mat()),corners=keep(new cv.Mat(8,1,cv.CV_32SC2));
    const order=[];
    for(let k=1;k<shapes.length;k++){
      const [w,d,h]=shapes[k].size,i=k*9,j=k*3;
      const xy=new Int32Array(16);
      let top=-Infinity;
      for(let n=0;n<8;n++){
        const x=n&4?w:-w,y=n&2?d:-d,z=n&1?h:-h;
        const a=x*gr[i]+y*gr[i+1]+z*gr[i+2]+gp[j];
        const b=x*gr[i+3]+y*gr[i+4]+z*gr[i+5]+gp[j+1];
        top=Math.max(top,x*gr[i+6]+y*gr[i+7]+z*gr[i+8]+gp[j+2]);
        xy[2*n]=round((a*1000+300+ox)*16);
        xy[2*n+1]=round((200-b*1000+oy)*16);
      }
      order.push({k,xy,top});
    }
    for(const {k,xy} of order.sort((a,b)=>a.top-b.top)){
      corners.data32S.set(xy);
      cv.convexHull(corners,hull,false,true);
      cv.fillConvexPoly(im,hull,new cv.Scalar(...colors[k]),cv.LINE_8,4);
    }
    return im.data.slice();
  });
}
export function calibrate(raw){
  const gain=[191,204,215].map((v,i)=>Math.fround(v/raw[i]));
  let x0=W,x1=-1,y0=H,y1=-1;
  for(let y=250;y<320;y++)for(let x=0;x<50;x++){
    const p=(y*W+x)*3,r=raw[p],g=raw[p+1],b=raw[p+2];
    if(r>=94&&r<=128&&g>=120&&g<=160&&b>=135&&b<=179){
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    }
  }
  if(x1<0)throw Error('Home wrist not visible');
  return {gain,dx:25-x0-Math.floor((x1-x0+1)/2),dy:285-y0-Math.floor((y1-y0+1)/2)};
}
export function correct(cv,raw,{gain:[r,g,b],dx,dy}){
  return using(keep=>{
    const image=keep(cv.matFromArray(H,W,cv.CV_8UC3,raw)),warp=keep(new cv.Mat()),out=keep(new cv.Mat());
    const affine=keep(cv.matFromArray(2,3,cv.CV_32FC1,[1,0,dx,0,1,dy]));
    const balance=keep(cv.matFromArray(3,3,cv.CV_32FC1,[r,0,0,0,g,0,0,0,b]));
    cv.warpAffine(image,warp,affine,new cv.Size(W,H));
    cv.transform(warp,out,balance);
    return out.data.slice();
  });
}
export function vivid(cv,pixels){
  return using(keep=>{
    const image=keep(cv.matFromArray(H,W,cv.CV_8UC3,pixels)),hsv=keep(new cv.Mat()),mask=keep(new cv.Mat());
    const lo=keep(new cv.Mat(H,W,cv.CV_8UC3,new cv.Scalar(0,180,150)));
    const hi=keep(new cv.Mat(H,W,cv.CV_8UC3,new cv.Scalar(180,255,255)));
    cv.cvtColor(image,hsv,cv.COLOR_RGB2HSV);
    cv.inRange(hsv,lo,hi,mask);
    return mask.data.slice();
  });
}
export function blobs(cv,mask,unite=false){
  if(unite){
    const points=[];
    for(let j=0;j<mask.length;j++)if(mask[j])points.push(j%W,Math.floor(j/W));
    return [new Int32Array(points)];
  }
  return using(keep=>{
    const mat=keep(cv.matFromArray(H,W,cv.CV_8UC1,mask));
    const parts=keep(new cv.MatVector()),tree=keep(new cv.Mat());
    cv.findContours(mat,parts,tree,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE);
    return Array.from({length:parts.size()},(_,i)=>keep(parts.get(i)).data32S.slice());
  });
}
export function area(cv,b){
  return using(keep=>cv.contourArea(keep(cv.matFromArray(b.length/2,1,cv.CV_32SC2,b))));
}
export function rectangle(cv,b){
  return using(keep=>{
    const {center:{x,y},angle}=cv.minAreaRect(keep(cv.matFromArray(b.length/2,1,cv.CV_32SC2,b)));
    const a=(45-angle-90*Math.floor((45-angle)/90)-45)*Math.PI/180;
    return {x,y,a,angle,c:Math.cos(a),s:Math.sin(a)};
  });
}
export function ink(mask,{x,y,c,s},u,v){
  return mask[round(y-u*s-v*c)*W+round(x+u*c-v*s)]!==0;
}
