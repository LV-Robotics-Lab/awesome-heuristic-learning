// Show the last C() observation. This view is held between calls and never
// queries the simulator. Positions are top-down with +X right and +Y up.
export function depthView(frame,el,button,t){
  const toggle=button('contact-cloud',t('Cloud','点云'),()=>{
    panel.hidden=!panel.hidden;
    toggle.setAttribute('aria-pressed',String(!panel.hidden));
  });
  toggle.title=t('Show the most recent C() point cloud','查看最近一次 C() 观测的点云');
  toggle.setAttribute('aria-pressed','false');
  const panel=el('div','contact-depth'),img=el('canvas'),caption=el('span');
  panel.hidden=true;
  img.width=340;img.height=220;
  const ctx=img.getContext('2d'),data=ctx.createImageData(img.width,img.height);
  const colors=Array.from({length:256},(_,h)=>{
    if(!h)return [19,31,45,255];
    if(h===255)return [235,127,65,255];
    const f=Math.sqrt(h/254);
    return [Math.round(48+196*f),Math.round(114+137*f),Math.round(205-92*f),255];
  });
  panel.append(img,caption);
  panel.title=t('Blue to yellow shows increasing height. Orange marks the mat. Each display pixel covers 2 mm.',
    '从蓝到黄表示高度增加，橙色标出目标垫。每个显示像素覆盖 2 毫米。');
  let last=-1;
  return {
    mount(){frame.append(toggle,panel)},
    paint(cloud){
      toggle.disabled=!cloud;
      if(!cloud){last=-1;panel.hidden=true;toggle.setAttribute('aria-pressed','false');return}
      if(last===cloud.tick)return;
      last=cloud.tick;
      const {image,points}=cloud;
      ctx.fillStyle='#131f2d';ctx.fillRect(0,0,340,220);
      for(let j=0;j<data.data.length;j+=4)data.data.set(colors[0],j);
      for(let j=0;j<image.length;j+=3){
        const lo=image[j],hi=lo+image[j+1],c=colors[image[j+2]];
        for(let k=lo;k<hi;k++)data.data.set(c,4*k);
      }
      ctx.putImageData(data,0,0);
      caption.textContent='C · '+(cloud.tick*.02).toFixed(2)+' s · '+points+t(' pts',' 点');
    }
  };
}
