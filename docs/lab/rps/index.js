import {game,names,upstream,revision} from './core.js';
import {program} from './program.js';
import {hand,lock,unknown} from './hands.js';

const asset=name=>new URL('./'+name,import.meta.url);
const text=(el,value)=>{if(el.textContent!==String(value))el.textContent=String(value)};
const hex=value=>'0x'+value.toString(16).toUpperCase().padStart(2,'0');

export async function mount(context){
  const {panel,signal,svg,tr:t}=context;
  const css=asset('style.css');
  if(![...document.styleSheets].some(s=>s.href===css.href)){
    const link=document.createElement('link');link.rel='stylesheet';link.href=css;document.head.append(link);
  }
  const response=await fetch(asset('rps.bin'),{signal});
  if(!response.ok)throw Error('rps.bin HTTP '+response.status);
  const data=new Uint8Array(await response.arrayBuffer());
  if(data.length!==1)throw Error('Expected one-byte model');
  if(signal.aborted)return;
  const session=game(t,data[0]);
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const choices=names(t);
  const views=[['trace',t('Live trace','逐行执行')],['guide',t('Explain','讲解')],['raw',t('Original','原始代码')]];
  const strategies=[['',t('Play yourself','亲自出拳')],['0',t('Repeat rock','重复石头')],['120',t('Three-move cycle','三拳循环')],['01',t('Rock ↔ paper','石头与布交替')]];
  const outcome=[t('Draw','平局'),t('You win','你赢了'),t('Model wins','模型赢了')];
  const button=(key,title)=>`<button class="${key}" aria-label="${title}">${svg(key)}<span>${title}</span></button>`;
  const side=(key,label)=>`<div class="rp-side rp-${key}">
    <div class="rp-emblem"></div><strong>${label}</strong><span></span>
  </div>`;
  panel.innerHTML=`<div class="bench rps">
    <section class="stage">
      <div class="stage-head">
        <strong>${t('Rock paper scissors','石头剪刀布')}</strong>
        <label class="seed"><select aria-label="${t('Player strategy','玩家策略')}">
          ${strategies.map(([value,title])=>`<option value="${value}">${title}</option>`).join('')}
        </select>${svg('down')}</label>
        <span class="elapsed"></span>
      </div>
      <div class="viewport rp-board">
        <div class="rp-score">
          <div class="rp-left"><span></span> <b>0</b></div>
          <div class="rp-draw"><span>${t('Draws','平局')}</span> <b>0</b></div>
          <div class="rp-right"><b>0</b> <span>${t('Model','模型')}</span></div>
        </div>
        <div class="rp-track" aria-hidden="true">${'<i></i>'.repeat(30)}</div>
        <div class="rp-duel">
          ${side('human','')}
          <div class="rp-result" role="status">
            <small></small><strong></strong><span></span>
          </div>
          ${side('model',t('Model','模型'))}
        </div>
        <div class="rp-prompt">
          <span>${lock}<span></span></span>
          <span>${t('Correct guesses','猜中次数')} <b></b></span>
        </div>
        <div class="rp-throws">
          ${choices.map((label,i)=>`<button data-move="${i}" aria-label="${label}" aria-keyshortcuts="${i+1}">
            ${hand(i)}<span>${label}</span><kbd>${i+1}</kbd>
          </button>`).join('')}
        </div>
        <button class="rp-again" hidden>${svg('reset')} ${t('New match','再来一局')}</button>
      </div>
      <button class="measure rp-memory" title="${t('Explain the revealed forecast','查看已揭晓预测的计算方式')}">
        <span class="rp-byte-label"><small></small><b></b></span>
        <span class="rp-bits" aria-hidden="true">${'<i></i>'.repeat(8)}</span>
        <span class="rp-recomputed"></span>
      </button>
    </section>
    <section class="editor">
      <div class="editor-head">${svg('code')}<strong>${t('Program','程序')}</strong><span class="program-size">19 B</span>
        <div class="version" role="group" aria-label="${t('Program view','程序视图')}">
          ${views.map(([key,title],i)=>`<button data-mode="${key}" aria-pressed="${!i}">${title}</button>`).join('')}
        </div>
      </div>
      <div class="scrollcode">
        <div class="rp-factory"><span>cycle.js</span><code></code></div>
        <div class="guide-text" hidden></div>
        <div class="listing"></div>
        <div class="rp-source" hidden></div>
      </div>
      <div class="watch"><span></span><output></output></div>
    </section>
    <div class="tools">
      <button class="toggle"></button>
      ${button('step',t('Step line','逐行'))}${button('reset',t('Reset','重置'))}
      <label class="speed"><select aria-label="${t('Trace speed','执行速度')}">
        <option value="500">${t('Slow','慢放')}</option>
        <option value="86" selected>1×</option><option value="22">4×</option>
        <option value="0">${t('Fast','快速')}</option>
      </select>${svg('down')}</label>
      <span class="runstate"></span>
      <button class="enlarge" aria-label="${t('Expand demo','放大实验')}">${svg('expand')}</button>
    </div>
  </div>
  <div class="lab-note"><div class="lab-caption">
    ${t('The model locks in a counter before you throw. Its first throw is random. Only rounds 2–30 count toward prediction accuracy.',
      '模型先锁定应对手势，等你出拳后揭晓。模型首拳随机，只有第 2 至 30 拳计入预测准确率。')}
  </div><span class="references">
    <button class="notes">${t('Project details','项目资料')}</button>
    <button class="upstream check-toggle">${t('Verification','复现核对')}</button>
    <a class="upstream" target="_blank" rel="noopener noreferrer" href="${upstream}/tree/${revision}">muto404 ↗</a>
  </span></div>`;
  const root=$('.rps'),strategy=$('.seed select'),speed=$('.speed select');
  const toggle=$('.toggle'),step=$('.step'),expand=$('.enlarge');
  const buttons=all('[data-move]'),bits=all('.rp-bits i'),marks=all('.rp-track i');
  let running=true,timer=0;
  const right=program(context,freeze=>{if(freeze)pause();paint()});
  function picture(side,move,label,placeholder){
    const node=$('.rp-'+side);
    const draw=node.querySelector('.rp-emblem');
    const key=move==null?'hidden':String(move);
    if(draw.dataset.shown!==key){
      draw.innerHTML=move==null?placeholder:hand(move);
      draw.dataset.shown=key;
    }
    text(node.querySelector('strong'),label);
    text(node.querySelector('span'),choices[move]??t(side==='model'?'Locked':'Choose',side==='model'?'已锁定':'待出拳'));
  }
  function memory(check){
    const before=check?.old;
    const value=before??data[0],binary=value.toString(2).padStart(8,'0');
    bits.forEach((node,i)=>{
      text(node,binary[i]);
      node.classList.toggle('selected',check?.offset!=null&&(7-i===check.offset||6-i===check.offset));
    });
    text($('.rp-byte-label small'),check?t('Guess check','核对预测'):t('Model byte','模型字节'));
    text($('.rp-byte-label b'),hex(value)+(check?.after==null?'':' → '+hex(check.after)));
    text($('.rp-recomputed'),check?.p!=null?'p = '+check.p+(check.bits!=null?' → '+check.bits:''):
      check?.lo!=null?check.hi+' | '+check.lo:check?.hi!=null?'hi = '+check.hi:
      check?'a = '+check.a:t('1 B + decoder','1 字节 + 解码器'));
    $('.rp-memory').setAttribute('aria-label',t('Explain byte ','讲解字节 ')+binary+' · '+$('.rp-recomputed').textContent);
  }
  function paint(){
    const state=session.state();
    const {n,waiting,score,hits,attempts,turn,review,hands}=state.readout;
    const {called,human,other,result}=turn;
    const done=state.done,auto=!!strategy.value;
    const activeRound=state.trace.seq;
    const who=auto?t('Script','脚本'):t('You','你');
    const nextRound=waiting?n+1:activeRound;
    const stage=$('.rp-result');
    text($('.elapsed'),n+' / 30'+t(' played',' 拳已完成'));
    text($('.rp-left span'),who);
    text($('.rp-left b'),score[0]);
    text($('.rp-right b'),score[1]);
    text($('.rp-draw b'),score[2]);
    marks.forEach((node,i)=>{
      const kind=hands[i]?.result;
      node.className=kind==null?'':kind===0?'draw':kind===1?'player':'model';
      node.classList.toggle('ready',i+1===nextRound&&kind==null);
    });
    picture('human',human,who,unknown);picture('model',other,t('Model','模型'),lock);
    const last=result===1&&auto?t('Script wins','脚本赢了'):outcome[result];
    const decision=score[0]===score[1]?outcome[0]:score[0]>score[1]?(auto?t('Script wins','脚本赢了'):outcome[1]):outcome[2];
    const choose=auto?t('Auto play','自动对弈'):t('Your move','请出拳');
    text(stage.querySelector('small'),done?t('Full time','对局结束'):human==null?t('First round','第一拳'):t('Round ','第 ')+activeRound+t('',' 拳'));
    text(stage.querySelector('strong'),done?decision:human==null?choose:result==null?t('Revealing…','揭晓中…'):last);
    text(stage.querySelector('span'),human==null?t('No first guess','首拳无预测'):other==null?t('Move accepted','已收拳'):
      called==null?t('Random opener','随机首拳'):t('Guess ','预测 ')+choices[called]+(result==null?'':called===human?' ✓':' ×'));
    stage.dataset.winner=String(done?score[0]===score[1]?0:score[0]>score[1]?1:2:result??'');
    text($('.rp-prompt > span > span'),done?t('Round 30 · ','第 30 拳 · ')+last:
      waiting?t('Round '+nextRound+' locked','第 '+nextRound+' 拳已锁定'):!running?t('Paused · step a line','已暂停 · 点逐行'):t('Resolving round','正在核对'));
    $('.rp-prompt svg').toggleAttribute('hidden',!waiting);
    text($('.rp-prompt b'),hits+' / '+attempts);
    buttons.forEach((b,i)=>{
      b.disabled=auto||!waiting||done;
      b.classList.toggle('recent',human===i);
    });
    $('.rp-throws').hidden=done;$('.rp-again').hidden=!done;
    memory(review);
    const mode=done?'reset':running?'pause':'play';
    if(toggle.dataset.modeKey!==mode){
      toggle.dataset.modeKey=mode;
      toggle.innerHTML=svg(mode)+(done?t('Replay','重玩'):running?t('Pause','暂停'):t('Run','运行'));
    }
    step.disabled=done||waiting&&!auto;
    step.title=step.disabled&&!done?t('Choose a move first','请先出拳'):t('Advance one operation','执行一个步骤');
    text($('.runstate'),done?t('Match over','对局结束'):!running?t('Paused','已暂停'):waiting&&!auto?t('Choose a move','请选择手势'):t('Running','运行中'));
    root.classList.toggle('playing',running&&!done&&(!waiting||auto));
    right.paint(state);
  }
  function pause(){running=false;clearTimeout(timer)}
  function schedule(){
    clearTimeout(timer);
    const {done,readout:{waiting}}=session.state();
    if(!running||signal.aborted||done||waiting&&!strategy.value)return;
    const delay=Number(speed.value);
    timer=setTimeout(advance,waiting&&delay?Math.max(170,4*delay):delay);
  }
  function advance(){
    if(signal.aborted)return;
    const {readout:{waiting,n}}=session.state();
    const pattern=strategy.value;
    right.follow();
    if(waiting&&pattern)session.submit(Number(pattern[n%pattern.length]));
    else session.step();
    paint();schedule();
  }
  function move(i){
    if(strategy.value||!session.submit(i))return;
    right.follow();paint();schedule();
  }
  function restart(){
    clearTimeout(timer);session.reset();right.follow();running=true;
    paint();schedule();
  }
  function enlarge(value){
    root.classList.toggle('expanded',value);
    document.body.classList.toggle('big-lab',value);
    expand.setAttribute('aria-label',value?t('Exit expanded view','退出放大'):t('Expand demo','放大实验'));
    expand.setAttribute('aria-pressed',String(value));
  }
  toggle.onclick=()=>{
    if(session.state().done)return restart();
    if(running)pause();else {running=true;right.follow()}
    paint();schedule();
  };
  step.onclick=()=>{pause();right.live();advance()};
  buttons.forEach((b,i)=>b.onclick=()=>move(i));
  $('.reset').onclick=$('.rp-again').onclick=strategy.onchange=restart;
  speed.onchange=schedule;
  $('.rp-memory').onclick=()=>{pause();right.guide(8)};
  $('.notes').onclick=()=>window.dispatchEvent(new CustomEvent('notes',{detail:'rps'}));
  expand.onclick=()=>enlarge(!root.classList.contains('expanded'));
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.repeat||e.metaKey||e.altKey||e.ctrlKey||e.shiftKey||document.querySelector('dialog[open]'))return;
    if(e.key==='Escape'&&root.classList.contains('expanded')){enlarge(false);expand.focus();return}
    if(!/^[123]$/.test(e.key)||e.target.closest('input,select,textarea,[contenteditable]'))return;
    const bounds=root.getBoundingClientRect();
    if(bounds.bottom<100||bounds.top>innerHeight-100)return;
    move(Number(e.key)-1);
  },{signal});
  const watchSize=new ResizeObserver(()=>right.resize(session.state()));
  watchSize.observe($('.scrollcode'));
  signal.addEventListener('abort',()=>{pause();watchSize.disconnect()},{once:true});
  paint();
}
