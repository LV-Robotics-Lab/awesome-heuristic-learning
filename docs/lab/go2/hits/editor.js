import {tracePanel} from '../../trace-panel.js?v=survey4';
import {tag} from '../../program-view/view.js?v=hits1';
import {definitions,packet,leg} from './guide.js';
import {pin} from './pin.js';

const cpp='policy.cpp',sim='sim.py';
const file=n=>n>=100?sim:cpp;
const url=(n,name=file(n))=>'https://github.com/Chorispora/go2-three-hits/blob/'+pin.rev+'/'+name+(n?'#L'+n:'');
const write=(node,text)=>{if(node.textContent!==text)node.textContent=text};
const key=new Set([36,37,38,39,40,49,62,69,73,75,176,187,204]);
const reveal=(box,row)=>{
  if(!row||box.hidden||!row.offsetHeight)return;
  const a=box.getBoundingClientRect(),b=row.getBoundingClientRect();
  if(b.top<a.top+5||b.bottom>a.bottom-5)box.scrollTop+=b.top-a.top-box.clientHeight*.36;
};

export function editor({panel,signal,tr:t,pretty},sources,focus,stop){
  const $=q=>panel.querySelector(q),all=q=>Array.from(panel.querySelectorAll(q));
  const defs=definitions(t),scroll=$('.scrollcode'),guide=$('.rv-guide'),list=$('.listing'),raw=$('.rv-raw');
  const rawFile=$('.rv-rawbar select'),source=$('.rv-raw pre'),linky=$('.rv-rawbar a');
  const labels=$('.watch span'),number=$('.watch output'),loc=$('.rv-location');
  const version=all('.version button'),watch=$('.watch');
  const toggle=tag(watch,'button','hit-scope');
  watch.insertBefore(toggle,loc);
  const follow=t('Show every executed statement','显示所有执行语句');
  const summary=t('Show key statements','只看关键语句');
  const files=Object.fromEntries(Object.entries(sources).map(([name,s])=>[name,s.trimEnd().split('\n')]));
  let ops=[],here,active=-1,mode='trace',full=false,fixed=-1,lastTick=-1;
  let rawName='',rawRows=[],primed=false;
  const rows=[],exps=[],values=[];
  const calls=tracePanel(scroll,t,(_,i)=>{full=true;focus(i)},{
    signal,note:t('Each entry is one recorded operation in this 2 ms tick. Pick a visit to see its leg and inputs. The world moves at mj_step2. The sim.py lines map to the browser implementation.','每项对应本轮 2 毫秒内的一次实际执行。点击访问记录，查看那次的腿和输入。世界在 mj_step2 推进。sim.py 行号对应网页端实现。')
  });
  for(const name of [cpp,sim])rawFile.add(new Option(name,name));
  function showRaw(name,n=0){
    if(rawName!==name){
      rawName=name;rawFile.value=name;source.replaceChildren();rawRows=[];
      files[name].forEach((s,i)=>{
        const row=tag(source,'span','rv-srcrow');
        tag(row,'i','',String(i+1));tag(row,'code','',s);rawRows[i+1]=row;
      });
      scroll.scrollTop=0;
    }
    linky.href=url(n,name);
    for(const el of rawRows)el?.classList.remove('rv-hot');
    if(n){rawRows[n].classList.add('rv-hot');reveal(scroll,rawRows[n])}
  }
  const explain=(i)=>{
    stop();fixed=i;switchTo('guide',true);
    reveal(scroll,exps[i]);
  };
  for(const [i,[n,label,unit,note]] of defs.entries()){
    const src=file(n),code=files[src][n-1].trim();
    const parent=tag(list,'div','rv-row');rows.push(parent);
    parent.dataset.pos=n;parent.dataset.source=src;
    const button=tag(parent,'button','statement');
    tag(button,'b','',String(n));
    const body=tag(button,'span','rv-statement');
    const header=tag(body,'small','',label);
    values.push(tag(header,'output'));
    const stmt=tag(body,'code');stmt.append(pretty(code));stmt.title=src+' · '+n+' · '+code;
    const section=tag(guide,'section');exps.push(section);
    tag(section,'h4','',n+' · '+label);
    const snippet=tag(section,'code','hit-snippet');snippet.append(pretty(code));
    if(note)tag(section,'p','',note);
    const a=tag(section,'a','',src+' L'+n+' ↗');
    a.href=url(n);a.target='_blank';a.rel='noopener noreferrer';
    const inspect=tag(section,'button','hit-jump',t('View trace','查看执行'));
    inspect.onclick=()=>{
      full=true;switchTo('trace');
      const visit=ops.findLastIndex(e=>e.line===i);
      if(visit>=0)focus(visit);
      else reveal(scroll,rows[i]);
    };
    button.onclick=()=>{
      const ix=ops.findLastIndex(e=>e.line===i);
      if(ix===active||ix<0||!ops.length)explain(i);
      else focus(ix);
    };
    button.ondblclick=()=>explain(i);
  }
  function switchTo(next,keep=false){
    mode=next;
    if(!keep)fixed=-1;
    if(mode!=='trace')calls.close();
    for(const b of version)b.setAttribute('aria-pressed',String(b.dataset.version===mode));
    $('.bench').dataset.mode=next;
    list.hidden=mode!=='trace';raw.hidden=mode!=='raw';guide.hidden=mode!=='guide';
    toggle.hidden=mode!=='trace';
    scroll.scrollTop=0;
    if(mode==='raw'){
      const n=ops[active]?.sourceLine||0;
      showRaw(n?file(n):cpp,n);
    }
    refresh(true);
    const idx=fixed<0?ops[active]?.line:fixed;
    if(mode==='guide')reveal(scroll,exps[idx]);
  }
  function refresh(forced=false){
    const op=ops[active],seq=here?.k||0;
    const pinLine=fixed<0?op?.line:fixed;
    const visited=[],readings=[],focusLeg=op?.i;
    for(let i=0;i<=active;i++){
      const e=ops[i],n=e.line;
      visited[n]=seq;
      readings[n]=(e.i>=0?leg[e.i]+' ':'')+e.value;
    }
    const byVisit=active>=0&&active!==ops.length-1;
    let head=op?.line;
    if(!byVisit&&ops.length&&!full){
      const special=ops.findLast(e=>e.sourceLine===204||e.sourceLine===187||e.sourceLine===73);
      const motion=ops.find(e=>e.sourceLine===(here.state[1]>0?36:40));
      head=(special||motion||op).line;
    }
    const visiblePin=fixed<0?head:fixed;
    const line=visiblePin==null?null:defs[visiblePin];
    const complete=!!seq&&!byVisit;
    calls.paint({trace:{seq,ops:complete?ops:ops.slice(0,active+1),visited,complete,
      label:t('Tick ','周期 ')+seq},line:head,values:readings},mode==='trace',rows,byVisit?pinLine:-1);
    const detail=full||byVisit;
    for(const [i,r] of rows.entries()){
      const n=defs[i][0];
      r.hidden=!detail&&!(key.has(n)&&(![73,187,204].includes(n)||visited[i]))&&i!==head;
      r.classList.toggle('on',i===head&&!!op);
      exps[i].classList.toggle('rv-hot',i===visiblePin);
      write(values[i],readings[i]||'—');
    }
    const n=line?.[0];
    const now=ops[active];
    write(toggle,full?t('Key lines','关键行'):t('All lines','全部行'));
    toggle.title=full?summary:follow;
    write(labels,n?(file(n)+' · '+n):t('Input','输入'));
    write(number,!n?t('38 sensors → 12 torques','38 个读数 → 12 路力矩'):
      byVisit?('#'+(active+1)+' '+(focusLeg>=0?leg[focusLeg]+' ':'')+now.value):readings[visiblePin]||'—');
    write(loc,mode==='trace'?t('Explain line','行注释'):t('Live trace','逐行执行'));
    if(mode==='trace'&&(forced||byVisit||!primed||lastTick>seq)){
      reveal(scroll,rows[head]);primed=!!op;
    }
    if(mode==='raw'&&byVisit&&now)showRaw(file(now.sourceLine),now.sourceLine);
    lastTick=seq;
  }
  toggle.onclick=()=>{full=!full;refresh(true)};
  loc.onclick=()=>{
    if(mode!=='trace')return switchTo('trace');
    const i=rows.findIndex(r=>r.classList.contains('on'));explain(i<0?0:i);
  };
  for(const b of version)b.onclick=()=>{
    if(b.dataset.version!=='trace')stop();
    switchTo(b.dataset.version);
  };
  rawFile.onchange=()=>{stop();showRaw(rawFile.value)};
  $('.exec-button').addEventListener('click',()=>{if(calls.expanded)stop()});
  const requested=new URLSearchParams(location.search).get('view');
  switchTo(['guide','raw'].includes(requested)?requested:'trace');
  return {
    packet(s){here=s;ops=packet(s,defs,t);active=ops.length-1;fixed=-1;return ops},
    select(n,manual=false){
      active=n;
      if(manual){
        full=true;fixed=-1;
        if(calls.expanded)calls.close();
        if(mode!=='trace')switchTo('trace');
      }
      refresh(manual);
    },
    run(){if(calls.expanded)calls.close();if(mode!=='trace')switchTo('trace');full=false;primed=false},
    get mode(){return mode}
  };
}
