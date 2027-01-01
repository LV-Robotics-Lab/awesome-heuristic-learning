import {pass,vertex} from '../engine.js?v=rounds1';
import {snapshot,link,media,rank,official} from './history.js?v=rounds1';
import {partner,title,stack,locate} from './timeline.js?v=rounds1';
import {text,bytes,swatches,outside} from './layout.js?v=rounds1';
import {source} from './loader.js?v=rounds1';

const letter=i=>i?'B':'A';
const guide=link.slice(0,-3)+'REPRODUCE.md';
const pad=n=>n.toLocaleString('en-US');
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const signature=d=>d.module.sha.slice(0,10);
const vtx=(p,t)=>p===pass?t('Pass','停一手'):p>=0?vertex(p):'—';
const addLink=(el,href)=>{if(el.href!==href)el.href=href};

export function difference(list,t){
  if(list.length<2)return '';
  const [a,b]=list,same=a.source===b.source,weights=a.policyHash===b.policyHash;
  if(same&&weights)return t('Same code and weights','代码与权重相同');
  if(same)return t('Same code, different weights','相同代码，不同权重');
  if(weights)return a.table?t('Different code, same weights','不同代码，相同权重'):t('Different code, no weights','不同代码，均无外部权重');
  return t('Both code and weights changed','代码和权重都变了');
}

function help(d,list,t){
  const single=list.length===1;
  const input=t('The player receives the stones on the board, the side to move, the position history and a search budget. It returns one integer per point plus a value for passing. The match driver chooses the largest.','棋手读取棋盘、轮到哪方、历史局面和搜索预算，返回 361 个交叉点及停一手各自的整数权重。对弈程序选择权重最大的落点。');
  const pairs=list.map((x,i)=>`<tr><th>${letter(i)} · R${x.n}</th><td>${pad(x.module.bytes)} B</td><td>${x.table?bytes(x.policySize):t('None','无')}</td><td>R${x.first}</td></tr>`).join('');
  const v=d.v;
  const observed=v==='6.3'&&list.some(q=>q.n===9)?
    `<p>${t('R9 is the first 6.3 player with saved weights. For a move it forms 13 table indices from shape, liberties, distances and other board features. It adds the corresponding log scores. The program fitted these values from self-play. R8 and R9 also differ in code. To isolate the table, select Weights only.','6.3 从第 9 轮开始保存权重。它把棋形、气、距离等特征编成 13 个查表索引，把相应的对数分数相加。这些数值由自弈数据拟合。第 8、9 轮的代码也发生了变化。要单看权重的影响，可选“只换权重”。')} ${outside(link+'6.3/rounds/009.h#L551-L690',t('Fit and lookup','拟合与查表'))}</p>`:
    v==='6.2'&&list.length===2&&list.every(q=>[148,149].includes(q.n))&&list[0].n!==list[1].n?
    `<p>${t('Both players use the source introduced at R89. Each loads 44,283,920 bytes. After eight moves the first 100 simulations have the same leader. On simulation 101, R149 favors D16 while R148 favors D17. Their final choices are C12 and F4.','两者均使用第 89 轮引入的相同源码，各自加载 44,283,920 字节。在第 8 手后的局面，前 100 次模拟的首选一致。第 101 次时，第 149 轮首选 D16，第 148 轮首选 D17。最终分别选择 C12 和 F4。')}</p>`:'';
  return `<h3>${single?t('Play this round','与这一轮对弈'):difference(list,t)}</h3>
    <p>${input}</p>${observed}<p>${single?t('Choose any round, play a legal move and inspect the reply. A touch screen needs two taps at the same point. Undo restores the search tree and random state by replaying the game.','选定迭代版本后落子，可以逐步查看它的应手。触屏需要在同一点轻触两次。悔棋时会重算之前的对局，恢复搜索树和随机状态。'):
    t('Both players start fresh on the same board with the same seed. The numbered dots rank the current candidates. The ring follows the other player at the same search stage and iteration. A missing ring means there is no matching event or board point.','两版棋手用相同种子从同一局面独立计算。数字圆点显示候选点的当前排名，圆环显示另一版在同阶段、同次迭代的首选。没有对应事件或可标记落点时，不画圆环。')}</p>
    <p>${t('The board and trace share one event. Drag the slider or step through the recorded search. Prior values, visit counts and output weights have different scales. A point can win even when it did not lead in visits.','棋盘与代码共用同一事件。拖动滑块或单步查看刚才的搜索。先验、访问次数和最终权重的量纲不同，访问最多的点也可能落选。')}</p>
    <h3>${t('What changed?','哪一项变了？')}</h3>
    <table><thead><tr><th>${t('Round','轮次')}</th><th>C++</th><th>${t('Weights','权重')}</th><th>${t('First seen','首次出现')}</th></tr></thead><tbody>${pairs}</tbody></table>
    <p>${t('First seen gives the first round with this exact pair of source and weights. Repeated entries can have different development scores. The selected player for ','首次出现指完全相同的代码和权重最早一起出现的轮次。即使重复，开发对局分数也可能改变。')+v+t(' comes from ',' 的正式参赛版本是 ')}R${official(v)}.</p>
    <p>${t('The three figures below each round are wins in 32 development games per opponent. Only the selected player and starter have separate 512-game tests.','下表是开发阶段每个对手 32 局的胜局数。另有每个对手 512 局的评测，限初版和参赛版。')}</p>
    <table><thead><tr><th>${t('Round','轮次')}</th><th>Pachi</th><th>GNU Go</th><th>KataGo</th></tr></thead>
    <tbody>${list.map(x=>`<tr><th>R${x.n}</th>${x.wins.map(n=>'<td>'+n+'/32</td>').join('')}</tr>`).join('')}</tbody></table>
    <p>${outside(link+v+'/lineage.csv',t('Round history','轮次记录'))} · ${outside(guide,t('Evaluation setup','评测设置'))}</p>`;
}

