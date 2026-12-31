// Python's LINE callbacks use file-relative, one-based numbers. A negative
// number selects the second module. Keep the Original text node copyable.
function index(text,file,second,third){
  const map=new Map();
  let offset=0,sign=1,line=0;
  for(const row of text.split('\n')){
    if(second&&(row==='# '+file||row==='# '+second||third&&row==='# '+third)){
      sign=row==='# '+file?1:-1;
      line=third&&row==='# '+third?10000:0;
    }else{
      map.set(sign*(++line),[offset,offset+row.length]);
    }
    offset+=row.length+1;
  }
  return map;
}

export function sourceTrace(panel,t,file,second='',third=''){
  const raw=panel.querySelector('.compact'),out=panel.querySelector('.watch output');
  const scroller=panel.querySelector('.scrollcode'),marks=globalThis.CSS?.highlights;
  const visited='piper-visits',current='piper-current';
  let text,offsets,last,active;
  function reveal(){
    if(!active||raw.hidden||active.startContainer!==raw.firstChild)return;
    const line=active.getBoundingClientRect(),box=scroller.getBoundingClientRect();
    if(line.top<box.top||line.bottom>box.bottom)
      scroller.scrollTop+=line.top-box.top-box.height*.32;
  }
  // When paused, a narrow column can rewrap a minified line without
  // changing the interpreter position. Scroll only after an actual resize.
  if(globalThis.ResizeObserver){
    const observer=new ResizeObserver(()=>{
      if(!scroller.isConnected){observer.disconnect();return}
      reveal();
    });
    observer.observe(scroller);
  }
  function clear(){
    active=null;
    marks?.delete(visited);marks?.delete(current);
    out.removeAttribute('title');
  }
  clear();
  return function paint(lines=[],suspended){
    if(raw.hidden){
      if(text){clear();text=offsets=last=null}
      return;
    }
    if(text!==raw.firstChild){
      text=raw.firstChild;
      offsets=text?.nodeType===Node.TEXT_NODE?index(text.data,file,second,third):null;
      last=null;
    }
    clear();
    const n=suspended?.line??suspended??lines?.at(-1);
    const span=suspended?.span;
    const cursor=span?n+'-'+span.join('-'):n;
    if(!offsets?.has(n)){last=null;return}
    const name=(n< -10000?third:n<0?second:file).split('/').at(-1)+' · L'+(n< -10000?-n-10000:Math.abs(n));
    out.textContent=name;
    out.title=(suspended!=null?t('Python yielded at ','Python 暂停在 '):
      t('Last Python line this cycle · ','本周期最后执行的 Python 行 · '))+name;
    const ranges=new Map();
    for(const id of new Set([...(lines||[]),n])){
      const pair=offsets.get(id);
      if(!pair)continue;
      const r=document.createRange();
      if(id===n&&span){
        r.setStart(text,pair[0]+span[0]);r.setEnd(text,pair[0]+span[1]);
      }else{
        r.setStart(text,pair[0]);r.setEnd(text,pair[1]);
      }
      ranges.set(id,r);
    }
    const focus=ranges.get(n);
    if(marks&&globalThis.Highlight){
      ranges.delete(n);
      if(ranges.size)marks.set(visited,new Highlight(...ranges.values()));
      marks.set(current,new Highlight(focus));
    }
    // Step within Original or switch into it while paused. A repaint of the
    // same suspended line must not undo a manual scroll.
    active=focus;
    if(cursor!==last){
      reveal();
      last=cursor;
    }
  };
}
