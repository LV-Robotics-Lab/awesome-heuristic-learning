import {tracePanel} from '../trace-panel.js';
import {explain,link,brief} from './details.js';

const short=file=>file.includes('wrappers')?'TimeLimit':file.split('/').at(-1).replace(/\.py$/,'');
const lines=(files,op)=>files[op.file][op.line-1];
const names={
  reset:['Reset','初态'],setup:['Prepare','准备'],read:['Read o','读入 o'],sum:['sum','求和'],
  raw:['play','策略'],action:['Command','动作'],integrate:['Dynamics','动力学'],slope:['Derivative','导数'],
  rk4:['RK4','积分'],angle:['Wrap','转角'],terminal:['Height','高度'],state:['Sensor','传感器'],
  limit:['TimeLimit','时限'],reward:['Return','回报'],judge:['Verdict','判定']
};
const make=(name,s)=>{const e=document.createElement(name);if(s)e.textContent=s;return e};
function reveal(box,e){
  const b=box.getBoundingClientRect(),p=e?.getBoundingClientRect();
  if(!p||!b.height)return;
  if(p.top<b.top+3||p.bottom>b.bottom-3)box.scrollTop+=p.top-b.top-(b.height-p.height)*.5;
}

export function inspector(q,t,pretty,seek,pause,signal){
  const tabs=q('.version'),trace=q('.cg-trace'),scroll=q('.cg-scroll'),listing=q('.listing'),
    original=q('.cg-source'),select=q('.cg-source select'),editor=q('.cg-code'),guide=q('.cg-guide'),
    sourceLine=q('.cg-line'),reading=q('.cg-reading output'),why=q('.cg-reading p');
  let mode='trace',spec,k,files,main,current,pinned,shown,chosen=null;
  const rows=[];
  const sensors=make('aside'),grid=make('div');
  sensors.className='cg-sensors';scroll.append(sensors);
  sensors.append(make('b',t('Observation · highlighted inputs appear in the rule','观测向量 · 亮色项出现在策略公式中')),grid);
  function observe(v){
    const o=v.input||v.obs;
    if(grid.childElementCount!==o.length){
      grid.replaceChildren(...o.map(()=>{
        const card=make('div');
        card.append(make('small'),make('output'));
        return card;
      }));
    }
    for(let i=0;i<o.length;i++){
      const card=grid.children[i];
      card.classList.toggle('cg-used',spec.keysUsed.includes(i));
      card.firstChild.textContent='o['+i+'] · '+spec.keys[i];
      card.lastChild.textContent=brief(o[i],6);
      card.title=String(o[i]);
    }
  }
  const panel=tracePanel(scroll,t,(_,i,row)=>seek(row.index),{python:true,signal,note:t(
    'Paths are live Python frames. Repeated slopes are separate calls. Select a row to inspect the corresponding state.',
    '路径来自执行中的 Python 调用栈。每次积分导数求值独立记录。点选任一行可查看对应状态。')});

  function full(file,line){
    if(!files)return;
    if(shown!==file){
      shown=file;select.value=file;
      q('.cg-source a').href=link(file);
      const frag=document.createDocumentFragment();
      files[file].forEach((s,i)=>{
        const p=make('div'),no=make('b',String(i+1)),code=make('code');
        code.append(pretty(s));p.append(no,code);frag.append(p);
      });
      editor.replaceChildren(frag);editor.scrollTop=0;
    }
    chosen?.classList.remove('cg-here');
    chosen=editor.children[line-1];
    if(chosen){chosen.classList.add('cg-here');reveal(editor,chosen)}
  }

  function switchTo(which,jump=null){
    mode=which;
    for(const button of tabs.children)button.setAttribute('aria-pressed',String(button.dataset.pane===which));
    trace.hidden=which!=='trace';guide.hidden=which!=='explain';original.hidden=which!=='source';
    if(!current)return;
    if(which==='source'){
      pinned=jump?.file||main;
      full(pinned,jump?.line||1);
    }else if(which==='trace')paint(current);
  }
  for(const button of tabs.children)button.onclick=()=>{pause();switchTo(button.dataset.pane)};
  select.onchange=()=>{pause();pinned=select.value;full(pinned,1)};
  q('.cg-one').onclick=()=>{pause();switchTo('source')};
  sourceLine.onclick=()=>{if(current){pause();switchTo('source',current.op)}};

  function setup(key,description,task,bodies){
    k=key;spec=description;main=task+'.py';current=shown=chosen=null;
    files=Object.fromEntries(Object.entries(bodies).map(([file,body])=>[file,body.split('\n')]));
    select.replaceChildren(...Object.keys(files).map(file=>new Option(
      file.startsWith('gymnasium/')?t('Gym · ','环境 · ')+file.split('/').slice(-2).join('/'):file,file)));
    q('.cg-one code').replaceChildren(pretty(bodies[main]));
    q('.cg-one').setAttribute('aria-label',main+' · '+bodies[main]);
    const intro=make('h3',main+' · '+description.bytes+' B');
    guide.replaceChildren(intro);
    const pairs=[
      [t('What the program reads','策略读取哪些值'),description.read],
      [t('How it acts','如何选择动作'),description.act],
      [t('How to pass','怎样达标'),description.goal],
      [t('Starts to try','值得对比的开局'),description.demo],
      [t('Try one action','试改一步'),t(
        'The two outlines are computed from independent copies of the selected state. Only the amber copy gets your first command. Both copies then use the program. Neither changes the scored run.',
        '从所选状态复制两个独立环境。绿色按原策略执行，黄色只在首步改用你的指令，之后两边都继续用原策略。两个试验都不影响正式成绩。')],
      [t('Reading the trace','如何读轨迹'),t(
        'The trace shows selected executed lines. Inputs appear at call entry, results at return. Step advances one environment update. Call advances one observed operation. The slider inspects this run. Type a step number and press Go to compute up to it. Speed changes the display cadence only.',
        '仅展示已实际执行的关键行。调用入口显示输入，返回时显示结果。「单步」推进一个环境步，「调用」看下一个操作。滑块只回看本页已执行的步骤。输入步数点「前往」可算到该步。速度选择只改变显示节奏。')],
      [t('Test range','测试范围'),t(
        '300000–300499 are the 500 study starts. 1000–1049 are extra starts for comparison with other Classic controllers.',
        '300000–300499 为研究中的 500 个开局。1000–1049 为补充开局，可与经典控制页其他控制器比较。')]
    ];
    for(const [title,txt] of pairs)guide.append(make('h4',title),make('p',txt));
    const source=make('a',t('Published results','作者公布的结果')+' ↗');
    source.href=link('results/verified.json');source.target='_blank';source.rel='noopener noreferrer';guide.append(source);
    guide.scrollTop=0;
    if(mode==='source'){pinned=main;full(main,1)}

  }

  function renderRow(n){
    const el=make('div'),button=make('button'),pre=make('b'),code=make('code'),desc=make('small'),value=make('output');
    button.type='button';button.className='statement';button.append(pre,code);
    el.append(button);code.append(desc,value);
    button.onclick=()=>seek(Number(button.dataset.event));
    listing.append(el);rows.push(el);return el;
  }

  function paint(event){
    current=event;
    const {op,turn}=event,[value,text]=explain(op,k,spec,t);
    reading.textContent=value;reading.title=value;
    why.textContent=text;why.title=text;
    sourceLine.textContent=short(op.file)+' · L'+op.line;
    sourceLine.title=lines(files,op).trim();
    q('.cg-one').classList.toggle('cg-active',op.file===main);
    if(mode==='source'){
      if(pinned===op.file)full(op.file,op.line);
      return;
    }
    if(mode!=='trace')return;
    const index=event.index-turn.start;
    const history=turn.rows.slice(0,index+1);
    sensors.hidden=!['reset','setup','read','sum','raw'].includes(op.key);
    if(!sensors.hidden)observe(event.value);
    while(rows.length>history.length)rows.pop().remove();
    const values=[],visited=[];
    const seq=turn.seq+1;
    const ops=history.map(({op:line,index:id},i)=>{
      const row=rows[i]||renderRow(i);
      const btn=row.firstChild,code=btn.lastChild;
      const left=t(...names[line.key])+(line.k?' '+line.k:'');
      const val=explain(line,k,spec,t)[0];
      const label=short(line.file)+' · L'+line.line+'   '+lines(files,line).trim();
      if(btn.dataset.event!==String(id)||btn.title!==label||code.lastChild.textContent!==val){
        btn.firstChild.textContent=left;
        btn.title=label;btn.dataset.event=id;
        btn.setAttribute('aria-label',left+' · '+label+' · '+val);
        code.firstChild.textContent=label;
        code.lastChild.textContent=val;
      }
      row.classList.toggle('on',i===index);
      values.push(val);visited.push(seq);
      return {line:i,sourceLine:line.line,owner:line.path.join(' › '),value:val,index:id};
    });
    const label=turn.seq?t('Step ','第 ')+turn.seq+t('',' 步'):t('Reset','初态');
    const complete=['reward','setup','judge'].includes(op.key);
    panel.paint({trace:{seq,label,ops,visited,complete},values,line:index},true,rows,-1);
    if(!panel.expanded)reveal(scroll,rows[index]);
  }
  return {setup,paint,switchTo};
}