export function inspect({el,t,signal,seek,select}){
  let tab='trace',showCalls=false,side=0,list=[],rows=[],current=-1,position=null,view=null,peer=null;
  let ref='',units=[],ranks=[],previous=null;
  const sections=['stream','help','original'];
  function press(node,on){node.setAttribute('aria-pressed',String(on))}
  function change(name){
    tab=name;
    ['trace','explain','source'].forEach((key,i)=>{
      press(el(key),key===tab);
      el(sections[i]).hidden=key!==tab;
    });
    if(tab==='source')renderSource();
    if(tab==='trace')locateRow();
  }
  for(const name of ['trace','explain','source'])el(name).onclick=()=>change(name);
  el('calls').onclick=()=>{showCalls=!showCalls;press(el('calls'),showCalls);renderLines();update()};
  el('pickA').onclick=()=>select(0);
  el('pickB').onclick=()=>select(1);

  function setPlayers(versions,index,results){
    side=index;list=versions;rows=results;current=-1;
    previous=null;
    const d=list[side];
    view=rows[index]?.tape;peer=rows[1-index]?.tape;
    position=null;
    for(const [i,key] of ['pickA','pickB'].entries()){
      const btn=el(key),p=list[i];
      btn.hidden=!p;
      if(!p)continue;
      press(btn,side===i);btn.disabled=!rows[i]&&i!==side;
      btn.title=t('Select round ','查看第 ')+p.n+t('',' 轮');
      btn.innerHTML=`<b>${letter(i)}</b> R${p.n}<span>—</span>`;
    }
    text(el('path'),t('Waiting for search','等待搜索'));
    el('path').title='';
    el('calls').disabled=!view;
    addLink(el('link'),d.href);
    addLink(el('history'),link+d.v+'/lineage.csv');
    el('help').innerHTML=help(d,list,t);
    ref='';
    el('score').innerHTML=`<div><span>${list.length>1?difference(list,t):t('Source','程序')+' · '+pad(d.module.bytes)+' B'}</span>
      <b>${d.table?bytes(d.policySize):t('No weights','无外部权重')}</b></div>
      <div class="gr-stat"><span>${t('Development wins','开发胜局')} · R${d.n}</span>
      <span>Pachi ${d.wins[0]}/32 · GNU ${d.wins[1]}/32 · Kata ${d.wins[2]}/32</span></div>`;
    el('rank').innerHTML=`<div class="gr-head"><b></b><button type="button" data-gr="diff"></button></div><div class="gr-bars">${'<div><i></i><b></b><span><em></em><em></em></span><strong></strong><strong></strong></div>'.repeat(5)}</div>`;
    ranks=Array.from(el('rank').querySelector('.gr-bars').children,row=>row.children);
    renderLines();
    change(tab);
  }
  function renderLines(){
    const area=el('code'),d=list[side];
    const spans=view?.spans??[];
    area.replaceChildren();units=[];previous=null;
    if(!spans.length){
      area.innerHTML=`<div class="gr-await"><b>${d.v} · R${d.n}</b><p>${t('Open the original code or start a search on this board.','可查看原始代码，或在当前局面运行搜索。')}</p>
        <code>${signature(d)} · ${pad(d.module.bytes)} B</code></div>`;
      return;
    }
    for(const span of spans){
      const loc=locate(d,span);
      const line=(!loc.driver&&d.module.snippets[loc.at])||loc.code;
      const row=document.createElement('button');
      row.type='button';row.className='gr-op';row.dataset.stage=span.stage;
      row.innerHTML=`<small>${loc.at}</small><span>${escape(showCalls?stack(d,span.stage):line)}</span><b></b>`;
      row.title=title(span.stage,t)+' · '+line;
      row.onclick=()=>seek(span.start);
      area.append(row);units.push(row);
    }
  }
  function locateRow(){
    if(!previous||tab!=='trace')return;
    const sc=el('code'),n=previous;
    const r=n.getBoundingClientRect(),b=sc.getBoundingClientRect();
    if(r.bottom>b.bottom||r.top<b.top)sc.scrollTop+=r.top-b.top-9;
  }
  function renderSource(){
    if(!list[side])return;
    const d=list[side],container=el('original');
    const loc=locate(d,position||{stage:0});
    if(!d.read){
      d.read=source(d).then(body=>{
        d.code=body?body.split('\n'):null;
        if(!signal.aborted&&tab==='source'&&d===list[side])renderSource();
      });
    }
    if(ref!==d.path||container.dataset.state!==String(d.code?.length)){
      ref=d.path;
      container.dataset.state=String(d.code?.length);
      container.innerHTML=`<div class="gr-src-links">${outside(d.href,d.path.split('/').at(-1))} <code title="${d.module.sha}">${signature(d)}</code> ${d.table?outside(media+d.file,t('Weights','权重')+' '+bytes(d.table.download)):''}</div>
        ${d.table?`<details><summary>${t('Parameter file','参数文件')} · ${d.table.path}</summary><p>${pad(d.policySize)} B · SHA-256 ${d.policyHash}</p></details>`:''}
        <a class="gr-anchor" target="_blank" rel="noopener"></a>
        <pre></pre>`;
      const pre=container.querySelector('pre');
      if(!d.code){
        text(pre,d.code===undefined?t('Fetching the C++ source…','正在读取 C++ 源码…'):t('Use the source link above to read this file on GitHub.','请通过上方链接在 GitHub 查看原始文件。'));
      }else{
        pre.innerHTML=d.code.map((s,i)=>`<span data-n="${i+1}">${escape(s)||' '}</span>`).join('');
      }
    }
    const anchor=container.querySelector('.gr-anchor');
    const at=loc.driver?d.module.lines.call:loc.at;
    const next=(loc.driver?link+'main.cc':d.href)+'#L'+loc.at;
    if(anchor.href!==next||!anchor.textContent){
      anchor.href=next;
      text(anchor,(loc.driver?'main.cc · ':'')+'L'+loc.at+' · '+title(position?.stage||0,t)+' ↗');
    }
    const pre=container.querySelector('pre');
    const nextRow=pre.children[at-1];
    if(nextRow&&!nextRow.classList.contains('g-mark')){
      pre.querySelector('.g-mark')?.classList.remove('g-mark');
      nextRow.classList.add('g-mark');
      pre.scrollTop=nextRow.offsetTop-pre.clientHeight*.3;
    }
  }
  function update(){
    if(!view||current<0)return;
    const d=list[side],a=snapshot(view.log,current);
    const j=partner(view,current,peer);
    const {stage,values,active}=a;
    const loc=locate(d,a);
    const span=view.byStage.get(stage);
    const index=view.spans.indexOf(span),n=units[index];
    position=a;
    if(previous!==n){
      previous?.classList.remove('gr-now');previous=n;n.classList.add('gr-now');
      for(let k=0;k<units.length;k++){
        units[k].classList.toggle('gr-future',k>index);
        if(k>index)text(units[k].lastChild,'');
        else if(k<index){
          const at=view.spans[k].end,leader=view.choice[at];
          text(units[k].lastChild,leader>=0?vtx(leader,t):'#'+(rows[side].before.ply+1));
        }
      }
      locateRow();
    }
    const leader=view.choice[current],other=j<0?-1:peer.choice[j];
    const sorted=rank(values),value=values[leader]||1;
    const best=n=>stage===1?(n*100).toFixed(n<.01?3:2)+'%':pad(n);
    const second=j>=0?snapshot(peer.log,j).values:null;
    const max=Math.max(value,second?.[other]||0);
    const points=sorted.slice(0,5);
    if(other>=0&&!points.includes(other))points[Math.min(4,points.length)]=other;
    el('rank').classList.toggle('gr-compare',!!second);
    for(const [i,id] of ['pickA','pickB'].entries()){
      const mark=i===side?leader:other;
      text(el(id).lastChild,vtx(mark,t));
      el(id).dataset.point=mark;
    }
    const desc=stack(d,stage);
    const label=span.end>span.start?`${current-span.start+1}/${span.end-span.start+1}`:'L'+loc.at;
    text(el('path'),label+' · '+desc);el('path').title=desc;
    text(n.lastChild,active>=0?vtx(active,t):leader>=0?vtx(leader,t)+' · '+best(values[leader]):'#'+(rows[side].before.ply+1));
    const heading=el('rank').querySelector('b');
    text(heading,title(stage,t)+(stage===6||stage===7?' · '+pad(rows[side].result.fresh)+t(' simulations',' 次模拟'):''));
    for(let i=0;i<ranks.length;i++){
      const [r,pt,bar,val,alt]=ranks[i],p=points[i];
      r.parentNode.style.visibility=p===undefined?'hidden':'';
      if(p===undefined)continue;
      text(r,sorted.indexOf(p)+1||'–');text(pt,vtx(p,t));
      text(val,best(values[p]));text(alt,second?best(second[p]):'');
      pt.classList.toggle('gr-peer',p===other);
      bar.firstChild.style.width=100*values[p]/max+'%';
      bar.lastChild.style.width=(second?100*second[p]/max:0)+'%';
    }
    areaStyle();
    const overlay={top:sorted.slice(0,13).map((p,k)=>[p,values[p]/value,k]),tint:swatches[side],focus:active,other,peer:swatches[1-side]};
    if(tab==='source')renderSource();
    return overlay;
  }
  function areaStyle(){
    const area=el('stream');
    area.dataset.event=current;
    area.dataset.stage=position.stage;
    area.dataset.line=position.line||locate(list[side],position).at;
    area.dataset.iteration=position.iteration;
    area.dataset.leader=view.choice[current];
  }
  function show(i){current=i;return update()}
  change('trace');
  return {setPlayers,show};
}
