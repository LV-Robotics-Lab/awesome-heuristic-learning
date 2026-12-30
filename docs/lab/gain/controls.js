import {sourceTrace} from '../jepa2265/trace.js';
import {menus,inset} from '../jepa2265/controls.js';

// Keep the small inset focused on the pixels returned to the controller.
// Expanded, compare them with the same render immediately before photometry.
function camera(panel,t,h){
  const w=h*4/3;
  const input=inset(panel,t,w,h);
  let original,card,caption,label,gain;
  let last=null,painted=false;
  function render(){
    if(!last||painted||card.getAttribute('aria-expanded')!=='true')return;
    const ctx=original.getContext('2d',{alpha:false});
    const image=ctx.createImageData(w,h),out=image.data;
    const pixels=last.before;
    for(let i=0,j=0;i<pixels.length;){
      out[j++]=pixels[i++];out[j++]=pixels[i++];out[j++]=pixels[i++];out[j++]=255;
    }
    ctx.putImageData(image,0,0);painted=true;
  }
  return {
    mount(){
      input.mount();
      card=panel.querySelector('.piper-camera');
      card.classList.add('gain-sensor');
      caption=card.querySelector('span');caption.className='gain-when';
      original=document.createElement('canvas');
      original.width=w;original.height=h;original.className='gain-raw';
      label=document.createElement('span');label.className='gain-unscaled';
      label.textContent=t('Before gain','调整前');
      const after=document.createElement('span');after.className='gain-policy';
      after.textContent=t('Policy input','策略输入');
      gain=document.createElement('span');gain.className='gain-numbers';
      card.prepend(original);card.append(label,after,gain);
      card.addEventListener('click',render);
    },
    paint(shot,when,gains){
      last=shot;painted=false;
      input.paint(shot.rgb,when);
      gain.textContent='RGB × '+gains.map(x=>x.toFixed(3)).join(' / ');
      const hint=t('Compare the same frame before and after RGB gain','比较同一帧调整增益前后的图像');
      card.setAttribute('aria-label',when+' · '+hint);
      if(card.getAttribute('aria-expanded')==='false')card.title=hint;
      render();
    },
    clear(){input.clear();last=null;painted=false},
    hide:input.hide
  };
}

const tasks=['push','jepa','pen','cube','airpods'];
const revisions=['final','seed','w'];
export function settings(params){
  const task=tasks.includes(params.get('task'))?params.get('task'):'push';
  const n=Number(params.get('layout'));
  return {task,layout:Number.isInteger(n)&&n>=1&&n<=1000?n:task==='push'?2:1,
    revision:revisions.includes(params.get('revision'))?params.get('revision'):'final',
    shift:params.get('shift')==='unit'?'unit':'heldout'};
}
export function controls(ctx){
  const {panel,t,options,reload,send}=ctx;
  const {task,revision,layout,shift}=options;
  const select=menus(ctx,(key,value)=>{
    const u=new URL(location.href);
    for(const [k,x] of Object.entries(options))u.searchParams.set(k,x);
    if(key==='task')u.searchParams.set('layout',value==='push'?2:1);
    u.searchParams.set(key,value);
    u.searchParams.delete('line');
    history.replaceState(null,'',u);reload();
  });
  const names={push:t('Push','扰动'),jepa:t('Letters','字母'),pen:t('Pens','插笔'),cube:t('Cube','魔方'),airpods:t('Earbud','耳机')};
  const versions={seed:t('Original','初版'),w:t('W · First','W · 首轮'),final:t('U · Final','U · 终版')};
  select('task',t('Task','任务'),tasks.map(k=>[k,names[k]]),task);
  select('revision',t('Controller','控制器'),revisions.map(k=>[k,versions[k]]),revision);
  select('shift',t('RGB gain','RGB 增益'),[['heldout',t('Test gain','测试增益')],['unit',t('Gain ×1','增益 ×1')]],shift);
  select('layout',t('Held-out start','留出开局'),Array.from({length:1000},(_,i)=>[i+1,'#'+(i+1)]),layout);
  const size=panel.querySelector('.program-size');
  if(size)size.textContent=({seed:'4,955',w:'4,913',final:'4,856'})[revision]+' B';
  const push=task==='push',letters=push||task==='jepa';
  const h=letters||task==='pen'?480:720;
  const sensor=camera(panel,t,h);
  const mark=sourceTrace(panel,t,({seed:'seed.py',w:'round1/winner.py',final:'heldout/policy.py'})[revision],'arena.py');
  const jump=document.createElement('button'),indicator=document.createElement('span');
  jump.type='button';jump.className='kori-jump';jump.textContent=t('Jump to push','跳到扰动前');
  jump.onclick=()=>{jump.disabled=true;send('checkpoint')};
  indicator.className='piper-push';
  const info=panel.querySelector('.blurb');
  panel.querySelector('.bench').classList.add('gain','kori');
  info.textContent=t('Open the camera image to compare pixels before and after gain.',
    '点开相机画面，对照调整增益前后的像素。');
  function note(g){
    const gains=g.gains.map(x=>x.toFixed(3)).join(' / ');
    const compare=push?t('Compare controllers on the same push.','在相同扰动下切换控制器。'):
      letters?t('The wrist cameras can trigger a second look.','腕部相机可以触发重新观测。'):
      t('The policy uses a single head image.','策略只使用一张俯视图。');
    const counts=letters&&g.masks.length?g.masks.length===4?
      t('J/E/P/A pixels ','J/E/P/A 像素 ')+g.masks.join(' / '):
      t('Wrist mask ','腕部筛选 ')+g.masks[0]+t(' pixels',' 个像素'):compare;
    info.textContent=t('RGB gain ','RGB 增益 ')+gains+' · '+counts;
    info.title=t('Test seed ','测试种子 ')+g.seed;
  }
  return {
    liveSource:true,
    mount(){
      const box=panel.querySelector('.viewport');
      sensor.mount();box.append(indicator);indicator.hidden=true;
      if(push)box.append(jump);
    },
    hide(){sensor.hide()},
    paint(state){
      const g=state.gain;
      mark(g.lines,g.line);
      if(state.start&&state.source)panel.querySelector('.original-link').href=state.source;
      if(state.reset||state.start){sensor.clear();jump.disabled=false;indicator.title='';note(g)}
      if(state.checkpoint)jump.disabled=false;
      if(g.shot){
        note(g);
        const name={head:t('Head','俯视'),Lwrist:t('L wrist','左腕'),Rwrist:t('R wrist','右腕')}[g.shot.name];
        sensor.paint(g.shot,name+' · '+g.shot.at,g.gains);
      }
      jump.hidden=!push||g.step>=g.at-8||!!g.result;
      indicator.hidden=!push&&!g.result?.error;
      if(g.result?.error){
        const error=g.result.error;
        indicator.textContent=error.includes('missing perturbation')?t('Push check failed','扰动条件未满足'):
          error.includes('zero-size')?t('Empty mask','未筛选出像素'):
          error.includes('velocity/state')?t('State or speed limit','状态或速度超限'):
          error.includes('bad action')?t('Invalid target','目标无效'):
          error.includes('timeout')?t('Time limit','超时'):t('Stopped','运行中止');
        indicator.title=error;
      }
      else if(push)indicator.textContent=g.active?t('Push ','受推 ')+g.focus:g.jump!==null?
        g.focus+' · '+g.jump.toFixed(1)+' mm':g.step>=g.at?g.focus+' · '+t('moving','移动中'):
        t('Push ','推移 ')+g.focus+' · '+((g.at-g.step)/20).toFixed(1)+' s';
    }
  };
}
