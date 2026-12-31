// Keep the original one-line Python text intact. The JS interpreter for the
// packed table reports its current column through frame.pose. Entry k in the
// Paced schedule is selected by the current outer loop iteration.
export function diceSource(bench,name,t){
  const raw=bench.querySelector('.compact'),status=bench.querySelector('.watch output');
  const marks=globalThis.CSS?.highlights;
  const paced=name==='paced';
  const active='wuji-column',timing='wuji-timing';
  let node,literal,clock,formula;
  if(!marks)return ()=>{};
  function range(index,n=1){
    const r=document.createRange();r.setStart(node,index);r.setEnd(node,index+n);
    return r;
  }
  function clear(){marks.delete(active);marks.delete(timing)}
  clear();
  return frame=>{
    if(raw.hidden){if(node){clear();node=null}return}
    const text=raw.firstChild;
    if(!text||text.nodeType!==Node.TEXT_NODE)return;
    if(text!==node){
      clear();node=text;
      const spans=[...node.data.matchAll(/b"([^"]+)"/g)];
      if(spans[0]?.[1].length!==120||paced&&spans[1]?.[1].length!==33)return;
      literal=spans[0].index+2;
      clock=paced?spans[1].index+2:null;
      formula=paced?'min(t,289)%33':'t//5%6';
    }
    clear();
    const tick=frame.trace.seq-1;
    if(tick<0)return;
    const pos=node.data.indexOf(formula);
    if(pos<0)return;
    const ranges=[range(pos,formula.length)];
    if(paced&&frame.line!==0)ranges.push(range(clock+Math.min(tick,289)%33));
    marks.set(timing,new Highlight(...ranges));
    if(frame.pose==null||paced&&frame.line===0){
      status.textContent='t = '+tick;
      return;
    }
    const selected=Array.from({length:20},(_,j)=>range(literal+6*j+frame.pose));
    marks.set(active,new Highlight(...selected));
    status.textContent='t = '+tick+t(' · pose ',' · 手势 ')+frame.pose;
  };
}
