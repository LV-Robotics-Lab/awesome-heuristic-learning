import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js?v=step7';
import {file,sourcePath} from './release.js';
import {explanations} from './teach.js';

const hex=n=>n.toString(16).padStart(2,'0');
const show=v=>v.replace(/[^\x20-\x7e]/g,c=>'\\x'+hex(c.charCodeAt(0)));
export const number=x=>!Number.isFinite(x)?'—':Math.abs(x)>=1e5?x.toExponential(3):+x.toFixed(4)+'';
const max=a=>a.reduce((x,y)=>Math.max(x,y),-Infinity);
function readout({key,values:v,shape}){
  if(v.length===1)return number(v[0]);
  if(key==='radix')return [...v].join(' · ');
  if(key==='packed')return '576 × ord · '+Array.from(v.slice(0,5),hex).join(' ')+' …';
  const size=shape.join('×');
  if(key==='axis')return '−13.5 … 13.5';
  if(key==='scores')return size+' · '+Array.from(v.slice(0,3),n=>n.toFixed(2)).join('  ')+' …';
  if(key==='compass')return '8 × exp(iθ)';
  return size+'   ['+number(-max(v.map(x=>-x)))+', '+number(max(v))+']';
}

export function inspector({$,all,t,signal,pretty,jump,pause}){
  const lines=$('.listing'),guide=$('.rv-guide'),raw=$('.rv-raw'),scroll=$('.scrollcode');
  const sel=$('.rv-raw select'),pre=$('.rv-raw pre'),link=$('.rv-rawbar a');
  const explain=explanations(t),texts=[],rows=[],notes=[],numbers=[];
  const modeButtons=all('[data-version]'),at=$('.rv-location');
  let mode='trace',keys=[],snapshot=[],spans,byteSelection;
  const trace=tracePanel(scroll,t,(_,i)=>jump(i),{signal,python:true,activeCall:true,
    note:t('Each stop follows an evaluated expression. › shows a call made directly by f. Library internals are omitted. Pick any visit to inspect its values.',
      '计算表达式后暂停。› 表示 f 发起的直接调用，库内部调用不展开。点选任一步查看当时的值。')});
  function follow(row,margin=0){
    if(!row||trace.expanded)return;
    const b=scroll.getBoundingClientRect(),a=row.getBoundingClientRect();
    if(a.top<b.top+margin||a.bottom>b.bottom-3)
      scroll.scrollTop+=a.top-b.top-Math.min(b.height*.32,Math.max(margin,(b.height-a.height)/2));
  }
  function rawView(event){
    const [pos,x,y]=byteSelection||spans?.[event?.key]||[];
    link.href=sourcePath+file+(pos?'#L'+pos:'');
    pre.replaceChildren();
    let active;
    texts.forEach((v,i)=>{
      const row=tag(pre,'span','rv-srcrow');
      tag(row,'i','',String(i+1));
      const code=tag(row,'code');
      const txt=s=>sel.value==='hex'?Array.from(s,c=>hex(c.charCodeAt(0))+' ').join(''):show(s);
      if(i+1!==pos){code.textContent=txt(v)||' ';return}
      row.classList.add('rv-hot');
      code.append(txt(v.slice(0,x)));
      active=tag(code,'mark','',txt(v.slice(x,y)));
      code.append(txt(v.slice(y)));
    });
    if(active){
      const m=active.getBoundingClientRect();
      if(m.height>scroll.clientHeight*.7)scroll.scrollTop+=m.top-scroll.getBoundingClientRect().top-56;
      else follow(active,48);
    }
  }
  function modeTo(k){
    mode=k;$('.bench').dataset.mode=k;
    for(const b of modeButtons)b.setAttribute('aria-pressed',String(k===b.dataset.version));
    lines.hidden=k!=='trace';guide.hidden=k!=='guide';raw.hidden=k!=='raw';
    trace.close();scroll.scrollTop=0;paint(snapshot);
  }
  function build(info){
    // A byte maps directly to its Latin-1 code point. HTML's 'latin1' decoder
    // would instead map the C1 range through Windows-1252.
    const original=String.fromCharCode(...info.bytes);
    texts.push(...original.split('\n'));spans=info.spans;keys=Object.keys(spans);
    const literal=texts[9].slice(texts[9].indexOf('"')+1,texts[9].lastIndexOf('"'));
    for(const [i,key] of keys.entries()){
      const [pos,x,y]=spans[key],source=texts[pos-1].slice(x,y);
      const [title,note]=explain[key];
      const row=tag(lines,'div','rv-row');
      rows.push(row);row.dataset.pos=pos;row.dataset.key=key;
      const b=tag(row,'button','statement');
      tag(b,'b','',String(pos));
      const body=tag(b,'span','rv-statement');
      const label=tag(body,'small','',title);
      numbers.push(tag(label,'output'));
      const code=tag(body,'code');
      // This one abbreviation is only for the compact trace. Original shows
      // the whole literal and highlights the exact expression in the file.
      const compact=source.replace(literal,'…576…');
      const pieces=compact.split(/(?=\[\*map|\/\/3|@sqrt)/);
      for(const [j,piece] of pieces.entries()){
        if(j)tag(code,'wbr');
        code.append(pretty(piece));
      }
      code.title=compact;
      const section=tag(guide,'section','');
      notes.push(section);tag(section,'h4','','L'+pos+' · '+title);
      tag(section,'p','',note);
      const a=tag(section,'a','','↗ '+file.split('/').at(-1)+' L'+pos);
      a.href=sourcePath+file+'#L'+pos;a.target='_blank';a.rel='noopener noreferrer';
      b.onclick=()=>jump(i);
    }
    const p=tag(guide,'section','hg-links');
    const a=tag(p,'a','',t('How the weights were fitted ↗','权重如何拟合 ↗'));
    a.href=sourcePath+'mnist/train/hog.py';a.target='_blank';a.rel='noopener noreferrer';
    sel.add(new Option(t('Latin-1 · escapes','Latin-1 · 转义显示'),'escaped'));
    sel.add(new Option(t('Hex · LF between lines','十六进制 · 行间为 LF'),'hex'));
    const desired=new URLSearchParams(location.search).get('view');
    modeTo(['guide','raw'].includes(desired)?desired:'trace');
  }
  function paint(history){
    snapshot=history;
    const i=history.length-1,event=history[i];
    const values=[],visited=[];
    const ops=history.map((e,j)=>{
      const value=e.text??=readout(e);
      values[j]=value;visited[j]=1;
      return {line:j,value,sourceLine:spans[e.key][0],owner:'f',
        calls:e.calls.map(fn=>({path:'f › '+fn,n:1}))};
    });
    rows.forEach((r,j)=>{
      r.classList.toggle('on',j===i);notes[j].classList.toggle('rv-hot',j===i);
      numbers[j].textContent=values[j]||'';
      r.querySelector('button').title=values[j]||t('Run through this expression','执行到此表达式');
    });
    trace.paint({trace:{ops,visited,seq:event?1:0,label:'#'+history.length,complete:event?.key==='return'},
      line:i,values},mode==='trace',rows);
    $('.watch span').textContent=event?explain[event.key][0]:t('Output','输出');
    $('.watch output').textContent=$('.watch output').title=event?.text||'—';
    at.textContent=mode==='raw'?t('Trace','执行'):event?'L'+spans[event.key][0]:t('Source','源码');
    if(mode==='raw')rawView(event);
    else follow(mode==='trace'?rows[i]:notes[i]);
  }
  sel.onchange=()=>{pause();rawView(snapshot.at(-1))};
  at.onclick=()=>modeTo(mode==='raw'?'trace':'raw');
  for(const b of modeButtons)b.onclick=()=>modeTo(b.dataset.version);
  modeTo('trace');
  function bytes(pair,focus=false){
    const start=texts.slice(0,9).reduce((offset,line)=>offset+line.length+1,0);
    byteSelection=pair&&[10,pair[0]-start,pair[1]-start+1];
    if(focus){sel.value='hex';modeTo('raw')}
    else if(mode==='raw')rawView(snapshot.at(-1));
  }
  return {build,paint,bytes};
}
