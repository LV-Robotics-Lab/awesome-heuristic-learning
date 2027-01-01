// Only the sensor samples captured by C++ are painted in this pane.
// World geometry for the main camera does not enter these projections.
const tau=2*Math.PI;
const pad=(n,j=2)=>Number.isFinite(n)?n.toFixed(j):'—';
const dark='#0b2028';
const rgb=new Uint8ClampedArray(3*256);
for(let i=0;i<256;i++){
  const t=i/255;
  rgb[3*i]=14+220*Math.pow(1-t,2.8);
  rgb[3*i+1]=43+181*(1-t);
  rgb[3*i+2]=56+150*Math.sin(.6+2.45*t);
}
function depth(ctx,c,w,h,t,large){
  const {raw:a,scan,state:f}=c.sensor;
  const im=ctx.createImageData(160,90);
  const radius=c.explore?7:20;
  let near=Infinity,n=0;
  for(let i=0;i<14400;i++){
    const j=i*3;
    const d=c.explore?Math.hypot(a[j]-f[0],a[j+1]-f[1],a[j+2]-f[2]):a[i];
    const k=3*Math.round(255*Math.sqrt(Math.min(1,Math.max(0,d/radius))));
    if(!c.explore||scan[i]){
      n++;near=Math.min(near,d);
      for(let m=0;m<3;m++)im.data[4*i+m]=rgb[k+m];
    }else im.data[4*i+2]=20;
    im.data[4*i+3]=255;
  }
  const tmp=document.createElement('canvas');
  tmp.width=160;tmp.height=90;tmp.getContext('2d').putImageData(im,0,0);
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(tmp,0,0,w,h);
  ctx.fillStyle='#ff6425';
  const reads=c.highlighted;
  for(let i=0;i<reads.length;i+=2)ctx.fillRect(reads[i]*w/160,reads[i+1]*h/90,Math.ceil(w/160),Math.max(1.3,Math.ceil(h/90)));
  const label=reads.length?reads.length/2+t(' samples',' 个采样点'):t('Depth','深度')+' · 160×90';
  const nearText=Number.isFinite(near)?pad(near)+' m':'—';
  return [label,(c.sensor.background?t('Before moving columns','叠加移动柱前'):
    c.explore?t('Ray distance · 7 m limit','沿射线测距 · 量程 7 m'):t('Optical depth · 20 m limit','光轴深度 · 量程 20 m'))+' · '+
    t('Closest ','最近 ')+nearText+(reads.length?' · '+t('Orange marks sampled pixels','橙色为程序采样的像素'):'')];
}
function pursuit(ctx,c,w,h,t){
  const shot=c.camera;
  if(!shot)return [t('Camera','相机'),t('Waiting for the first projection','等待第一次投影')];
  const [fov,los,u,v]=shot.values;
  const name=!fov?t('Outside view','视野外'):!los?t('Occluded','遮挡'):t('In view','可见');
  ctx.strokeStyle='#88ccb66b';ctx.lineWidth=1.5;
  ctx.beginPath();
  for(let j=1;j<4;j++){
    ctx.moveTo(w*j/4,0);ctx.lineTo(w*j/4,h);
    ctx.moveTo(0,h*j/4);ctx.lineTo(w,h*j/4);
  }
  ctx.stroke();
  if(fov&&Number.isFinite(u)&&Number.isFinite(v)){
    const x=w*u/160,y=h*v/90,r=h*.07;
    ctx.strokeStyle=los?'#ffd46f':'#ff7645';
    ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.lineWidth=h*.022;ctx.stroke();
    ctx.fillStyle=ctx.strokeStyle;
    if(los){ctx.beginPath();ctx.arc(x,y,r*.46,0,tau);ctx.fill()}
    else {ctx.beginPath();ctx.moveTo(x-r,y-r);ctx.lineTo(x+r,y+r);ctx.stroke()}
  }
  const packet=shot.detection;
  const status=!packet?t('Before sampling','尚未采样'):packet[0]?t('Packet sent','已送入延迟队列'):
    packet[1]?t('Packet dropped','随机丢包'):t('No packet','未检出');
  return [name,t('Judge projection','评测器投影')+' · '+(fov?pad(u,1)+', '+pad(v,1)+' px':'—')+' · '+status+
    t(' · Estimate arrives two ticks later',' · 延迟两拍才用于估计')];
}
function lidar(ctx,c,w,h,t){
  const {raw:a,scan:hit,state:f}=c.sensor;
  const cx=w/2,cy=h/2,r=.465*h;
  const k=r/7;
  ctx.strokeStyle='#99cfc942';ctx.lineWidth=1.35;
  for(const q of [2,4,7]){
    ctx.beginPath();ctx.arc(cx,cy,q*k,0,tau);ctx.stroke();
  }
  ctx.beginPath();ctx.moveTo(cx-r,cy);ctx.lineTo(cx+r,cy);ctx.moveTo(cx,cy-r);ctx.lineTo(cx,cy+r);ctx.stroke();
  const size=Math.max(2,r*.016);
  let n=0;
  for(let i=0;i<a.length;i+=3){
    if(c.explore&&!hit[i/3])continue;
    const z=a[i+2]-f[2];
    ctx.fillStyle=Math.abs(z)<.3?'#a5ffdd':'#69c4cf91';
    ctx.fillRect(cx-(a[i+1]-f[1])*k-size*.5,cy-(a[i]-f[0])*k-size*.5,size,size);
    n++;
  }
  const tracks=c.tracks;
  ctx.lineWidth=h*.015;ctx.strokeStyle='#ff9956';
  for(let i=0;i<tracks.length;i+=6){
    const x=cx-(tracks[i+1]-f[1])*k,y=cy-(tracks[i]-f[0])*k;
    ctx.beginPath();ctx.arc(x,y,.4*k,0,tau);ctx.moveTo(x,y);ctx.lineTo(x-.4*k*tracks[i+4],y-.4*k*tracks[i+3]);ctx.stroke();
  }
  const [qx,qy,qz,qw]=f.subarray(3,7);
  const yaw=Math.atan2(2*(qw*qz+qx*qy),1-2*(qy*qy+qz*qz));
  ctx.save();ctx.translate(cx,cy);ctx.rotate(-yaw);
  ctx.fillStyle='#ffd981';ctx.beginPath();ctx.moveTo(0,-.15*r);ctx.lineTo(-.08*r,.08*r);
  ctx.lineTo(0,.05*r);ctx.lineTo(.08*r,.08*r);ctx.closePath();ctx.fill();ctx.restore();
  return [n+t(' returns',' 个回波'),t('Top view · 7 m · +X up · arrow shows heading','俯视 · 半径 7 m · 上方为 +X · 箭头为航向')+
    (tracks.length?' · '+tracks.length/6+t(' motion estimates',' 个运动估计'):'')];
}

