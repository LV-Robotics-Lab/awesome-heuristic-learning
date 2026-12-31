import {historyFor,describe,skill} from './timeline.js';
import {drawContacts} from './graphics.js';
import {experiment} from './trial.js';
import {scores,highlight,annotate} from './scores.js';

const github='https://github.com/tantansir/policy-golf';
const pin='27be6f38f7f6bae18d95d5cf1020db3eb769c311';
const inside=n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff;

function style(){
  if(document.getElementById('pg-style'))return;
  const link=document.createElement('link');
  link.id='pg-style';link.rel='stylesheet';
  link.href=new URL('./view.css',import.meta.url).href;
  document.head.append(link);
}

function seedMenu(picker,seed,t,hold){
  function group(name,items){
    const g=document.createElement('optgroup');
    g.label=name;
    for(const n of items)g.append(new Option(String(n),String(n)));
    picker.append(g);
  }
  const held=t('Hold to step 300','保持至第 300 步'),extra=t('Matched starts','同起点对照');
  const series=start=>Array.from({length:500},(_,i)=>start+i);
  if(hold)group(held,series(100000));
  group(hold?extra:t('Published test','公开测试'),series(300000));
  if(!hold)group(extra,series(100000));
  if(!(seed>=300000&&seed<300500)&&!(seed>=100000&&seed<100500))group(t('From this link','链接指定'),[seed]);
}

