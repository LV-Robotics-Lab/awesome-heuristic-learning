// This panel reads a copy of estimate()'s actual depth. Display guides and
// the observer's physical camera cannot affect any measurement or decision.
const K='JEPA';
const xyz=(a,n=1)=>a.map(v=>v.toFixed(n)).join('  ');
const ft=(a,n=1)=>Number.isFinite(a)?a.toFixed(n):'—';
const SCALE=384/Math.tan(23*Math.PI/180)/540;
const u=x=>512+SCALE*x,v=y=>384-SCALE*y;
function outline(c,rings,q,color,width=4){
  const [x,y,a]=q;
  c.save();c.translate(u(x),v(y));c.scale(SCALE,-SCALE);c.rotate(a);
  c.lineWidth=width/SCALE;c.strokeStyle=color;
  for(const ring of rings){
    c.beginPath();
    for(const [x,y] of ring)c.lineTo(x,y);
    c.closePath();c.stroke();
  }
  c.restore();
}
function arrow(c,mv,color,thickness){
  if(!mv)return;
  const [,x,y,a,b]=mv;
  c.strokeStyle=c.fillStyle=color;c.lineWidth=thickness;
  c.beginPath();c.moveTo(u(x),v(y));c.lineTo(u(a),v(b));c.stroke();
  c.beginPath();c.arc(u(x),v(y),thickness+2,0,2*Math.PI);c.fill();
  c.beginPath();c.arc(u(a),v(b),thickness*1.7,0,2*Math.PI);c.stroke();
}
function input(b,pixels,kind){
  const c=b.getContext('2d');
  const image=c.createImageData(1024,768),out=image.data;
  for(let j=0,i=0;j<pixels.length;j++,i+=4){
    const p=pixels[j],mask=p===255;
    if(kind==='mask'){
      out[i]=mask?123:13;out[i+1]=mask?233:28;out[i+2]=mask?205:37;
    }else if(!p){
      out[i]=11;out[i+1]=21;out[i+2]=29;
    }else{
      const z=mask?1:Math.max(0,Math.min(1,(p-52)/94));
      out[i]=39+184*z;out[i+1]=78+166*z;out[i+2]=104+138*z;
    }
    out[i+3]=255;
  }
  c.putImageData(image,0,0);
}
export function graphics(canvas,info,t){
  const cache=document.createElement('canvas');
  cache.width=canvas.width=1024;cache.height=canvas.height=768;
  const c=canvas.getContext('2d');
  let active=null,lastMode='';
  return (s,shot,kind,marks)=>{
    if(!shot){
      c.fillStyle='#12252e';c.fillRect(0,0,1024,768);
      c.fillStyle='#cae0e7';c.font='bold 42px system-ui';c.textAlign='center';
      c.fillText(t('Waiting for the wrist camera','等待腕部拍摄'),512,404);
      return;
    }
    if(active!==shot||lastMode!==kind){
      input(cache,shot.pixels,kind);active=shot;lastMode=kind;
    }
    c.drawImage(cache,0,0);
    if(!marks)return;
    if(kind==='fit')info.loops.forEach((ring,i)=>outline(c,ring,info.goals[i],'#67dfc2aa',3));
    if(kind==='fit'&&s.observed){
      s.observed.forEach((q,i)=>outline(c,info.loops[i],q,i===s.glyph?'#ff9741':'#2cbdcc',3));
    }else if(kind==='fit'){
      (s.fits||[]).forEach((q,i)=>outline(c,info.loops[i],q,'#46deca'));
      if(s.match){
        for(const trial of s.fit||[])outline(c,info.loops[s.glyph],trial.slice(1),'#ffb46383',2);
        outline(c,info.loops[s.glyph],s.match.slice(1),'#ff9447',6);
      }
    }
    if(kind==='fit'){
      if(s.phase==='rank'&&s.order?.length)for(const line of s.preview){
        arrow(c,[s.glyph,...line.flat()],'#a6cefe99',2);
      }
      if(s.phase==='rank'&&s.target){
        c.strokeStyle='#6bf7ff';c.lineWidth=4;c.beginPath();c.arc(u(s.target[0]),v(s.target[1]),18,0,Math.PI*2);c.stroke();
      }
      const mv=s.phase==='rank'?s.best:s.move;
      if(mv){
        if(s.trajectory)outline(c,info.loops[mv[0]],s.trajectory.at(-1),'#ffc363',4);
        arrow(c,mv,'#ff8549',5);
      }
    }
  };
}

export function readout(s,t){
  const f=s.glyph==null?'':K[s.glyph];
  if(s.done&&s.hold){
    return [t('Worst over 200 ticks','200 拍最大值'),
      ft(s.hold.max_mm,2)+' mm · '+ft(s.hold.max_deg,2)+'°',
      t('Tilt ','倾斜 ')+ft(s.hold.max_tilt_deg,2)+'° · Δh '+ft(s.hold.max_height_error_mm,3)+' mm'];
  }
  if(s.phase==='fit'&&s.match){
    const [n,x,y,r]=s.match;
    return [f+'   '+n+' / 60',xyz([x,y])+' mm · '+ft(r*180/Math.PI)+'°',
      (s.fit?.length?t('Best residual ','最佳残差 ')+ft(s.residual,3)+' px':t('Best orientation so far','当前最佳匹配方向'))];
  }
  if(s.phase==='rank'){
    return [(s.escape?t('Recovery · ','脱困 · '):t('Target · ','目标 · '))+f,
      (s.target?xyz(s.target.slice(0,2)):'—')+' mm',
      t('Checked ','已检查 ')+(s.checked||0)+' · '+t('Best ','最佳 ')+(s.best?K[s.best[0]]+' +'+ft(s.gain):'—')];
  }
  if(s.phase==='motion'||s.phase==='hold'){
    return [t('Pin position · mm','杆端位置 · mm'),xyz(s.tcp),
      t('Tip contact ticks ','杆端接触拍数 ')+s.contacts+'  ·  '+t('Peak overlap ','最大穿透 ')+ft(s.pen,3)+' mm'];
  }
  if(s.phase==='decision'&&s.move){
    return [K[s.move[0]]+' · '+t('Stroke in mm','推杆起止 · mm'),
      xyz(s.move.slice(1,3))+' → '+xyz(s.move.slice(3)),
      t('Gain ','收益 ')+ft(s.gain)+'  ·  '+(s.escape?t('Recovery','脱困'):t('Normal','常规'))];
  }
  if(s.phase==='noise'||s.phase==='level'){
    return [t('Depth drift · mm','深度漂移 · mm'),s.bias?xyz(s.bias,2):'—',
      s.plane?t('Fit ','拟合 ')+xyz(s.plane,2):t('Quantized, 3% missing','毫米量化，3% 缺失')];
  }
  return [t('Wrist camera','腕部相机'),s.on?s.on.toLocaleString()+' px':'1024 × 768',
    t('Top face · 540 ± 0.8 mm','字块顶面 · 540 ± 0.8 mm')];
}
