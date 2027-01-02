export function graphic(canvas,pixels,centered=false){
  const g=canvas.getContext('2d');
  canvas.width=canvas.height=280;
  g.fillStyle='#0b100e';g.fillRect(0,0,280,280);
  if(!pixels)return;
  let x=0,y=0,m=0;
  for(let k=0;k<784;k++){
    const u=k%28,v=Math.floor(k/28),a=pixels[k];
    if(a){
      g.fillStyle='rgba(247,248,237,'+a/255+')';g.fillRect(10*u,10*v,10,10);
      x+=u*a;y+=v*a;m+=a;
    }
  }
  if(!m||!centered)return;
  const px=5+10*x/m,py=5+10*y/m;
  g.lineWidth=2;g.strokeStyle='#72dcbdb0';g.setLineDash([7,6]);
  g.beginPath();g.moveTo(145,0);g.lineTo(145,280);g.moveTo(0,145);g.lineTo(280,145);g.stroke();g.setLineDash([]);
  g.lineWidth=3;g.strokeStyle='#0b100e';g.fillStyle='#ff7442';g.beginPath();g.arc(px,py,8,0,2*Math.PI);g.fill();g.stroke();
  return [x/m,y/m];
}
export function sketch(canvas,start,finish){
  const ink=document.createElement('canvas');
  ink.width=ink.height=28;
  const g=ink.getContext('2d',{willReadFrequently:true});
  g.strokeStyle='#fff';g.lineWidth=2.3;g.lineCap='round';
  let active=false,pen=null,last,data;
  function line(ev){
    const bounds=canvas.getBoundingClientRect();
    const x=(ev.clientX-bounds.left)*28/bounds.width,y=(ev.clientY-bounds.top)*28/bounds.height;
    g.beginPath();g.moveTo(...(last||[x+.001,y]));g.lineTo(x,y);g.stroke();last=[x,y];
    const rgba=g.getImageData(0,0,28,28).data;
    data=Uint8Array.from({length:784},(_,i)=>rgba[4*i+3]);
    graphic(canvas,data);
  }
  function clear(){active=true;g.clearRect(0,0,28,28);start();graphic(canvas)}
  canvas.onpointerdown=e=>{
    if(pen!==null||e.button!==0)return;
    if(!active)clear();else start();
    canvas.setPointerCapture(e.pointerId);pen=e.pointerId;last=null;line(e);
  };
  canvas.onpointermove=e=>{if(pen===e.pointerId)line(e)};
  canvas.onlostpointercapture=e=>{
    if(pen!==e.pointerId)return;pen=null;
    if(data?.some(n=>n))finish(data);
  };
  return {clear,stop(){active=false;pen=null}};
}
