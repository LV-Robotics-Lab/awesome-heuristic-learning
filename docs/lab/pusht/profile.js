import {golf} from '../push-golf/profile.js';
import {createHistory,describe,skill} from './timeline.js';

const github='https://github.com/Chorispora/pusht-2kb';
const sample=[1134607354,1746676748,83292262,707123806,469200616];
const inRange=n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff;

function drawContacts(canvas,s){
  // All point projections are captured from c, h and Q at the scoring
  // statement. They never go back into the observation buffer.
  if(!s.points||s.op.key==='step')return;
  const c=canvas.getContext('2d');
  c.save();
  c.setTransform(canvas.width/512,0,0,canvas.height/512,0,0);
  const circle=([x,y],r,fill,stroke,w)=>{
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);
    if(fill){c.fillStyle=fill;c.fill()}
    c.lineWidth=w;c.strokeStyle=stroke;c.stroke();
  };
  if(s.route){
    c.strokeStyle='#926516';c.lineWidth=2.7;c.setLineDash([5,5]);c.beginPath();
    c.moveTo(...s.guess);c.lineTo(...s.route);c.stroke();c.setLineDash([]);
    circle(s.route,4.8,'#ffeaa2','#9e6a0b',1.9);
  }
  s.points.forEach((p,i)=>{
    if(i!==s.selected)circle(p,3.6,s.scores[i]>0?'#f2c255':'#fffdf1','#765323',1.4);
  });
  if(s.selected!=null){
    const p=s.points[s.selected];
    circle(p,8.5,'#ffcc31','#56350d',2.2);circle(p,5,'#74410f','#ffffdf',2.3);
  }
  c.restore();
}

function showScores(s,table,wait,t){
  table.hidden=!s.scores;
  wait.hidden=!!s.scores;
  if(!s.scores)return;
  const scale=Math.max(1,...s.scores.map(Math.abs));
  for(const [i,value] of s.scores.entries()){
    let row=table.children[i];
    if(!row){
      row=document.createElement('div');
      row.innerHTML='<b></b><span class="pt-range"><i></i></span><code></code><small></small>';
      row.children[0].textContent='Q'+i;
      table.append(row);
    }
    const selected=s.selected===i;
    row.className=selected?'pcp-current':'';
    row.style.order=selected?'-1':'0';
    const bar=row.querySelector('i');
    const span=50*value/scale;
    bar.style.left=(50+Math.min(0,span))+'%';
    bar.style.width=Math.abs(span)+'%';
    bar.style.backgroundColor=selected?'#ffd365':value>0?'#89caa1':'#90aecf';
    row.children[2].textContent=value.toFixed(2);
    row.children[3].textContent=selected?t('Chosen','选中'):'';
    row.title='g['+i+'] = '+value;
  }
}

function style(){
  if(document.getElementById('pt-style'))return;
  const link=document.createElement('link');
  link.id='pt-style';link.rel='stylesheet';
  link.href=new URL('./view.css',import.meta.url).href;
  document.head.append(link);
}

function seedMenu(picker,seed,t){
  const group=(name,items)=>{
    const g=document.createElement('optgroup');
    g.label=name;
    for(const n of items)g.append(new Option(String(n),String(n)));
    picker.append(g);
  };
  group(t('Public seeds','公开种子'),Array.from({length:500},(_,i)=>1000+i));
  group(t('Additional samples','附加样本'),sample);
  if(!(seed>=1000&&seed<1500)&&!sample.includes(seed))
    group(t('From this link','链接指定'),[seed]);
}

