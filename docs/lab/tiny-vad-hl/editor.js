import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js';
import {guide,signs,value} from './guide.js';
import {link} from './engine.js';

export function editor({panel,tr:t,signal,pretty},source,inspect,choose){
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const raw=$('.rv-raw'),menu=$('.rv-raw select'),code=$('.rv-raw pre'),area=$('.listing');
  const scroll=$('.scrollcode'),explain=$('.rv-guide'),at=$('.rv-location');
  const choices=all('[data-version]');
  const initial=new URL(location.href).searchParams.get('view');
  const trace=tracePanel(scroll,t,(_,visit)=>inspect(visit),{signal,python:true,activeCall:true,
    note:t('These calls ran on this 30 ms frame. A records one completed sum per band. Select an earlier visit to see its partial spectrum. × counts consecutive calls.',
      '这些调用来自当前 30 毫秒音频。A 每个频带记录一次完整累加，点选更早的一轮可查看当时算出的部分频谱。× 表示连续调用次数。')});
  const file=i=>i?'vad_b.py':'vad_a.py';
  for(let i=0;i<2;i++)menu.add(new Option(file(i),i));
  let side=-1,rows,rawRows,titles,notes,terms,values,mode='trace',last,old=-1;
  function build(index){
    side=index;
    titles=guide(side,t);menu.value=side;
    $('.program-size').textContent=(side?'B · ':'A · ')+source[side].length+' B';
    $('.rv-raw a').href=link+file(side);
    for(const parent of [area,code,explain])parent.replaceChildren();
    rows=[];rawRows=[];notes=[];values=[];
    source[side].trimEnd().split('\n').forEach((text,i)=>{
      const n=i+1,r=tag(code,'span','rv-srcrow');
      rawRows[n]=r;tag(r,'i','',n);tag(r,'code').append(pretty(text));
      if(!titles[n])return;
      const k=rows.length,line=tag(area,'div','rv-row');
      rows.push(line);line.dataset.number=n;line.dataset.source=file(side);
      const b=tag(line,'button','statement');
      tag(b,'b','',n);
      const inner=tag(b,'span','rv-statement');
      tag(inner,'code').append(pretty(text.slice(1)));
      values[k]=tag(b,'output','tv-result');
      b.title=titles[n][0]+' · '+text;
      b.onclick=()=>{
        const stream=last[0].events;
        const visit=stream.findLastIndex(([num],j)=>num===n&&j<=last[2]);
        inspect(visit<0?stream.findIndex(([num])=>num===n):visit);
      };
      const section=notes[n]=tag(explain,'section');
      tag(section,'h4','','L'+n+' · '+titles[n][0]);
      tag(section,'p','',titles[n][1]);
    });
    terms=tag(notes.at(-1),'output','tv-terms');
    const footer=tag(explain,'section');
    tag(footer,'h4','',t('How the constants were chosen','常量从哪里来'));
    tag(footer,'p','',t('The author searched over signal features and score coefficients on development recordings, then froze both programs. All constants appear in the two Python files. The author reports silent frames with speech labels in the development set.',
      '作者在开发录音上搜索信号特征和打分系数，之后冻结两份程序。全部常量都在两个 Python 文件中。作者报告开发集中有部分被标为语音的帧实际为数字静音。'));
    const more=tag(footer,'a','',t('Read the author’s audit ↗','阅读作者勘误 ↗'));
    more.href=link+'ERRATA.md';more.rel='noopener noreferrer';more.target='_blank';
    scroll.scrollTop=0;old=-1;
  }
  function paint(obs,index,step,frame){
    last=[obs,index,step,frame];
    if(side!==index)build(index);
    const seq=frame+1,visited=[],out=[],ops=[];
    for(let i=0;i<=step;i++){
      const event=obs.events[i],[n,,calls]=event,k=n-(side?4:3);
      visited[k]=seq;out[k]=value(event,side);
      ops.push({line:k,sourceLine:n,owner:file(side).slice(0,-3)+'.vad',value:out[k],
        calls:calls.map(([path,n])=>({path,n}))});
    }
    const {line,sourceLine:n,value:result}=ops.at(-1);
    const finished=step===obs.events.length-1;
    rows.forEach((r,i)=>{
      r.classList.toggle('on',line===i);
      values[i].textContent=out[i]||'';
    });
    if(mode==='trace'){
      trace.paint({trace:{seq,label:(side?'B':'A')+' · #'+seq,visited,ops,complete:finished},line,values:out},true,rows,-1);
    }else{
      trace.paint({trace:{seq,visited,ops},line,values:out},false,rows,-1);
      rawRows[old]?.classList.remove('rv-hot');notes[old]?.classList.remove('rv-hot');
      rawRows[n].classList.add('rv-hot');notes[n].classList.add('rv-hot');
      $('.rv-raw a').href=link+file(side)+'#L'+n;
      terms.textContent=finished?obs.terms.map(signs).join(' ')+' = '+signs(obs.score):'';
    }
    $('.watch span').textContent=titles[n][0];
    const output=$('.watch output');output.textContent=output.title=result;
    at.textContent=(mode==='raw'?t('Trace','执行'):'L'+n);
    if(old!==n&&!scroll.hidden){
      const r=(mode==='trace'?rows[line]:mode==='guide'?notes[n]:rawRows[n]).getBoundingClientRect();
      const p=scroll.getBoundingClientRect();
      if(r.bottom>p.bottom||r.top<p.top+(mode==='raw'?43:0))scroll.scrollTop+=r.top-p.top-.28*p.height;
    }
    old=n;
  }
  function show(next){
    trace.close();
    mode=next;$('.bench').dataset.mode=mode;
    for(const b of choices)b.setAttribute('aria-pressed',b.dataset.version===mode);
    area.hidden=mode!=='trace';raw.hidden=mode!=='raw';explain.hidden=mode!=='guide';
    old=-1;
    if(last)paint(...last);
  }
  for(const b of choices)b.onclick=()=>show(b.dataset.version);
  menu.onchange=()=>choose(+menu.value);
  at.onclick=()=>show(mode==='raw'?'trace':'raw');
  show(['guide','raw'].includes(initial)?initial:'trace');
  return {paint,show};
}
