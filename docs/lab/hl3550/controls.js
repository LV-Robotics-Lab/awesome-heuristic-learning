import {menus,inset} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {tasks} from './explain.js';
import {revision} from './digests.js';

export function settings(params){
  const key=params.get('task'),n=Number(params.get('layout'));
  const ix=tasks.findIndex(([id])=>id===key);
  return {task:ix<0?3:ix,perturb:params.get('revision')!=='nominal',
    seed:Number.isInteger(n)&&n>=10000&&n<10200?n:10000};
}

export function controls(ctx){
  const {panel,options,t,reload}=ctx,{task,perturb,seed}=options;
  const mode=perturb?'perturbed':'nominal';
  const select=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.delete('line');
    p.set('task',key==='task'?value:tasks[task][0]);
    p.set('layout',key==='layout'?value:seed);
    p.set('revision',key==='revision'?value:mode);
    history.replaceState(null,'',url);reload();
  });
  select('task',t('Task','任务'),tasks.map(([id,en,zh])=>[id,t(en,zh)]),tasks[task][0]);
  select('revision',t('Test conditions','测试条件'),[
    ['nominal',t('Nominal','常规')],['perturbed',t('Perturbed','扰动')]
  ],mode);
  select('layout',t('Holdout seed','测试种子'),Array.from({length:200},(_,k)=>[10000+k,'#'+(10000+k)]),seed);
  const note=panel.querySelector('.blurb');
  note.textContent=(task===3?
    t('The ram strikes in both modes. Watch the arm find the moving block again. ',
      '两种条件下推杆都会撞击方块。观察机械臂如何重新定位。'):
    t('The arm plans from the first frame, then follows a timed sequence. ',
      '机械臂只根据首帧规划，随后按时序动作。'))+
    t('Tap the inset for the latest RGB frame and the last frame read. ',
      '点按小窗可放大，图下注明最新帧和程序上次读取的帧。');
  const ref=document.createElement('a');
  ref.href='https://github.com/cooleryu/hl-jepa/blob/'+revision+'/policy_readable.py';
  ref.textContent=t('Author’s annotated version','作者的注释版');
  ref.target='_blank';ref.rel='noopener noreferrer';note.append(ref);
  const stamps=[];
  if(task===3){
    const strip=document.createElement('span');strip.className='hl3550-events';
    Object.assign(strip.style,{display:'flex',flexWrap:'wrap',gap:'2px 14px',marginTop:'5px',fontVariantNumeric:'tabular-nums'});
    for(const title of [t('Ram','推出'),t('Contact','接触'),t('Over 8 mm','超过 8 毫米'),t('New grasp','重定位')]){
      const box=document.createElement('span'),out=document.createElement('b');
      box.style.whiteSpace='nowrap';box.append(title+' ',out);strip.append(box);stamps.push(out);
    }
    strip.title=t('Cycle numbers. Contact includes the physics substep. Grasp uses the RGB frame number.',
      '标记按控制周期编号，接触还显示物理子步，重定位显示 RGB 帧号。');
    note.append(strip);
  }
  const jump=task===3&&ctx.send?document.createElement('button'):null;
  if(jump){
    jump.type='button';jump.className='grasp-jump';
    jump.textContent=t('At impact','撞击瞬间');
    jump.title=t('Restart and stop on the first frame after the block moves over 8 mm',
      '从头计算，停在方块位移超过 8 毫米后的第一帧');
    Object.assign(jump.style,{inset:'10px 10px auto auto',padding:'5px 8px'});
    jump.onclick=()=>{hide();ctx.send('checkpoint')};
    panel.querySelector('.viewport').append(jump);
  }
  const badge=document.createElement('span');badge.className='piper-push';badge.hidden=true;
  const lens=inset(panel,t,128,128),mark=sourceTrace(panel,t,'policy.py');
  let button,caption;
  function size(){
    const large=button.getAttribute('aria-expanded')==='true';
    button.style.width=large?'min(258px,calc(var(--stage) - 43px),92%)':'clamp(91px,19%,130px)';
    button.title=large?t('Shrink camera image','缩小相机图像'):t('Enlarge the 128 × 128 policy input','放大 128 × 128 策略输入');
  }
  function hide(){lens.hide();if(button)size()}
  return {
    liveSource:true,
    mount(){
      const viewport=panel.querySelector('.viewport');
      lens.mount();viewport.append(badge);
      if(jump)viewport.append(jump);
      button=viewport.querySelector('.piper-camera');
      caption=button.querySelector('span');
      Object.assign(caption.style,{fontFamily:'system-ui, sans-serif',whiteSpace:'nowrap'});
      button.querySelector('canvas').style.imageRendering='pixelated';
      button.addEventListener('click',size);button.addEventListener('keydown',size);size();
    },
    hide,
    paint(s){
      const {pixels,at,readingAt,fire,hit,lock,slide,contact,visits,focus}=s.hl3550;
      if(s.reset)hide();
      mark(visits,focus);
      const text='RGB '+at+t(' · read ',' · 读 ')+(readingAt<0?'–':readingAt);
      lens.paint(pixels,text);
      if(caption){
        caption.textContent=text;
        button.setAttribute('aria-label',t('Camera frame ','相机帧 ')+at+
          (readingAt<0?t(', no read yet','，尚未读取'):t(', last read ','，上次读取 ')+readingAt));
      }
      if(stamps.length){
        const marks=[fire,contact?contact.cycle+'·'+contact.sub+'/8':null,hit,lock==null?null:'RGB '+lock];
        stamps.forEach((el,i)=>{
          const value=marks[i]??'–';
          if(el.textContent!==String(value))el.textContent=value;
        });
      }
      badge.hidden=fire==null||lock!=null&&at>lock+5;
      if(badge.hidden)return;
      badge.textContent=lock!=null?t('Replanned','已重定位'):
        hit!=null&&at>=hit?'Δ '+Math.round(slide*1000)+' mm':
        contact?t('Contact','已接触'):t('Ram out','推出');
    }
  };
}
