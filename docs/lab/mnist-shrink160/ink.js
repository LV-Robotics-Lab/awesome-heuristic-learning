// Same drawing and centering convention as the released demo.
export function ink(pad,onStroke,onImage){
  const ctx=pad.getContext('2d',{willReadFrequently:true});
  const n=pad.width;
  let pointer,paths=[];
  function point(e){
    const b=pad.getBoundingClientRect();
    return [(e.clientX-b.left)*n/b.width,(e.clientY-b.top)*n/b.height];
  }
  function render(){
    ctx.clearRect(0,0,n,n);ctx.strokeStyle='white';ctx.lineJoin=ctx.lineCap='round';ctx.lineWidth=42;
    for(const line of paths)ctx.stroke(line);
  }
  pad.onpointerdown=e=>{
    if(pointer!=null||e.button!==0)return;
    pointer=e.pointerId;pad.setPointerCapture(pointer);onStroke();
    const line=new Path2D(),[x,y]=point(e);
    line.moveTo(x,y);line.lineTo(x+.1,y);paths.push(line);render();
  };
  pad.onpointermove=e=>{
    if(e.pointerId!==pointer)return;
    paths.at(-1).lineTo(...point(e));render();
  };
  pad.onlostpointercapture=e=>{
    if(e.pointerId!==pointer)return;
    pointer=null;
    const rgba=ctx.getImageData(0,0,n,n).data;
    let x0=n,y0=n,x1=-1,y1=-1,weight=0,sx=0,sy=0;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const a=rgba[4*(y*n+x)+3];
      if(!a)continue;
      x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
      weight+=a;sx+=(x+.5)*a;sy+=(y+.5)*a;
    }
    if(!weight)return;
    const w=x1-x0+1,h=y1-y0+1,k=20/Math.max(w,h);
    const left=Math.max(0,Math.min(28-w*k,14-(sx/weight-x0)*k));
    const top=Math.max(0,Math.min(28-h*k,14-(sy/weight-y0)*k));
    const tile=document.createElement('canvas');tile.width=tile.height=28;
    const g=tile.getContext('2d');
    g.fillRect(0,0,28,28);g.imageSmoothingQuality='high';
    g.drawImage(pad,x0,y0,w,h,left,top,w*k,h*k);
    const pixels=g.getImageData(0,0,28,28).data;
    onImage(Uint8Array.from({length:784},(_,i)=>pixels[i*4]));
  };
  return ()=>{paths=[];pointer=null;render()};
}
