// The display observes the original v.M inputs after its quantile call. It
// cannot supply a prediction, change the threshold or affect the next action.
export function closeView(wrap,t,options,start){
  const add=(parent,tag,cls)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    parent.append(node);
    return node;
  };
  const pulse=add(wrap,'div','one-toss'),when=add(pulse,'strong'),force=add(pulse,'span');
  const stop=add(pulse,'button','one-hit'),location=add(pulse,'span','one-shift');
  stop.type='button';
  stop.textContent=options.seekContact?t('Find replan','定位重规划'):t('First collision','定位碰撞');
  stop.title=t('Recompute from reset','从头重新计算');
  stop.onclick=()=>start('impact',13,options.seekContact?'replan':'contact');
  pulse.hidden=true;
  const box=add(wrap,'div','one-check');
  box.hidden=true;
  const map=add(box,'button','one-map');
  map.type='button';
  map.setAttribute('aria-label',t('Inspect a projected depth sample','查看投影点的深度'));
  const canvas=add(map,'canvas');
  canvas.width=960;canvas.height=540;
  const g=canvas.getContext('2d');
  const data=add(box,'div','one-data'),title=add(data,'strong'),counts=add(data,'p');
  const legend=add(data,'div','one-legend');
  for(const text of [t('≤6 mm','≤6 毫米'),t('>6 mm','>6 毫米')])add(legend,'span').textContent=text;
  const zoom=add(legend,'button','one-crop');
  zoom.type='button';
  const values=add(data,'div','one-sample'),read=add(data,'p'),why=add(data,'p');
  values.setAttribute('aria-live','polite');
  read.textContent=t('Tap the image to compare the nearest sample with its projected depth. Use the arrow keys to step through the points.',
    '点击图中任意位置查看最近投影点。也可以用方向键逐点查看。');
  why.textContent=t('The arm compares the new wrist view with points within 41 mm of the grip. It keeps residuals above −6 mm and requires more than 40 points. A 55th percentile over 6 mm cancels the grasp.',
    '程序在新视角复核距夹取中心 41 毫米内的点。保留深度差大于 −6 毫米的点，有效点多于 40 个才计算。第 55 百分位超过 6 毫米时撤回。');
  const layer=document.createElement('canvas');
  layer.width=480;layer.height=270;
  const ctx=layer.getContext('2d'),frame=ctx.createImageData(480,270);
  let sample,selected,canvasImage,stamp,selection,focused=true;
  let scale=1,ox=0,oy=0;
  function framePoints(){
    const {ids}=sample;
    let x0=960,y0=540,x1=0,y1=0;
    for(const id of ids){
      const x=id%960,y=Math.floor(id/960);
      x0=Math.min(x,x0);x1=Math.max(x,x1);
      y0=Math.min(y,y0);y1=Math.max(y,y1);
    }
    // Fit the actual retained projections with a small context margin.
    // Keep coordinates on the original 960 × 540 sensor at both scales.
    scale=focused?Math.max(1,Math.min(12,960/(x1-x0+24),540/(y1-y0+24))):1;
    const clamp=(size,mid)=>Math.max(0,Math.min(size-size/scale,mid-size/(2*scale)));
    ox=clamp(960,(1+x0+x1)/2);oy=clamp(540,(1+y0+y1)/2);
    zoom.textContent=focused?t('Full frame','完整视野'):t('Zoom to samples','放大投影点');
    zoom.setAttribute('aria-pressed',String(focused));
  }
  zoom.onclick=()=>{
    if(!sample)return;
    focused=!focused;framePoints();draw(selected);
  };
  function draw(i){
    if(!sample)return;
    selected=(i+sample.ids.length)%sample.ids.length;
    const {ids,observed,predicted,residuals}=sample;
    g.clearRect(0,0,960,540);
    if(canvasImage)g.drawImage(canvasImage,ox/2,oy/2,480/scale,270/scale,0,0,960,540);
    const X=x=>(x+.5-ox)*scale,Y=y=>(y+.5-oy)*scale;
    const r=Math.max(1.5,.43*scale);
    g.fillStyle='#0c14168a';g.fillRect(0,0,960,540);
    for(let j=0;j<ids.length;j++){
      g.fillStyle=residuals[j]>.006?'#ff9c55':'#60dbcb';
      g.fillRect(X(ids[j]%960)-r,Y(Math.floor(ids[j]/960))-r,2*r,2*r);
    }
    const x=ids[selected]%960,y=Math.floor(ids[selected]/960);
    g.beginPath();g.arc(X(x),Y(y),14,0,Math.PI*2);
    g.strokeStyle='#0e1817';g.lineWidth=8;g.stroke();
    g.strokeStyle='#fff';g.lineWidth=4;g.stroke();
    const mm=v=>(v*1000).toFixed(2);
    const sign=residuals[selected]>0?'+':'';
    values.textContent='('+x+', '+y+') '+t('measured − projected','实测 − 投影')+' · '+
      mm(observed[selected])+' − '+mm(predicted[selected])+' ≈ '+sign+mm(residuals[selected])+' mm';
  }
  map.onclick=ev=>{
    if(!sample)return;
    if(!ev.detail)return draw(selected+1);
    const r=canvas.getBoundingClientRect();
    const x=ox+(ev.clientX-r.left)*960/r.width/scale,y=oy+(ev.clientY-r.top)*540/r.height/scale;
    let i=0,dist=Infinity;
    for(const [j,id] of sample.ids.entries()){
      const d=(id%960+.5-x)**2+(Math.floor(id/960)+.5-y)**2;
      if(d<dist){i=j;dist=d}
    }
    draw(i);
  };
  map.onkeydown=ev=>{
    if(!['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].includes(ev.key))return;
    ev.preventDefault();ev.stopPropagation();
    draw(selected+(['ArrowLeft','ArrowUp'].includes(ev.key)?-1:1));
  };
  return (a,reset)=>{
    if(reset){
      sample=selection=canvasImage=stamp=null;
      box.hidden=true;pulse.hidden=!a.pulse;
      if(a.pulse){
        const p=a.pulse;
        force.textContent=(p.start/1000).toFixed(3)+' s · '+p.ticks+' ms · F = ('+p.force.slice(0,3).join(', ')+
          ') N · τz = '+(p.force[5]*1000).toFixed(4)+' mN·m';
      }
    }
    if(a.pulse){
      const k=Math.round(a.elapsed*1000),p=a.pulse;
      const state=k<=p.start?0:k<=p.start+p.ticks?1:2;
      const e=a.impact,sec=v=>(v*.001).toFixed(3);
      const value=!e.first?t('Waiting for nut–eraser contact','等待螺母碰到橡皮'):
        t('Nut–eraser contact ','螺母与橡皮接触 ')+sec(e.first)+(e.last===e.first?'':'–'+sec(e.last))+' s · '+
        e.touch+' ms · '+t('peak normal force ','法向力峰值 ')+e.peak_N.toFixed(2)+' N · '+
        sec(e.at)+' s '+t('eraser shift ','橡皮平移 ')+e.shift_mm.toFixed(2)+' mm';
      if(location.textContent!==value)location.textContent=value;
      if(state!==selection){
        selection=state;
        when.textContent=[t('Nut · awaiting launch','螺母 · 等待脉冲'),t('Nut · launch force on','螺母 · 正在施力'),
          t('Nut · pulse complete','螺母 · 脉冲已结束')][state];
      }
    }
    if(a.pixels&&a.photo?.detail){
      for(let i=0,j=0;i<frame.data.length;i+=4){
        frame.data[i]=a.pixels[j++];frame.data[i+1]=a.pixels[j++];
        frame.data[i+2]=a.pixels[j++];frame.data[i+3]=255;
      }
      ctx.putImageData(frame,0,0);stamp=Math.round(a.photo.time*1000);
    }
    // Keep the check aligned to the visible proposal. Once the controller
    // scans another group, a previous comparison would be ambiguous.
    if(!a.note||!a.photo?.detail){box.hidden=true;sample=null;return}
    if(!a.recheck||sample===a.recheck)return;
    sample=a.recheck;
    if(stamp!==sample.at){box.hidden=true;return}
    canvasImage=layer;
    box.hidden=false;
    const rejects=sample.quantile>.006;
    const reason=rejects?t('Above threshold','超过阈值'):t('Within threshold','未超过阈值');
    title.textContent=(sample.at/1000).toFixed(3)+' s · P55 = '+(sample.quantile*1000).toFixed(3)+' mm · '+reason;
    title.classList.toggle('one-miss',rejects);
    const n=sample.residuals.length,above=sample.residuals.reduce((k,a)=>k+Number(a>.006),0);
    counts.textContent=sample.near+t(' nearby',' 个邻近点')+' · '+sample.visible+t(' in view',' 个在视野内')+' · '+
      n+t(' retained',' 个有效点')+' · '+above+t(' over 6 mm',' 个深度差大于 6 毫米');
    // Pick the closest measured sample for inspection. The quantile itself
    // is an interpolation of neighboring order statistics.
    let best=0;
    for(let k=1;k<n;k++)if(Math.abs(sample.residuals[k]-sample.quantile)<
      Math.abs(sample.residuals[best]-sample.quantile))best=k;
    framePoints();draw(best);
  };
}
