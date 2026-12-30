// One color for each concentration. Keep this scale fixed through both
// simulations. The target concentration (0.25) is pale mint.
const stops=[
  [0, 9,42,62], [.10, 12,90,121], [.20, 51,164,170], [.25, 180,229,195],
  [.32, 253,205,112], [.55, 245,125,51], [1, 205,52,19]
];
const palette=new Uint8ClampedArray(1024*4);
for(let i=0;i<1024;i++){
  const x=i/1023,k=stops.slice(1).findIndex(s=>s[0]>=x),a=stops[k],b=stops[k+1];
  for(let j=0;j<3;j++)palette[i*4+j]=a[1+j]+(b[1+j]-a[1+j])*(x-a[0])/(b[0]-a[0]);
  palette[i*4+3]=255;
}
export const scale='linear-gradient(to right,'+stops.map(([x,r,g,b])=>'rgb('+r+','+g+','+b+') '+100*x+'%').join(',')+')';

export function tank(canvas){
  const ctx=canvas.getContext('2d',{alpha:false});
  const buffer=document.createElement('canvas');
  buffer.width=buffer.height=100;
  const pixels=buffer.getContext('2d',{alpha:false});
  const field=pixels.createImageData(100,100);
  // Active edges have moving tick marks and a fixed direction arrow. Their
  // motion indicates the signed wall velocity, not individual dye particles.
  function wall(edge,action,time){
    const moving=action===(edge%2)+1;
    ctx.save();
    ctx.translate(150,150);
    ctx.rotate(edge*Math.PI*.5);
    if(edge%2)ctx.scale(-1,1);
    ctx.fillStyle=moving?'#dfede0':'#474f4b';
    ctx.beginPath();ctx.roundRect(-129,-148,258,16,3);ctx.fill();
    if(moving){
      ctx.save();
      ctx.beginPath();ctx.rect(-127,-148,254,16);ctx.clip();
      for(let x=-149+(time*50)%20;x<130;x+=20){
        if(x>-37&&x<32)continue;
        ctx.fillStyle='#7f958a';ctx.fillRect(x,-145,2,10);
      }
      ctx.restore();
      ctx.strokeStyle='#17231f';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(-25,-140);ctx.lineTo(23,-140);
      ctx.moveTo(16,-145);ctx.lineTo(24,-140);ctx.lineTo(16,-135);ctx.stroke();
    }
    ctx.restore();
  }
  return ({dye,action},time)=>{
    const dst=field.data;
    for(let i=0;i<dye.length;i++){
      const k=4*Math.min(1023,Math.max(0,Math.round(1023*dye[i]))),a=i*4;
      dst[a]=palette[k];dst[a+1]=palette[k+1];dst[a+2]=palette[k+2];dst[a+3]=255;
    }
    pixels.putImageData(field,0,0);
    ctx.setTransform(canvas.width/300,0,0,canvas.height/300,0,0);
    ctx.fillStyle='#171917';ctx.fillRect(0,0,300,300);
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality='low';
    ctx.drawImage(buffer,0,0,100,100,21,21,258,258);
    for(let i=0;i<4;i++)wall(i,action,time);
  };
}
