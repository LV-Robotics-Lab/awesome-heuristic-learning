import {tracePanel} from '../trace-panel.js?v=survey4';
import {tag} from '../program-view/view.js';
import {txt} from './labels.js';
import {callRecords,fileURL} from './trace.js';
import {guide} from './guide.js';
import {pin} from './pin.js';

export function editor(ctx,$,labels,program,pause,travel){
  const {signal,tr:t,panel}=ctx;
  const files=Object.fromEntries(Object.entries(program).map(([k,s])=>[k,s.split('\n')]));
  const collect=callRecords(files,t,labels);
  const listing=$('.listing'),scroll=$('.scrollcode'),explain=$('.rv-guide'),raw=$('.rv-raw');
  const buttons=Array.from($('.version').querySelectorAll('button'));
  const select=raw.querySelector('select'),pre=raw.querySelector('pre'),link=raw.querySelector('a');
  const note=document.createElement('div');note.className='zg-source-id';
  pre.before(note);
  const where=$('.rv-location'),narrator=guide(explain,t,labels,program,travel);
  let mode='trace',state,selected=-1,source,rawAt=null,lastKey='',previous=-1;
  const entries=[],rawLines=[];
  const traces=tracePanel(scroll,t,(index)=>{
    pause();selected=index;update(true);
  },{signal,python:true,activeCall:true,
    note:t('First visit on each observed path in this tick. × totals repeated C calls or final Python calls. Values are read at the stop. Select any entry to inspect its source.',
      '按本拍各路径首次进入的顺序排列。× 合并同一路径的 C 调用或最终的 Python 调用次数。数值来自当前停点。点击条目查看对应源行。')});
  $('.exec-button').addEventListener('click',pause,{signal,capture:true});
  for(const path of Object.keys(files)){
    const name=/^(host|browser)\//.test(path)?t('Adapter','适配')+' · '+path.split('/')[1]:path;
    select.add(new Option(name,path));
  }
  function focus(node,always=false){
    if(!node||node.hidden||traces.expanded)return;
    const a=scroll.getBoundingClientRect(),b=node.getBoundingClientRect();
    if(always||b.top<a.top+22||b.bottom>a.bottom-14)
      scroll.scrollTop+=b.top-a.top-scroll.clientHeight*.37;
  }
  function code(path,line=0,move=true){
    if(path!==source){
      pre.replaceChildren();
      rawLines.length=0;source=path;select.value=path;
      const box=document.createDocumentFragment();
      files[path].forEach((body,i)=>{
        const row=tag(box,'span','rv-srcrow');
        tag(row,'i','',i+1);tag(row,'code','',body||' ');
        rawLines.push(row);
      });
      pre.append(box);
      txt(note,'SHA-256 · '+pin.sources[path]);
      if(path==='inertia.h')txt(link,t('Generator','生成程序')+' ↗');
      else txt(link,t('Open source','打开源码')+' ↗');
      scroll.scrollTop=0;
    }
    rawAt?.classList.remove('rv-hot');
    rawAt=rawLines[line-1];
    rawAt?.classList.add('rv-hot');
    if(move)focus(rawAt,true);
    link.href=fileURL(path,line);
  }
  function choose(tab,section){
    if(!state)return;
    pause();
    const changing=mode!==tab;
    mode=tab;$('.bench').dataset.mode=mode;
    if(mode!=='trace'&&traces.expanded)traces.close();
    for(const btn of buttons){
      const hot=btn.dataset.version===tab;
      btn.classList.toggle('on',hot);btn.classList.toggle('selected',hot);
      btn.setAttribute('aria-pressed',String(hot));
    }
    listing.hidden=mode!=='trace';explain.hidden=mode!=='guide';raw.hidden=mode!=='raw';
    if(changing)scroll.scrollTop=0;
    update(true);
    if(mode==='guide'&&section){
      const node=narrator.refs[section];
      scroll.scrollTop+=node.getBoundingClientRect().top-scroll.getBoundingClientRect().top;
    }else if(mode==='raw'){
      const rec=state.visits[selected>=0?selected:state.active];
      code(rec.file,rec.sourceLine);
    }
  }
  for(const btn of buttons)btn.onclick=()=>choose(btn.dataset.version);
  select.onchange=()=>code(select.value);
  where.onclick=()=>choose('raw');
  explain.addEventListener('toggle',()=>{if(state&&mode==='guide')update(false)},{capture:true,signal});
  const dl=tag($('.rv-rawbar'),'a','zg-zip','ZIP ↓');
  dl.href=new URL('./source.bin?v='+pin.sourcesHash.slice(0,12),import.meta.url).href;
  dl.download='zllm-gait-'+pin.pins.zllm.slice(0,7)+'.zip';
  function entry(i){
    const row=tag(listing,'div','rv-row');
    const button=tag(row,'button','statement');
    const mark=tag(button,'b'),slot=tag(button,'span','rv-statement');
    const code=tag(slot,'code'),detail=tag(slot,'small');
    button.onclick=()=>{
      pause();
      if(selected===i){choose('raw');return}
      selected=i;update(false);
    };
    return {row,button,mark,code,detail};
  }
  function update(reveal){
    if(!state)return;
    const {visits,active,f,cfg,joint,ref,engine}=state;
    const focusIndex=selected>=0?selected:active;
    const rec=visits[focusIndex];if(!rec)return;
    const seq=f.tick+2;
    const label=f.tick<0?t('Init','初始'):f.result?t('Score','判定'):'#'+(f.tick+1);
    const values=visits.map(v=>v.value);
    const trace={seq,label,ops:visits,visited:visits.map(()=>seq),complete:f.last==='sample'||!!f.result};
    txt($('.watch span'),rec.name);
    txt($('.watch output'),rec.value);
    $('.watch output').title=rec.value;
    txt(where,rec.file.split('/').at(-1)+' · '+rec.sourceLine);
    where.title=t('Go to the actual source','查看实际源行')+' · '+rec.file;
    const bench=$('.bench');
    bench.dataset.call=rec.name;bench.dataset.source=rec.file;bench.dataset.line=rec.sourceLine;
    if(mode==='trace'){
      while(entries.length<visits.length)entries.push(entry(entries.length));
      const lines=[];
      for(let i=0;i<entries.length;i++){
        const slot=entries[i],v=visits[i],chosen=i===focusIndex;
        const show=!!v&&(v.major||chosen);
        if(slot.row.hidden===show)slot.row.hidden=!show;
        slot.row.classList.toggle('on',chosen);
        if(!v)continue;
        lines.push(slot.row);
        if(!show&&!traces.expanded)continue;
        txt(slot.mark,v.sourceLine);txt(slot.code,v.code);
        const suffix=v.n>1?' ×'+v.n:'';
        txt(slot.detail,v.name+suffix+' · '+v.value);
        slot.button.title=v.label+' · '+v.file+' L'+v.sourceLine;
        slot.row.dataset.visit=v.name;
      }
      traces.paint({trace,line:focusIndex,values},true,lines,focusIndex);
      const key=rec.file+':'+rec.sourceLine;
      if(reveal||key!==lastKey||focusIndex!==previous)focus(entries[focusIndex]?.row,reveal);
      previous=focusIndex;lastKey=key;
    }else{
      traces.paint({trace,line:focusIndex,values},false,[],focusIndex);
      if(mode==='guide')narrator.update(cfg,f,joint,ref,engine);
    }
  }
  return {
    paint(f,cfg,joint,ref,engine,single){
      if(state?.f!==f)selected=-1;
      state={f,cfg,joint,ref,engine,...collect(f,cfg,joint,single)};
      if(!lastKey&&mode==='trace'){
        buttons[0].classList.add('on','selected');
        buttons.forEach(btn=>btn.setAttribute('aria-pressed',String(btn===buttons[0])));
      }
      update(false);
    },
    explain:key=>choose('guide',key),
    follow(){
      if(mode==='raw')choose('trace');
      else if(traces.expanded)traces.close();
    }
  };
}
