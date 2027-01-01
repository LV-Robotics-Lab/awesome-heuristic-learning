// These four Python samples are used only in the comparison panel. The worker
// receives a step number and restarts the original policy on the selected seed.
import {checkpoints} from './checkpoints.js';
import {draw} from './forecasts.js';

const keys=Object.keys(checkpoints);
const fmt=x=>Math.abs(x)<.0001&&x!==0?x.toExponential(2):x.toFixed(4);
const difference=(a,b)=>a.map((v,i)=>Math.abs(v-b[i]));
function value(cell,x,precise){
  cell.textContent=fmt(x);cell.title=String(x);
  if(precise){
    const full=document.createElement('span');
    full.textContent=String(x);full.className='cpg-precise';
    const compact=document.createElement('span');
    compact.textContent=fmt(x);compact.className='cpg-compact';
    cell.replaceChildren(full,compact);
  }
};

export function compareSteps(parent,t,seek,clear){
  const text={
    state:t('In our Chrome test, the first state difference appeared here. Both controllers still issued identical commands.',
      '在我们的 Chrome 测试中，状态在这一步首次出现微小差异。此时两个控制器的指令仍然相同。'),
    action:t('Chrome first issued a different command here. Given the same readings, all 6,000 motor values matched Python.',
      '在我们的测试中，Chrome 在这一步首次发出不同指令。给定相同观测后，全部 6,000 个指令分量都与 Python 一致。'),
    threshold:t('In our Chrome test, a motor difference first exceeded 0.00001 here. Contacts can amplify small differences in motion.',
      '在我们的 Chrome 测试中，电机指令差异在这一步首次超过 0.00001。接触会放大微小的运动差异。'),
    end:t('Each walker acted on its own observations. After eight seconds the two horizontal positions differ by ',
      '两次仿真各自依据自己的观测做决策。八秒后，水平位置相差 ')
  };
  const figure=label=>'<div><b>'+label+'</b>'+
    '<svg viewBox="0 0 256 188" role="img" aria-label="'+label+'">'+
    '<path d="M0 174H256" stroke="#84958e"/><g stroke="#84958e" stroke-width="1.35"></g>'+
    '<g fill="none" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">'+
      '<path stroke="#82a3ae"/><path stroke="#ff9056"/><path stroke="#f1f6f3"/></g></svg>'+
    '<output></output></div>';
  const native=t('Native Python','原生 Python'),here=t('This browser','当前浏览器');
  const joint=[t('R hip','右髋'),t('R knee','右膝'),t('R ankle','右踝'),t('L hip','左髋'),t('L knee','左膝'),t('L ankle','左踝')];
  const state=[t('Torso x','躯干 x'),t('Height','高度'),t('Pitch','俯仰'),...joint];
  const row='<tr><th scope="row"></th><td></td><td></td><td></td></tr>';
  parent.innerHTML='<header>'+
    '<button data-prev aria-label="'+t('Previous step of interest','上一个对比点')+'">‹</button>'+
    '<select aria-label="'+t('Compare at step','对比步数')+'"></select>'+
    '<button data-next aria-label="'+t('Next step of interest','下一个对比点')+'">›</button>'+
    '<button data-close aria-label="'+t('Close comparison','关闭对比')+'">×</button></header>'+
    '<div class="cpg-pair">'+figure(native)+figure(here)+'</div>'+
    '<table><thead><tr><th>'+t('Largest gap','最大差异')+'</th><th>'+t('Python','原生')+'</th><th>'+t('Here','当前')+'</th><th>|Δ|</th></tr></thead>'+
      '<tbody>'+row+row+'</tbody></table><p role="status"></p>';
  const get=selector=>parent.querySelector(selector),select=get('select');
  const prev=get('[data-prev]'),next=get('[data-next]'),close=get('[data-close]');
  const poses=parent.querySelectorAll('.cpg-pair>div'),rows=parent.querySelectorAll('tbody tr');
  const note=get('p');
  let pending;
  for(const key of keys){
    const n=checkpoints[key].step;
    select.add(new Option(t('Step '+n,'第 '+n+' 步')+' · '+(.008*n).toFixed(3)+' s',key));
  }
  function hide(){pending=null;parent.hidden=true}
  function show(key){
    if(!Object.hasOwn(checkpoints,key)||pending)return;
    pending=key;
    prev.disabled=next.disabled=select.disabled=true;
    select.value=key;
    note.textContent=t('Simulating from seed 1004…','正在从种子 1004 重新运行…');
    seek('drift-'+key,checkpoints[key].step);
  }
  function paint(s){
    if(!pending||!s.sample||s.steps!==checkpoints[pending].step)return;
    const key=pending,point=checkpoints[key],i=keys.indexOf(key);
    pending=null;
    for(const [j,data] of [point.state,s.sample].entries()){
      draw(poses[j].querySelector('svg'),data);
      poses[j].querySelector('output').textContent='x '+data[0].toFixed(4)+' m';
    }
    const largest=(r,a,b,label)=>{
      const dif=difference(a,b),gap=Math.max(...dif),j=dif.indexOf(gap);
      r.cells[0].textContent=label(j);
      const precise=gap!==0&&fmt(a[j])===fmt(b[j]);
      value(r.cells[1],a[j],precise);value(r.cells[2],b[j],precise);value(r.cells[3],gap);
    };
    largest(rows[0],point.state,s.sample,j=>{
      const k=j%9;
      const unit=j<9?(k<2?'m':'rad'):(k<2?'m/s':'rad/s');
      return state[k]+' · '+unit;
    });
    largest(rows[1],point.motors,s.command,j=>t('Motor · ','电机 · ')+joint[j]);
    prev.disabled=i===0;next.disabled=i===keys.length-1;
    select.disabled=false;
    note.textContent=text[key]+(key==='end'?fmt(Math.abs(point.state[0]-s.sample[0]))+t(' m.',' 米。'):'');
    parent.hidden=false;
    select.focus({preventScroll:true});
  }
  select.onchange=()=>show(select.value);
  prev.onclick=()=>show(keys[select.selectedIndex-1]);
  next.onclick=()=>show(keys[select.selectedIndex+1]);
  close.onclick=()=>{hide();clear();parent.closest('.stage')?.querySelector('[data-report]')?.focus({preventScroll:true})};
  parent.onkeydown=event=>{if(event.key==='Escape'){event.stopPropagation();close.click()}};
  return {paint,show,hide};
}