export function pushT(q,t,switchPush){
  style();
  const params=new URL(location.href).searchParams;
  const tiny=params.get('pushPolicy')==='2032';
  const select=document.createElement('select');
  select.className='pt-method';
  select.setAttribute('aria-label',t('Push-T controller','Push-T 控制器'));
  select.append(new Option('Pixel Code','pixel'),new Option('2,032 B','2032'));
  const variant=params.get('pushPolicy');
  const group=document.createElement('optgroup');
  group.label='Policy Golf';
  group.append(new Option('360 B · RGB','360'),new Option('257 B · XYθ','257'),
    new Option(t('283 B · Hold','283 B · 保持'),'283'));
  select.append(group);
  select.value=tiny?'2032':'pixel';
  select.title=tiny?'Chorispora · RGB · gym-pusht 0.1.8':'Pixel Code Policy · RGB + XY · gym-pusht 0.1.5';
  select.onchange=()=>switchPush(select.value);
  const summary=document.createElement('span');
  summary.className='pt-kind';
  summary.textContent=tiny?t('Chorispora · RGB only','Chorispora · 仅 RGB'):'RGB + XY';
  q('.pcp-author').replaceWith(select,summary);
  if(['360','257','283'].includes(variant)){
    select.value=variant;
    select.title='Policy Golf · '+variant+' B · gym-pusht 0.1.8';
    summary.textContent=variant==='360'?'RGB + XY':variant==='257'?t('State','五维状态'):t('State · 300','状态 · 300 步');
    return golf(q,t,switchPush,Number(variant));
  }
  if(!tiny)return null;

  q('.pcp').dataset.pushPolicy='2032';
  const set=(selector,message)=>{q(selector).textContent=message};
  set('.pcp-waiting span',t(
    'Loading the original Python from GitHub. Its length and SHA-256 are checked before it runs here.',
    '从 GitHub 读取原始 Python 文件。先校验长度与 SHA-256，再在本机运行。'));
  set('.pcp-status small',t('Decision','决策'));
  set('.pcp-disc small',t('Sim XY','仿真 XY'));
  const mask=q('.pcp-channel button:last-child');
  mask.textContent=t('Mask','掩码');
  mask.title=t('T pixels selected by see()','see() 选中的 T 块像素');
  mask.setAttribute('aria-label',mask.title);
  set('[data-pcp-view="targets"]',t('Scores','评分'));
  set('.pcp-targets p',t(
    'Raw push scores g for the 21 contacts. Selection also uses distance and leverage. The controller can retain a contact for several frames.',
    '21 个候选接触点的原始得分 g。选点还考虑距离和力臂，同一接触点可连续保留多帧。'));
  set('.pcp-wait',t('Waiting for the contact scores.','等待程序算出各点得分。'));
  const one=q('.pcp-call');
  one.title=t('Step one executed operation','前进到下一次实际执行的操作');
  one.setAttribute('aria-label',one.title);
  set('.pcp-call span',t('Step','单步'));
  set('.pcp-command span',t('Target','指令'));
  set('.lab-caption',t(
    'Chorispora · RGB only. The inset shows the frame used for this target. Gold marks the chosen contact. Seeds use gym-pusht 0.1.8, so the same number starts differently in Pixel Code.',
    'Chorispora 只读 RGB。小图保留本次决策输入，金圈标出选中的接触点。此处用 gym-pusht 0.1.8，相同种子在 Pixel Code 中的开局会不同。'));
  const clip=document.createElement('a');
  clip.href='https://x.com/Chorispto/status/2138340203630833729';
  clip.target='_blank';clip.rel='noopener noreferrer';clip.className='upstream';
  clip.textContent=t('Author video','作者原片')+' ↗';
  q('.notes').replaceWith(clip);
  q('.original-link').href=github+'/tree/9b5017e0ac0fa9cf8ccd01a7db40249783275dad';
  return {
    worker:new URL('./worker.js',import.meta.url),createHistory,describe,skill,drawContacts,
    inside:inRange,seedMenu,
    commands:(s,table,wait)=>showScores(s,table,wait,t),
    source:github+'/blob/',
    note:t('Rows show selected executed statements, yields and returns in this decision. The path is the Python stack. Select a visit to restore that moment.',
      '按本轮实际顺序展示关键语句、生成器交出值与函数返回。路径来自 Python 调用栈，点选可还原当时的画面。'),
    progress:stage=>stage==='packages'?t('Loading NumPy…','正在加载 NumPy…'):
      t('Launching the verified controller…','正在启动已校验的控制器…'),
    fail:()=>{
      const retry=document.createElement('button');
      retry.type='button';retry.className='pt-retry';
      retry.textContent=t('Retry','重试');retry.onclick=()=>switchPush('2032');
      q('.pcp-waiting').append(retry);
    }
  };
}