export function sensor(panel,t){
  const $=s=>panel.querySelector(s);
  const button=$('.na-screen'),label=$('.na-screen span'),small=$('.na-view');
  const page=$('.na-detail'),large=$('.na-detail canvas'),body=$('.na-detail output'),title=$('.na-detail strong');
  let ref,marks='',show;
  function paint(c,force=false){
    show=c;
    const big=!page.hidden;
    const tok=[c.t,c.sensor?.tick,c.tracks.length,c.highlighted.length,c.camera?.detection?.[0],c.sensor?.background,big].join('/');
    if(!force&&ref===c.v&&tok===marks)return;
    ref=c.v;marks=tok;
    const target=big?large:small;
    const ctx=target.getContext('2d',{alpha:false});
    const w=big?960:256,h=big?540:144;
    if(target.width!==w){target.width=w;target.height=h}
    ctx.fillStyle=dark;ctx.fillRect(0,0,w,h);
    const first=t('Awaiting scan','等待扫描');
    const fn=c.tracking?pursuit:c.explore?c.cfg.policy>=2?depth:lidar:c.cfg.policy%2?depth:lidar;
    const [head,note]=c.tracking||c.sensor?.raw.length?fn(ctx,c,w,h,t,big):[first,first];
    label.textContent=head;button.title=t('Inspect this sample','放大当前观测');
    title.textContent=head+' · '+pad(.02*((c.tracking?c.camera:c.sensor)?.tick??0),2)+' s';body.textContent=note;
  }
  function open(flag){
    page.hidden=!flag;button.setAttribute('aria-expanded',String(flag));
    if(show)paint(show,true);
  }
  return {paint,open};
}
