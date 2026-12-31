// Keep the last wrist decision available even after the gripper moves on.
// Only the overlay uses these copies. The program always receives raw RGB.
export function wristViewer(panel,t){
  const inspect=document.createElement('button'),dialog=document.createElement('dialog');
  inspect.type='button';inspect.className='grip-inspect';inspect.hidden=true;
  inspect.textContent=t('Wrist mask','腕部掩码');
  inspect.setAttribute('aria-haspopup','dialog');
  dialog.className='grip-detail';
  const title=document.createElement('strong'),close=document.createElement('button');
  close.type='button';close.textContent='×';close.setAttribute('aria-label',t('Close','关闭'));
  const heading=document.createElement('div'),columns=document.createElement('div');
  heading.append(title,close);
  const makePanel=()=>{
    const card=document.createElement('figure'),canvas=document.createElement('canvas');
    const label=document.createElement('figcaption');
    canvas.width=320;canvas.height=240;
    card.append(canvas,label);columns.append(card);
    return [canvas.getContext('2d'),label];
  };
  const [raw,left]=makePanel(),[view,right]=makePanel();
  const legend=document.createElement('p'),position=document.createElement('p');
  dialog.append(heading,columns,legend,position);
  dialog.setAttribute('aria-label',t('Left wrist at the earbud grasp','抓取耳机时的左腕图像'));
  close.onclick=()=>dialog.close();
  inspect.onclick=()=>dialog.showModal();
  dialog.onclick=e=>{if(e.target===dialog){
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  }};
  return {
    mount(){panel.querySelector('.viewport').append(inspect,dialog)},
    clear(){inspect.hidden=true;if(dialog.open)dialog.close()},
    paint({rgb,count,bright,masked,at,aim,step,line}){
      const original=raw.createImageData(320,240),mask=view.createImageData(320,240);
      let shown=0;
      for(let i=0;i<320*240;i++){
        const k=4*i,u=3*i,r=rgb[u],g=rgb[u+1],b=rgb[u+2];
        const ignored=masked&&i>=179*320&&Math.abs(i%320-159.5)>=70;
        const pixel=r>120&&!ignored;
        if(pixel)shown++;
        original.data.set([r,g,b,255],k);
        if(pixel)mask.data.set([93,231,190,255],k);
        else if(ignored&&r>120)mask.data.set([255,112,61,255],k);
        else mask.data.set([r*.33,g*.33,b*.33,255],k);
      }
      if(shown!==count)throw Error('Wrist selection differs from Python');
      raw.putImageData(original,0,0);view.putImageData(mask,0,0);
      const [x,y]=at;
      view.beginPath();view.moveTo(x-10,y);view.lineTo(x+10,y);view.moveTo(x,y-10);view.lineTo(x,y+10);
      view.lineWidth=4;view.strokeStyle='#111';view.stroke();
      view.lineWidth=1.8;view.strokeStyle='#fff';view.stroke();
      title.textContent=t('Earbud grasp','耳机抓取')+' · L'+line+' · '+(.002*step).toFixed(3)+' s';
      left.textContent=t('Left wrist · 320 × 240 RGB','左腕 · 320 × 240 RGB');
      right.textContent=(masked?'O0 & (R > 120)':'R > 120')+' · '+count+' px';
      legend.textContent=t('Green marks the pixels used to locate the earbud.','绿色标出用于估计耳机位置的像素。')+(masked?
        t(' Orange marks '+(bright-count)+' bright pixels excluded from the corners.','橙色标出两个角落中排除的 '+(bright-count)+' 个亮像素。'):
        t(' Every pixel with red above 120 is included.','只要红色通道超过 120 就会入选。'));
      position.textContent=t('Crosshair · grasp target','十字 · 目标抓取点')+'   ('+aim.map(n=>n.toFixed(1)).join(', ')+') mm';
      inspect.hidden=false;
    }
  };
}
