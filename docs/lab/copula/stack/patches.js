// A display-only crop of the three exposures at a measured height decision.
// Center all crops on the *same observed pair* in the overhead image. The
// two side views are not recentered or registered using simulator poses.
export function tagCrops(eye,i,top,sides){
  if(!top||sides?.count!==top.count||!eye.xy[i])return;
  const [width,height,ppm,y0]=eye.lens;
  const [u,v]=eye.pattern[i];
  const [x,y]=eye.xy[i],r=eye.rot[i];
  const cx=width/2+ppm*(x+u*r[0]-v*r[3]);
  const cy=height/2+ppm*(y+u*r[3]+v*r[0]-y0);
  const w=116,h=82,left=Math.round(cx-w/2),bottom=Math.round(cy-h/2);
  if(left<0||bottom<0||left+w>width||bottom+h>height)return;
  function crop(src){
    const crop=new Uint8ClampedArray(w*h*4);
    for(let k=0;k<h;k++){
      const n=((bottom+k)*width+left)*4;
      crop.set(src.subarray(n,n+w*4),(h-k-1)*w*4);
    }
    return crop;
  }
  return {w,h,left:crop(sides.left),top:crop(top.top),right:crop(sides.right)};
}

export function showCrops(container,height,el,t){
  const {crops,shifts}=height;
  if(!crops)return;
  const strip=el('div','stack-strip');
  for(const [which,label,sign] of [['left',t('Left','左视'),-1],['top',t('Overhead','顶视'),0],['right',t('Right','右视'),1]]){
    const cell=el('figure'),canvas=el('canvas');
    canvas.width=crops.w;canvas.height=crops.h;
    canvas.getContext('2d').putImageData(new ImageData(crops[which],crops.w,crops.h),0,0);
    const panel=el('div');panel.append(canvas);
    const measurement=shifts.find(([k])=>k===sign)?.[1].find(point=>point.i===height.i);
    const delta=measurement?.dx??null;
    const dx=!sign?'0':delta==null?'—':(delta>=0?'+':'')+delta.toFixed(2);
    cell.append(el('strong','',label),panel,el('figcaption','',dx+' mm'));
    strip.append(cell);
  }
  container.append(strip,el('p','',t(
    'The dashed line marks the overhead tag midpoint. The numbers give the horizontal shift of the measured center (top minus side). A 6 mm shift implies a 10 mm rise.',
    '虚线对准顶视标记的中点。三幅图采用相同像素范围，下方为字母中心的水平偏移（顶视减斜视）。偏移 6 毫米对应升高 10 毫米。')));
}
