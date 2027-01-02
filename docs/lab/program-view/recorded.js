import {tag} from '../program-view/view.js?v=line2';
import {tracePanel} from '../trace-panel.js?v=survey4';
export function recorded({panel,signal,tr:t,pretty},jump,pause,spec){
  const {repo,fileOf,fileName,placeOf,stack,value,tip}=spec;
  const $=s=>panel.querySelector(s),scroll=$('.scrollcode'),listing=$('.listing'),guide=$('.rv-guide');
  const raw=$('.rv-raw'),select=raw.querySelector('select'),pre=raw.querySelector('pre'),link=raw.querySelector('a');
  const stamp=$('.watch span'),readout=$('.watch output'),location=$('.rv-location');
  const modes=Array.from(panel.querySelectorAll('[data-version]'));
  const trace=tracePanel(scroll,t,(_,i)=>jump(i),{signal,note:spec.note});
  $('.exec-button').addEventListener('click',()=>pause(),{signal});
  let mode='trace',base,files={},rows=[],template='',last=null;
  const numbered=(where,key,n)=>{
    const b=tag(where,'button','ms-read',key.split('/').at(-1)+' · L'+n);
    b.onclick=()=>change('raw',key,n);
  };
  const focus=(el,offset=0,force=false)=>{
    if(!el)return;
    const r=el.getBoundingClientRect(),v=scroll.getBoundingClientRect();
    if(force||r.top<v.top+offset||r.bottom>v.bottom-3)scroll.scrollTop+=r.top-v.top-scroll.clientHeight*.34;
  };
  const observer=new ResizeObserver(()=>{
    if(mode==='trace'&&last&&!trace.expanded)focus(rows[last[1]]);
  });
  observer.observe(scroll);
  observer.observe(listing);
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  function rawFile(key,n){
    if(!files[key])return;
    if(pre.dataset.file!==key){
      select.value=key;
      const frag=document.createDocumentFragment();
      files[key].forEach((line,i)=>{
        const item=tag(frag,'span','rv-srcrow');
        tag(item,'i','',String(i+1));
        tag(item,'code','',line);
      });
      pre.replaceChildren(frag);
      pre.dataset.file=key;
      scroll.scrollTop=0;
    }
    link.href=base+key+(n?'#L'+n:'');
    pre.querySelector('.rv-hot')?.classList.remove('rv-hot');
    const hot=pre.children[n-1];
    if(hot){hot.classList.add('rv-hot');focus(hot,42,true)}
  }
  select.onchange=()=>rawFile(select.value,0);
  function explain(id){
    guide.replaceChildren();
    spec.intro(guide,numbered);
    if(!last)return;
    const [pkt,i]=last;
    for(let k=0;k<=i;k++){
      const op=pkt.Ops[k],n=op[0],p=placeOf(n);
      const s=tag(guide,'section',k===id?'rv-hot':'');
      tag(s,'h4','','L'+p+' · '+value(op,t));
      tag(s,'p','',tip(n,t));
      numbered(s,fileOf(n),p);
      const there=tag(s,'button','ms-there',t('Go to this step','回到这一步'));
      there.onclick=()=>{change('trace');jump(k)};
    }
    if(id!=null)focus(guide.querySelector('.rv-hot'),0,true);
  }
  function change(next,key,line,id){
    if(!base)return;
    if(next!=='trace')pause();
    trace.close();
    mode=next;
    $('.bench').dataset.mode=next;
    listing.hidden=next!=='trace';guide.hidden=next!=='guide';raw.hidden=next!=='raw';
    for(const b of modes){b.classList.toggle('active',b.dataset.version===mode);b.setAttribute('aria-pressed',String(b.dataset.version===mode))}
    scroll.scrollTop=0;
    if(last)paint(...last);
    if(next==='guide')explain(id);
    if(next==='raw'){
      const n=last?.[0].Ops[last[1]][0]??spec.first;
      rawFile(key||fileOf(n),line??placeOf(n));
    }
  }
  for(const b of modes)b.onclick=()=>change(b.dataset.version);
  location.onclick=()=>change(mode==='trace'?'raw':'trace');
  function setup(data){
    base=repo+'/blob/'+data.sha+'/';
    files=Object.fromEntries(Object.entries(data.files).map(([f,src])=>[f,src.trimEnd().split('\n')]));
    select.replaceChildren();
    for(const key of Object.keys(files))select.add(new Option(key,key));
    for(const b of modes)b.disabled=false;
    pre.dataset.file='';
  }
  function clear(){
    last=null;template='';rows=[];listing.replaceChildren();stamp.textContent=readout.textContent='';
    if(base)change('trace');
    trace.paint({trace:{seq:0,ops:[],visited:[]}},true,[],-1);
    location.disabled=true;for(const b of modes)b.disabled=true;
  }
  function paint(packet,i,seq){
    last=[packet,i,seq];
    for(const b of modes)b.disabled=false;
    const keys=packet.Ops.slice(0,i+1).map(v=>v[0]),newKey=keys.join(',');
    if(newKey!==template){
      // Use the branch sequence recorded by the displayed cycle.
      for(const [j,n] of keys.entries()){
        const key=fileOf(n),line=placeOf(n),code=spec.code?.(n,files[key])||files[key][line-1].trim();
        if(!rows[j]){
          const li=rows[j]=tag(listing,'div','rv-row');
          const b=tag(li,'button','statement');
          tag(b,'b');
          const body=tag(b,'span','rv-statement');
          tag(body,'code');tag(body,'output');
          b.onclick=()=>{jump(j);change('guide',null,null,j)};
        }
        const li=rows[j];
        if(li.dataset.id===String(n))continue;
        li.dataset.id=n;li.dataset.number=line;li.dataset.source=key;
        li.firstChild.firstChild.textContent=line;
        li.querySelector('code').replaceChildren(pretty(code));
        li.firstChild.title=fileName(n)+' · L'+line+'  '+code;
      }
      while(rows.length>keys.length)rows.pop().remove();
      template=newKey;
    }
    const values=[],ops=[],visited=[];
    for(let j=0;j<=i;j++){
      const op=packet.Ops[j],n=op[0],li=rows[j];
      values[j]=value(op,t);visited[j]=seq;
      ops.push({line:j,sourceLine:placeOf(n),value:values[j],...stack(n,op,packet,j)});
      const output=li.querySelector('output');
      if(output.textContent!==values[j])output.textContent=values[j];
      li.classList.toggle('on',j===i);
      if(packet.visible)li.classList.toggle('detail-step',!packet.visible.has(j));
    }
    const complete=packet.complete??(i===packet.Ops.length-1);
    trace.paint({trace:{seq,ops,visited,label:(packet.label||'#'+seq)+' · '+(i+1),complete},values},mode==='trace',rows,-1);
    const n=keys[i];
    stamp.textContent=fileName(n);
    readout.textContent=values[i];readout.title=values[i];
    location.textContent=mode==='trace'?'L'+placeOf(n):t('Trace','执行');
    location.disabled=false;
    if(mode==='trace'&&!trace.expanded)focus(rows[i]);
  }
  return {clear,setup,paint,back(){if(mode!=='trace')change('trace');if(trace.expanded)trace.close()}};
}