function sensor(q,t,vision){
  const wrap=q('.pcp-camera'),inset=q('.pcp-input');
  if(!vision){
    wrap.setAttribute('aria-label',t('Five policy inputs','五项策略输入'));
    q('.pcp-channel').hidden=inset.hidden=true;
    const view=document.createElement('div');
    view.className='pg-state';
    for(const key of ['x','y','X','Y','t']){
      const line=document.createElement('div');
      line.innerHTML='<b></b><code></code>';
      line.firstElementChild.textContent=key;
      view.append(line);
    }
    wrap.prepend(view);
    q('.pcp-camera small').firstChild.data=t('Input ','输入 ');
    return s=>{
      for(let i=0;i<5;i++){
        const node=view.children[i].lastElementChild;
        node.textContent=s.observation[i].toFixed(i===4?4:2);
        node.title=[t('Disc X','盘 X'),t('Disc Y','盘 Y'),t('Block X','块 X'),
          t('Block Y','块 Y'),t('Angle in radians','角度，弧度')][i]+' = '+s.observation[i];
      }
    };
  }
  const mask=q('.pcp-channel button:last-child');
  mask.textContent=t('Mask','掩码');
  mask.title=t('Pixels with all channels below 185','三个通道都小于 185 的像素');
  mask.setAttribute('aria-label',mask.title);
  const details=document.createElement('output');
  details.className='pg-rgb';
  details.hidden=true;
  wrap.append(details);
  let packet,cell;
  function inspect(){
    if(!cell||!packet?.input)return;
    const [x,y]=cell,i=y*96+x;
    const value=Array.from(packet.input.slice(i*3,i*3+3));
    details.hidden=false;
    details.textContent='['+x+','+y+'] '+value.join(' ')+(packet.evidence?(packet.evidence[i]?' ✓':' ×'):'');
    details.title=details.textContent;
  }
  inset.tabIndex=0;
  inset.setAttribute('aria-label',t('RGB input. Use arrow keys or click to inspect.','原始输入，点选或按方向键检查像素。'));
  inset.onpointerdown=event=>{
    const box=inset.getBoundingClientRect(),p=x=>Math.max(0,Math.min(95,Math.floor(96*x)));
    cell=[p((event.clientX-box.left)/box.width),p((event.clientY-box.top)/box.height)];
    inspect();
  };
  inset.onkeydown=e=>{
    if(e.key==='Escape'){cell=null;details.hidden=true;e.stopPropagation();return}
    const move={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(!move)return;
    e.preventDefault();
    cell=(cell||[48,48]).map((v,i)=>Math.max(0,Math.min(95,v+move[i])));
    inspect();
  };
  return s=>{
    if(s.invalid&&!packet?.invalid&&s.evidence){
      const active=s.evidence.indexOf(255);
      if(active>=0)cell=[active%96,Math.floor(active/96)];
    }
    packet=s;inspect();
  };
}

export function golf(q,t,switchPush,n){
  style();
  const root=q('.pcp'),vision=n===360,hold=n===283;
  root.classList.add('pg');root.dataset.pushPolicy=String(n);
  const set=(css,text)=>{q(css).textContent=text};
  const picker=q('.seed select');
  const loading=t('Reading the initial observation…','正在读取初始观测…');
  set('.pcp-waiting span',t('Checking the original Python program and starting NumPy and Chipmunk locally.',
    '校验原始 Python 程序，在本机启动 NumPy 和 Chipmunk。'));
  set('.pcp-status small',t('Decision','决策'));
  set('.pcp-disc small',t('Disc now','当前盘坐标'));
  set('.pcp-goal small',t('Command','实际指令'));
  set('.pcp-steps small',t('Step','步数'));
  set('.pcp-command span',t('Action','动作'));
  set('.pcp-call span',t('Step','单步'));
  q('.pcp-call').title=t('Inspect the next executed operation','查看下一项已执行操作');
  q('.pcp-call').setAttribute('aria-label',q('.pcp-call').title);
  set('[data-pcp-view="targets"]',t('Scores','候选评分'));
  set('.pcp-wait',t('No candidate yet. Step through play to see the scores.','尚未计算候选，单步执行 play 可查看评分。'));
  set('.pcp-why',t('Load the verified controller and reset the selected seed.','加载已校验的控制器，按选定种子初始化仿真。'));
  set('.lab-caption','Policy Golf · '+(vision?t('RGB + disc XY. The dashed T is estimated. Gold marks the chosen contact.',
    '只读 RGB 和盘坐标，虚线 T 是估计位姿，金圈为所选接近点。'):hold?
    t('Five inputs. Only step 300 counts. Compare the first crossing and final overlap on seed 100468.',
      '五项状态输入，只看第 300 步。选 100468 可对比首次过线和终局覆盖率。'):
    t('Five inputs. Gold marks the winning contact. The first overlap above 95% ends the test.',
      '五项状态输入，金圈为所选接近点。覆盖率首次严格大于 95% 时停止。'))+' '+
    t('Try a push compares two actions off the record.', '试推可对比两条动作，不计入判定。'));
  q('.notes').remove();
  q('.original-link').href=github+'/tree/'+pin;
  const bar=document.createElement('div');
  bar.className='pg-tools';
  bar.innerHTML='<button type="button" class="pg-try" aria-pressed="false"></button><select class="pg-examples"></select>'+
    '<button type="button" class="pg-jump"></button><button type="button" class="pg-end"></button>';
  q('.measure').before(bar);
  const examples=q('.pg-examples'),finish=q('.pg-end'),jump=q('.pg-jump');
  const quick=t('Examples','示例');
  examples.setAttribute('aria-label',t('Example seeds','典型种子'));
  examples.append(new Option(quick,''));
  const list=hold?[100468,100098,100026,100107,100000,300000,300105]:vision?
    [300455,300269,300326,300486,300000,100468]:[300360,300114,300455,300269,300000,100468];
  for(const k of list)examples.append(new Option('#'+k,String(k)));
  set('.pg-try',t('Try a push','试推一步'));
  finish.textContent=t('To end','到终局');
  finish.title=t('Compute or revisit the final command','计算或查看最后一条指令');
  jump.hidden=!hold;
  jump.title=t('Compute or revisit the first overlap above 95%','计算或查看首次覆盖率大于 95% 的位置');
  jump.setAttribute('aria-label',jump.title);
  const show=sensor(q,t,vision);
  const test=experiment(q,t);
  const disc=q('.pcp-disc b');
  const paint=s=>{
    show(s);
    const [x,y,vx,vy]=s.physical;
    disc.title='x '+x+' · y '+y+' · vx '+vx+' · vy '+vy;
    q('.pcp-goal b').title=s.target?.join(', ')||'';
    q('.pcp-score').classList.toggle('pg-over',s.coverage>.95);
  };
  let host;
  function connect(api){
    host=api;test.connect(api);
    jump.onclick=()=>{
      const s=api.current();
      if(!s)return;
      if(s.first)api.seek(api.log.findIndex(x=>x.first>0));
      else api.request('cross');
    };
    finish.onclick=()=>{
      if(api.log.at(-1)?.end)api.seek(api.log.length-1);
      else api.request('end');
    };
    examples.onchange=()=>{
      if(!examples.value)return;
      picker.value=examples.value;
      examples.value='';
      api.change();
    };
  }
  function controls(s,running,blocked){
    test.controls(s,running,blocked);
    examples.disabled=!s;
    finish.disabled=!s||!!s.end;
    jump.disabled=!s||!!s.end&&!s.first;
    if(hold)jump.textContent=s?.first?t('First #','首次 #')+s.first:t('Find >95%','首次过线');
    root.dataset.first=String(s?.first||0);
  }
  const commands=scores(q,t,({s,i})=>{
    host.stop();
    // RGB computes all six candidates in one NumPy expression.
    const want=s.vision?(s.selected==null?'need':'rank'):i<0?'idle':'candidate';
    const last=host.cursor();
    for(let j=s.start;j<=last;j++){
      const op=host.log[j].op;
      if(op.key===want&&(want!=='candidate'||op.data[0]===i)){host.seek(j);break}
    }
  });
  return {
    worker:new URL('./worker.js?bytes='+n,import.meta.url),
    createHistory:()=>historyFor(n),describe,skill,drawContacts,highlight,annotate,
    inside,defaultSeed:hold?100000:300000,seedMenu:(picker,seed,t)=>seedMenu(picker,seed,t,hold),
    source:github+'/blob/',commands,connect,controls,paint,trial:test.trial,loading,
    note:t('This call stack comes from Python. Each row is a captured argument, local value, yield or return. Select one to inspect the corresponding scene.',
      '调用栈来自 Python 实际执行。每行记录实参、局部值、生成器产出或返回值，点选可查看当时的场景。'),
    progress:stage=>stage==='packages'?t('Loading NumPy…','正在加载 NumPy…'):
      t('Starting the verified policy…','启动已校验的策略…'),
    fail(){
      const button=document.createElement('button');
      button.type='button';button.className='pt-retry';
      button.textContent=t('Retry','重试');button.onclick=()=>switchPush(String(n));
      q('.pcp-waiting').append(button);
    }
  };
}
