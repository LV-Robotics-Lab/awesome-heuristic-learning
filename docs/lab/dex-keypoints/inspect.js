const upstream=(task,file)=>task.source.replace(/[^/]+$/,file);

// Retain a standalone first text node so Copy always returns just the
// author's candidate. Signed line numbers identify the two executing files.
export function mount(task,panel,t,signal){
  const ref=task.dex.reference;
  const out=panel.querySelector('.watch output'),code=panel.querySelector('.compact');
  const marker='piper-current',marks=globalThis.CSS?.highlights;
  let listing,scroller,last;
  function clear(){if(last&&marks?.get(marker)===last)marks.delete(marker)}
  signal.addEventListener('abort',clear,{once:true});
  task.liveSource=true;
  task.originals=(raw,scroll)=>{
    scroller=scroll;
    function link(target,label){
      const a=document.createElement('a');
      a.href=upstream(task,target);a.target='_blank';a.rel='noopener noreferrer';a.textContent=label;
      raw.append(document.createElement('br'),a);
    }
    link('data.py',t('Synthetic inputs · data.py','合成输入 · data.py'));
    link('lab.py#L28-L50',t('Evaluator · lab.py L28–50','评测器 · lab.py L28–50'));
    listing=document.createTextNode(ref.lab.split('\n').slice(27,50).join('\n'));
    raw.append(document.createElement('br'),listing);
  };
  task.paintKeypoints=({dex})=>{
    clear();
    const n=dex.hits.at(-1);
    if(!n||code.hidden)return;
    const row=Math.abs(n),first=n>0?1:28;
    out.textContent=(n>0?ref.filename:'lab.py')+' · L'+row;
    const node=n>0?code.firstChild:listing;
    const lines=node.data.split('\n');
    const start=lines.slice(0,row-first).reduce((v,s)=>v+s.length+1,0);
    const end=n===-47?node.length:start+lines[row-first].length;
    const range=document.createRange();
    range.setStart(node,start);range.setEnd(node,end);
    if(marks&&globalThis.Highlight){
      last=new Highlight(range);marks.set(marker,last);
    }
    const rect=range.getBoundingClientRect(),frame=scroller.getBoundingClientRect();
    if(rect.top<frame.top||rect.bottom>frame.bottom)scroller.scrollTop+=rect.top-frame.top-frame.height*.35;
  };
}

export function inspectHand(box,task,t){
  const {joints,limits}=task.dex.reference;
  const choice=box.closest('.bench').querySelector('.dk-joint');
  function add(parent,tag,cls,text){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text)el.textContent=text;
    parent.append(el);return el;
  }
  const group=add(box,'div','dk-guide');
  add(group,'p','legend',t('Applied joint positions within each hinge’s allowed range. Yellow marks the selected joint. Orange marks clamped commands.',
    '柱高表示关节在自身限位内的位置。黄色标出选中关节，橙色表示已限幅。'));
  const scale=add(group,'div','dk-scale');
  const bars=joints.map((name,j)=>{
    const track=add(scale,'i');
    track.title=name;
    return {track,fill:add(track,'b'),a:limits[2*j],b:limits[2*j+1]};
  });
  const current=add(group,'output');
  const summary=add(group,'output');
  let latest;
  function paint(s){
    if(!s?.dex)return;
    latest=s;
    const {applied,predicted,hits,verdict,segment}=s.dex,j=Number(choice.value);
    const shown=hits.includes(-37);
    bars.forEach(({track,fill,a,b},k)=>{
      fill.style.height=(100*(applied[k]-a)/(b-a))+'%';
      track.toggleAttribute('data-picked',k===j);
      track.toggleAttribute('data-clipped',!!(shown&&predicted&&applied[k]!==predicted[k]));
    });
    const label=joints[j].replace(/^right_/,'').replace(/_joint$/,'');
    current.textContent=label+' · q['+j+'] = '+applied[j].toFixed(4)+' rad'+
      (predicted?t(' · requested ',' · 预测 ')+predicted[j].toFixed(4):'');
    const values=verdict?[verdict.tip_mm,verdict.joint_mm,verdict.opposition_mm,verdict.motion_mm_per_frame]:segment;
    summary.hidden=!values;
    if(values)summary.textContent=(verdict?t('Selection','所选数据'):t('Clip','片段'))+' · T / J / O / M = '+
      values.map(x=>x.toFixed(2)).join(' / ')+t(' (mm, M in mm/frame)','（毫米，M 为毫米/帧）');
  }
  choice.addEventListener('change',()=>paint(latest));
  return paint;
}
