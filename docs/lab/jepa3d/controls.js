import {menus} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {steps} from './reported.js';
import {revision} from './digests.js';

export function settings(params){
  const seed=Number(params.get('layout'));
  if(Number.isInteger(seed)&&seed>=70000&&seed<70200)return {seed};
  return {seed:params.get('task')==='clean'?70000:70101};
}

function cameras(panel,t){
  const button=document.createElement('button'),caption=document.createElement('span');
  button.type='button';button.className='piper-camera';
  button.style.width='clamp(104px,21%,166px)';
  const main=document.createElement('canvas');
  main.width=448;main.height=240;main.style.aspectRatio='448 / 240';
  const ctx=main.getContext('2d',{alpha:false});
  ctx.imageSmoothingEnabled=false;
  button.append(main,caption);
  const parts=[[320,240],[64,64],[64,64]].map(([w,h])=>{
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const g=c.getContext('2d',{alpha:false}),img=g.createImageData(w,h);
    return function draw(data,k,x,y,dw,dh){
      const dst=img.data;
      for(let i=0;i<dst.length;){
        dst[i++]=data[k++];dst[i++]=data[k++];dst[i++]=data[k++];dst[i++]=255;
      }
      g.putImageData(img,0,0);ctx.drawImage(c,x,y,dw,dh);
      return k;
    };
  });
  let open=false,frame=0;
  function size(on){
    open=on;
    button.setAttribute('aria-expanded',String(open));
    button.title=open?t('Shrink the three camera views','缩小三路相机画面'):t('Expand the three live camera views','放大三路相机画面');
    button.style.width=open?'min(94%,450px,calc(var(--stage)*1.55 - 52px))':'clamp(104px,21%,166px)';
    caption.textContent='#'+frame+' · '+(open?t('Overhead   |   L above R','俯视图  |  上为左腕、下为右腕'):t('3 RGB','三路 RGB'));
  }
  size(false);
  button.onclick=()=>size(!open);
  button.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();size(false)}};
  return {
    mount(){panel.querySelector('.viewport').append(button)},
    hide(){size(false)},
    paint(pixels,at){
      if(!pixels)return;
      frame=at;
      ctx.fillStyle='#17231f';ctx.fillRect(0,0,448,240);
      let k=parts[0](pixels,0,0,0,320,240);
      k=parts[1](pixels,k,325,0,119,119);
      parts[2](pixels,k,325,121,119,119);
      size(open);
    }
  };
}

export function controls(ctx){
  const {panel,options,t,reload}=ctx,{seed}=options,perturb=seed>=70100;
  const select=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.delete('line');
    const n=key==='layout'?Number(value):(value==='clean'?70000:70100)+seed%100;
    p.set('task',n<70100?'clean':'perturb');p.set('layout',n);
    history.replaceState(null,'',url);reload();
  });
  select('task',t('Trial type','测试类型'),[['clean',t('Clean','常规')],['perturb',t('Push','扰动')]],
         perturb?'perturb':'clean');
  const group=perturb?70100:70000;
  const choices=Array.from({length:100},(_,k)=>[group+k,'#'+(group+k)+(perturb?' ×'+(1+k%2):'')]);
  select('layout',t('Author’s held-out seed','作者测试种子'),choices,seed);
  const n=steps[seed-70000],count=perturb?1+seed%2:0;
  const note=panel.querySelector('.blurb');
  note.textContent=t('The inset shows the overhead image and both wrists. Click to enlarge. ',
    '小窗显示俯视与双腕画面，点按可放大。')+
    (perturb?t('Scheduled pushes · '+count+'. ','计划扰动 '+count+' 次。'):'');
  const ref=document.createElement('a');
  ref.href='https://github.com/DrErwin/heuristic-jepa-3d/blob/'+revision+'/results/mj_color_3kb_results.json';
  ref.textContent=t('Author’s run','作者记录')+' #'+seed+' · '+
    (n>0?t('pass at step ','通过于第 '):t('miss at step ','未通过，第 '))+Math.abs(n)+t('',' 步');
  ref.target='_blank';ref.rel='noopener noreferrer';
  note.append(ref,t('. Local RGB rendering can change the outcome.','。本机渲染的 RGB 图像存在差异，结果可能不同。'));
  const jump=perturb&&ctx.send?document.createElement('button'):null;
  if(jump){
    jump.type='button';jump.className='grasp-jump';
    jump.textContent=t('First push','第一次扰动');
    jump.title=t('Restart and compute through the first 32 ms of force','重新运行，停在首次施力 32 毫秒后');
    Object.assign(jump.style,{inset:'10px 10px auto auto',padding:'5px 8px'});
    jump.onclick=()=>{lens.hide();ctx.send('checkpoint')};
    // Register the button with the host before its loading state is applied.
    panel.querySelector('.viewport').append(jump);
  }
  const badge=document.createElement('span');badge.className='piper-push';badge.hidden=true;
  const lens=cameras(panel,t),mark=sourceTrace(panel,t,'policy_color_3kb.py');
  return {
    liveSource:true,
    mount(){
      const viewport=panel.querySelector('.viewport');
      lens.mount();viewport.append(badge);
      if(jump)viewport.append(jump);
    },
    hide:lens.hide,
    paint(s){
      const {pixels,at,pressure,focus,visits}=s.color3d;
      mark(visits,focus);
      if(s.reset)lens.hide();
      lens.paint(pixels,at);
      badge.hidden=!pressure;
      if(pressure)badge.textContent=t('Pushing ','扰动 ')+pressure;
    }
  };
}
