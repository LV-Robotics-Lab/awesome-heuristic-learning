import {paired} from './paired.js';
import {menus} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import {settings,tasks} from './settings.js';
import {phases} from './trace.js';
export {settings};

export function controls(ctx){
  const {panel,t,options,reload,send}=ctx;
  const {task,revision,layout}=options,cfg=tasks[task];
  const single=revision==='single',modified=t('Edited','消融代码');
  const mark=sourceTrace(panel,t,single?'single.py':'arm.py');
  if(single)panel.querySelector('[data-version=raw]').textContent=modified;
  const pick=menus(ctx,(key,value)=>{
    const u=new URL(location.href);
    u.searchParams.set('task',task);
    u.searchParams.set('layout',String(layout));
    u.searchParams.set('revision',revision);u.searchParams.delete('line');
    if(key==='task'){u.searchParams.delete('revision');u.searchParams.delete('layout')}
    u.searchParams.set(key,value);
    const next=settings(u.searchParams);
    for(const name of ['task','layout','revision'])u.searchParams.set(name,next[name]);
    history.replaceState(null,'',u);reload();
  });
  pick('task',t('Fetch task','Fetch 任务'),Object.entries(tasks).map(([id,c])=>[id,t(...c.label)]),task);
  const versions=Object.entries(cfg.versions).map(([id,text])=>[id,t(...text)]);
  if(task==='slide'&&paired.includes(layout))versions.push(['single',t('8* · Single','8* · 单击')]);
  pick('revision',t('Controller version','控制器版本'),versions,revision);
  const starts=single?paired:Array.from({length:cfg.count},(_,i)=>i+1);
  pick('layout',t('Initial seed','初始种子'),starts.map(n=>[n,'#'+(cfg.seed+n-1)]),layout);
  if(!document.getElementById('fetch-style')){
    const link=document.createElement('link');
    link.id='fetch-style';link.rel='stylesheet';link.href=new URL('./style.css',import.meta.url);
    document.head.append(link);
  }
  panel.querySelector('.bench').classList.add('fetch-arm');
  const seed=cfg.seed+layout-1;
  const blurb=task==='slide'?t(
    'On seed 60014, version 8 taps the puck, measures its new direction and strikes again. Try version 1 from the same spot. The puck must finish less than 50 mm from the target.',
    '在种子 60014 上，版本 8 先轻敲滑盘，重新瞄准，再击打。切到版本 1 可对照同一开局。第 50 步时滑盘须距目标小于 50 毫米。'):
    task==='push'?t(
    'On seed 20084, compare pushing directly, one axis at a time and slowing down near the goal. Watch which face the gripper approaches next. The final distance must be under 50 mm.',
    '在种子 20084 上，对照直推、分轴推动和接近目标时减速。观察夹爪下一次会从哪一面接近。末步距离须小于 50 毫米。'):t(
    'On seed 20010 both versions lift the cube into the target. Compare when each arrives. Version 1 starts moving sideways earlier. The final 3D distance must be under 50 mm.',
    '在种子 20010 上，两种策略都能把方块送进目标。对照首次达标步数，观察版本 1 如何提前横移。末步三维距离须小于 50 毫米。');
  const edgeCase=task==='slide'&&((revision==='1'&&seed===60424)||(revision==='8'&&seed===60138));
  const note=t('The study records a miss on this shot. The browser check ended inside the 50 mm target. Small changes in contact alter the puck trajectory.',
    '原实验中这一击末步未达标，浏览器核验时则落在 50 毫米范围内。接触时的微小差异会影响滑盘轨迹。');
  const other=task==='slide'?t(
    'Compare versions 1 and 8 on seed '+seed+'. Watch how shot angle changes the power. Version 8 can tap, wait and aim again on long shots. The puck must finish under 50 mm from the target.',
    '用种子 '+seed+' 对照版本 1 和 8。观察角度怎样影响击打力度。遇到某些长距离开局，版本 8 会先轻敲，等待后再瞄准。末步目标距离须小于 50 毫米。'):
    task==='push'?t(
    'On seed '+seed+', compare a direct push with two controllers that choose a face of the block. Version 3 slows near the goal. The last step must be under 50 mm from the target.',
    '在种子 '+seed+' 上，对照直接推和沿方块的面分轴推动。版本 3 靠近目标时还会减速。末步目标距离须小于 50 毫米。'):t(
    'Compare the two lifts on seed '+seed+'. Watch the first hit and count how many steps the object spends within the target. Success requires a final 3D distance below 50 mm.',
    '在种子 '+seed+' 上，对照两种搬运策略。观察首次达标步数和物体在目标范围内的总步数。末步三维距离须小于 50 毫米。');
  const local=t('8* is a local ablation on 52 paired starts. It switches off the tap at line 193. Compare with version 8 on the same seed and watch where the puck stops.',
    '8* 为本地消融实验，仅含 52 个配对开局。第 193 行关闭轻敲。切回版本 8，在相同开局上对照滑盘最后停在哪里。');
  panel.querySelector('.blurb').textContent=single?local:edgeCase?note:layout===cfg.layout?blurb:other;
  const status=document.createElement('span'),jump=document.createElement('button');
  status.className='fetch-state';jump.className='fetch-jump';jump.type='button';
  jump.textContent=task==='slide'?t('Find shot','定位击打'):task==='push'?t('Find push','定位推块'):t('Find grip','定位抓取');
  jump.title=t('Run from reset to the first matching command, or the end if it never occurs',
    '从初始状态运行到首次对应指令，若没有匹配则运行到结束');
  jump.onclick=()=>{jump.disabled=true;send('checkpoint')};
  return {
    liveSource:true,
    mount(){panel.querySelector('.viewport').append(status,jump)},
    hide(){},
    paint(s){
      const a=s.fetch;
      mark(a.path,a.at);
      if(single&&!panel.querySelector('.compact').hidden)panel.querySelector('.watch span').textContent=modified;
      if(s.reset||s.checkpoint)jump.disabled=false;
      jump.hidden=a.found||a.clock===50;
      status.classList.toggle('reached',a.ok);
      const label=a.clock===50?(a.ok?t('Success','成功'):t('Miss','未达标')):t(...phases[a.phase]);
      status.textContent=label+'  ·  '+a.hits+t(' hits',' 步达标');
    }
  };
}
