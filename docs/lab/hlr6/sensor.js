// RGB is the actual bytes returned to camera.py. Mask is the selected region
// at L188 or L216. The optional pose drawing is display-only.
const size=384;
const scale=192/Math.tan(Math.PI/8)/1014;
const map=([x,y])=>[192+x*scale,192-y*scale];
function dot(context,point,label,accent,project=map){
  const [x,y]=project(point);
  if(x<0||y<0||x>=size||y>=size)return;
  const c=context;
  c.save();c.translate(x,y);c.rotate(-(point[2]||0));
  c.lineCap='round';
  for(const [color,width] of [['#121b1c',6],[accent,2.6]]){
    c.lineWidth=width;c.strokeStyle=color;
    c.beginPath();c.moveTo(-9,0);c.lineTo(12,0);c.moveTo(0,-9);c.lineTo(0,9);c.stroke();
  }
  c.restore();
  if(label){
    c.fillStyle='#101718';c.fillRect(x+8,y-23,19,21);
    c.font='bold 16px monospace';c.fillStyle=accent;c.fillText(label,x+13,y-7);
  }
}
// Magnify the original overhead pixels on a correction. The same crop
// and pixel calibration apply to the old estimate and the new one.
function inspect(c,cmp){
  const [x,y]=map(cmp.prior),[u,v]=map(cmp.observed);
  const span=Math.min(size,Math.max(68,Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v))*1.5+32)));
  const left=a=>Math.min(size-span,Math.max(0,Math.round(a-span/2)));
  const x0=left((x+u)/2),y0=left((y+v)/2),z=size/span;
  function project(point){
    const [a,b]=map(point);
    return [(a-x0)*z,(b-y0)*z];
  }
  if(z>1){
    c.save();c.imageSmoothingEnabled=false;
    c.drawImage(c.canvas,x0,y0,span,span,0,0,size,size);
    c.restore();
  }
  const [a,b]=project(cmp.prior),[e,f]=project(cmp.observed);
  c.save();c.lineCap='round';c.setLineDash([7,6]);
  for(const [color,width] of [['#161818',6],['#ffb447',3]]){
    c.beginPath();c.moveTo(a,b);c.lineTo(e,f);
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  c.restore();
  dot(c,cmp.prior,'','#ffb447',project);
  dot(c,cmp.observed,'JEPA'[cmp.id],'#ecfff8',project);
}
export function monitor(root,t){
  const box=document.createElement('aside');
  box.className='r6-view';box.hidden=true;
  const photo=document.createElement('button');
  photo.className='r6-photo';photo.type='button';
  const image=document.createElement('canvas');
  image.className='r6-image';image.width=image.height=size;
  const subtitle=document.createElement('span');
  const tabs=document.createElement('div');tabs.className='r6-tabs';
  const hint=document.createElement('div');hint.className='r6-facts';
  photo.append(image,subtitle);box.append(photo,tabs,hint);
  const c=image.getContext('2d',{alpha:false}),data=c.createImageData(size,size);
  let mode='auto',serial='',p,real,prior,ink,fit;
  const choices={};
  for(const [id,label] of Object.entries({rgb:'RGB',mask:t('Mask','区域'),fit:t('Fit','拟合'),now:t('Fresh','新帧')})){
    const b=choices[id]=document.createElement('button');
    b.textContent=label;b.type='button';b.dataset.layer=id;
    b.onclick=()=>{mode=mode===id?'auto':id;refresh()};
    tabs.append(b);
  }
  function expand(on){
    photo.setAttribute('aria-expanded',on?'true':'false');
    box.classList.toggle('r6-big',on);
    photo.title=on?t('Shrink view','缩小视图'):t('Enlarge sensor view','放大相机视图');
    if(on){
      const view=root.querySelector('.viewport');
      box.style.width=Math.max(102,Math.min(view.clientWidth-20,view.clientHeight-78,size+12))+'px';
    }else box.style.removeProperty('width');
  }
  expand(false);
  photo.onclick=()=>expand(photo.getAttribute('aria-expanded')!=='true');
  box.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();expand(false);photo.focus()}};

  function refresh(){
    if(!p||!real)return;
    const poses=p.letters&&p.estimates.filter(Boolean).length>0;
    const measured=poses||!!fit;
    const automatic=poses&&(p.mode==='vision'||p.mode==='model')?'fit':p.mode==='vision'&&p.line>=188&&p.line<=219&&ink?'mask':'rgb';
    for(const [id,b] of Object.entries(choices)){
      b.hidden=id==='now'&&!prior;
      b.disabled=id==='mask'&&!ink||id==='fit'&&!measured;
    }
    const key=mode==='auto'||choices[mode].hidden||choices[mode].disabled?automatic:mode;
    for(const [id,b] of Object.entries(choices)){
      b.setAttribute('aria-pressed',key===id?'true':'false');
      b.title=(mode===id?t('Click to follow the program again','点击重新跟随程序'):
        t('Keep this layer visible','固定此图层'))+' · '+b.textContent;
    }
    const pixels=key==='now'?prior:key==='fit'&&!poses?fit:real;
    const cmp=poses&&key==='fit'&&[266,267].includes(p.line)?p.comparison:null;
    const zoom=cmp&&(p.line===267||p.line===266&&cmp.mm>3&&cmp.mm<=12);
    const stamp=[key,p.views.length,p.component,p.area,p.privateFrames,poses?JSON.stringify(p.estimates):'',cmp?.id,zoom].join('/');
    if(stamp===serial)return;
    serial=stamp;
    const dim=key==='mask';
    for(let i=0,j=0,k=0;i<size*size;i++,j+=3,k+=4){
      if(dim&&ink[i]){
        data.data[k]=245;data.data[k+1]=194;data.data[k+2]=78;
      }else{
        const f=dim ? .34 : 1;
        data.data[k]=pixels[j]*f;data.data[k+1]=pixels[j+1]*f;data.data[k+2]=pixels[j+2]*f;
      }
      data.data[k+3]=255;
    }
    c.putImageData(data,0,0);
    if(zoom)inspect(c,cmp);
    else if(key==='fit'&&poses){
      if(cmp){
        const [x,y]=cmp.prior,[u,v]=cmp.observed;
        c.beginPath();c.moveTo(192+x*scale,192-y*scale);
        c.lineTo(192+u*scale,192-v*scale);c.strokeStyle='#fbb055';c.lineWidth=3;c.stroke();
        dot(c,cmp.prior,'','#ffb447');
      }
      p.estimates.forEach((row,i)=>{if(row)dot(c,row,'JEPA'[i],'#ecfff8')});
    }
    const index=key==='now'?p.views.length:p.origin;
    const stampTime=(.002*p.views[index-1].tick).toFixed(3)+' s';
    const label=key==='now'?t('Unused','未输入'):key==='fit'?(poses?t('Estimates','估计值'):t('Model','预演图')):
      dim?t('Region','区域'):p.stale?t('Held RGB','旧 RGB'):'RGB';
    subtitle.textContent=zoom?'JEPA'[cmp.id]+' · '+cmp.mm.toFixed(2)+' mm':
      label+' · '+index+(key==='rgb'&&!p.stale?' · '+stampTime:'');
    hint.textContent='V'+p.view+' · '+stampTime+' · '+
      (dim?p.area+' px':key==='fit'&&poses?(cmp?t('White fit · orange prior','白色拟合 · 橙色预测'):t('XY & yaw','位置与偏航')):
        key==='fit'?t('fit frame ','拟合帧 ')+p.privateFrames:'384²');
    photo.setAttribute('aria-label',photo.title+' · '+label+' · '+hint.textContent);
    box.dataset.layer=key;box.dataset.focus=zoom?'JEPA'[cmp.id]:'';
  }
  return {
    mount(){
      const view=root.querySelector('.viewport');view.append(box);
      if(p)refresh();
    },
    update(next,reset){
      p=next;
      if(reset){
        real=ink=fit=prior=null;serial='';mode='auto';expand(false);
      }
      if(p.rgb){
        real=p.rgb;ink=fit=null;prior=p.fresh;
        if(mode==='now'&&!prior)mode='auto';
      }
      if(p.mask)ink=p.mask;
      if(p.render)fit=p.render;
      box.hidden=!real;
      if(real)refresh();
    }
  };
}
