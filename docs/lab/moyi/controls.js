import {menus} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js';
import manifest from './manifest.js';
import {verdict} from '../copula/notes.js';

const labels={
  disturb:['Push','推移'],pods:['Close lid','耳机合盖'],cube:['Turn cube','转魔方'],
  jepa:['Letters','拼字'],marker:['Markers','插笔']
};
const actions={
  51:['Align','对齐'],53:['Grip','夹住'],54:['Center','居中'],59:['Turn','转动'],
  62:['Release','松爪'],66:['Retract','撤回'],87:['Approach','接近'],95:['Replan','重新接近'],
  96:['Descend','下探'],98:['Grip','夹住'],99:['Lift','提起'],103:['Transfer','转移'],
  105:['Align','对齐'],106:['Place','放置'],108:['Release','松爪'],109:['Lift','提起'],
  110:['Retract','撤回'],113:['Reach behind lid','移至盖后'],114:['Push lid','推盖'],
  115:['Clear lid','撤回'],117:['Release','松爪'],118:['Settle','静置']
};
export function settings(params){
  const task=Object.hasOwn(labels,params.get('task'))?params.get('task'):'disturb';
  const i=Number(params.get('layout'));
  return {task,layout:Number.isInteger(i)&&i>=1&&i<=manifest.seeds[task].length?i:1,shifted:params.get('shift')==='5'};
}
export function controls(ctx){
  const {panel,t,options,send,reload}=ctx;
  const {task,layout,shifted}=options,all=manifest.seeds[task],seed=all[layout-1];
  const mark=sourceTrace(panel,t,'policy.py');
  const pick=menus(ctx,(key,value)=>{
    const url=new URL(location.href);
    url.searchParams.set(key==='revision'?'shift':key,value);
    url.searchParams.delete('line');
    history.replaceState(null,'',url);
    reload();
  });
  pick('task',t('PiPER task','PiPER 任务'),Object.entries(labels).map(([id,p])=>[id,t(...p)]),task);
  pick('revision',t('Initial offset of each object','各物体的初始位置偏移'),
    [['0',t('Original','原开局')],['5',t('+5 mm','偏移 5 mm')]],shifted?5:0);
  const select=pick('layout',t('Paired start','成对开局'),all.map((k,i)=>[i+1,'#'+(i+1)]),layout);
  select.title=t('Seed ','种子 ')+seed;
  const push=task==='disturb',lid=task==='pods',cube=task==='cube';
  const letters=push||task==='jepa';
  panel.querySelector('.bench').classList.add('moyi');
  panel.querySelector('.blurb').textContent=push?t(
    'PiPER compares the letters before and after each reach. If one slips over 10 mm along an axis, the arm retargets it or moves it to the front of the queue. Try starts #1 and #2.',
    'PiPER 在每次接近前后对比字母的位置。任一轴移动超过 10 毫米，就重新瞄准或插到待办队列首位。试试开局 #1 和 #2。'):
    lid?t('The arm seats the earbud, reaches behind a passive lid and pushes it shut. It must touch the lid when the bud is within 4 mm and finish within 4° of closed.',
      '机械臂放好耳机，再绕到盒盖后方把它推上。触盖时耳机距目标须小于 4 毫米，最终盖角偏差须在 4° 以内。'):
    cube?t('Both arms grip the cube and bring it toward the center. The right wrist turns one layer while the left arm holds the core.',
      '双臂夹住魔方并移向中心。左臂稳住主体，右腕旋转一层。'):
    letters?t('For each letter, the controller rotates the grasp offset into the world frame and solves for a new wrist angle.',
      '每抓一个字母，程序都先把抓取偏移转到世界坐标系，再求腕部角度。'):
    t('The left and right arms each pick up one marker and rotate it upright. They have to release them in order and avoid the cup.',
      '左右两臂各拿一支笔，转到竖直方向，依次插入杯中。机械臂本身不能碰杯子。');
  const badge=document.createElement('div'),jump=document.createElement('button');
  badge.className='table-status moyi-phase';
  jump.className='moyi-jump';jump.type='button';
  jump.textContent=push?t('Find replan','定位重规划'):lid?t('Lid contact','定位触盖'):
    cube?t('Start turn','定位旋转'):t('First grip','定位夹取');
  jump.title=t('Restart and pause at this event','从开局重算并暂停在这一步');
  jump.onclick=()=>{jump.disabled=true;send('checkpoint')};
  return {
    liveSource:true,
    mount(){panel.querySelector('.viewport').append(badge,jump)},
    paint(s){
      const a=s.moyi;
      mark(a.path,a.at);
      if(s.reset||s.checkpoint)jump.disabled=false;
      jump.hidden=!!s.score||!!s.checkpoint;
      const item=letters&&s.phase!=='done'?'JEPA'[s.item]+' · ':'';
      const phase=t(...(actions[a.segment]||['Start','开局']));
      const notice=s.push?t('Pushing ','正在推 ')+s.push:
        s.checkpoint&&push?(a.target===s.item?t('Retarget · ','重新瞄准 · '):t('Queue first · ','插回队首 · '))+a.change:
        s.checkpoint&&lid?t('Lid contact','机械臂触盖'):null;
      badge.textContent=s.score?verdict(s.score,t):notice||item+phase;
      badge.classList.toggle('warning',!!notice||s.score?.passed===false);
      badge.dataset.step=s.piperStep;
      badge.dataset.source=a.at?.line??'';
    }
  };
}
