const planes=new WeakMap();
export function pixels(image,mask=false){
  if(planes.has(image))return planes.get(image);
  const [w,h,data]=image,bytes=atob(data),canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d'),img=c.createImageData(w,h);
  for(let i=0;i<bytes.length;i++){
    const point=bytes.charCodeAt(i),color=mask?(point?26:255):point;
    img.data.fill(color,i*4,i*4+3);img.data[i*4+3]=255;
  }
  c.putImageData(img,0,0);planes.set(image,canvas);
  return canvas;
}

export function formula(canvas,e,selected){
  const source=pixels(e.image,e.kind!=='input'),w=source.width,h=source.height;
  const r=Math.min(4,Math.max(1,Math.ceil(1200/w)));
  canvas.width=w*r;canvas.height=h*r;
  const g=canvas.getContext('2d');
  g.scale(r,r);g.imageSmoothingEnabled=false;g.drawImage(source,0,0);
  function box([x,y,a,b],hot=false){
    g.strokeStyle=hot?'#e7450b':'#168678a0';
    g.fillStyle=hot?'#ff611929':'#64cca015';
    g.lineWidth=Math.max(.65,w/600)*(hot?2:1);
    g.fillRect(x-1,y-1,a+2,b+2);g.strokeRect(x-1,y-1,a+2,b+2);
  }
  if(e.kind==='components')e.boxes.forEach(b=>box(b));
  if(e.kind==='feature')box(e.box,true);
  if(e.kind==='symbols')e.symbols.forEach(a=>box(a.box));
  if(e.kind==='region')e.boxes.forEach(b=>box(b,true));
  if(selected)box(selected.box,true);
}

// Display the two blocks of the recorded 513-vector. Each block has its own scale.
export function features(canvas,e){
  const g=canvas.getContext('2d');
  g.imageSmoothingEnabled=false;g.drawImage(pixels(e.tile),0,0,84,84);
  const peaks=[Math.max(...e.vector.slice(0,392)),Math.max(...e.vector.slice(392))];
  for(let k=0;k<9;k++){
    const n=k===8?11:7,step=84/n,start=k===8?392:k;
    for(let i=0;i<n*n;i++){
      const x=102+k*94+(i%n)*step,y=Math.floor(i/n)*step;
      const val=e.vector[start+i*(k===8?1:8)]/(peaks[+(k===8)]||1);
      g.fillStyle=k===8?'rgba(255,148,85,'+val+')':'rgba(137,232,209,'+val+')';
      g.fillRect(x,y,step-.7,step-.7);
    }
  }
}
