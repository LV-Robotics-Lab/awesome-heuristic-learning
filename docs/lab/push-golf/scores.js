import {xy} from '../pixel/timeline.js';

export function scores(q,t,bind){
  const heading=q('.pcp-targets p');
  const memo=new WeakMap();
  return (s,table,wait)=>{
    if(s.invalid){
      heading.textContent=t('This observation produced non-finite values. No usable contact score is available.',
        '本次观测产生非有限数值，没有可用的接触评分。');
      table.hidden=wait.hidden=true;table.replaceChildren();return;
    }
    const ranked=s.vision?s.selected!=null:true,has=s.rows?.length>0;
    heading.textContent=s.vision?ranked?t(
      'Highest N / (D² + 2) wins. Gap below 14 allows a push. Q2 and Q5 share the stem.',
      '选取 N / (D² + 2) 最大项，间距小于 14 时推进。Q2 与 Q5 是同一个竖柄点。'):t(
      'Each row shows N, the requested inward distance. The angle and final score appear after evaluation.',
      '先列向内推进距离 N。程序计算后再显示夹角和最终得分。'):
      s.hold?t('Lowest tuple wins. The stay option scores −1. At c < .06 the program doubles the contact score. Select a row to see its evaluation.',
        '选取最小元组。停留分值为 −1，c < .06 时相应接触分值加倍。点选可回到该候选。'):
        t('Lowest tuple wins. At c < .07 the target moves inward. Q2 and Q5 share the stem. Select a row to see its evaluation.',
          '选最小元组。c < .07 时向内推进，Q2 与 Q5 是同一个竖柄点。点选可回到该次计算。');
    table.hidden=!has;wait.hidden=!!has;
    if(!has){table.replaceChildren();return}
    const scale=Math.max(1,...s.rows.map(r=>Math.abs(r.score)));
    let count=0;
    for(const r of s.rows){
      let node=table.children[count++];
      if(!node){
        node=document.createElement('button');
        node.type='button';
        node.innerHTML='<b></b><span class="pt-range"><i></i></span><code></code><small></small><em></em>';
        node.onclick=()=>bind(memo.get(node));
        table.append(node);
      }
      memo.set(node,{s,i:r.i});
      const chosen=s.selected===r.i,current=s.active===r.i;
      node.className=chosen?'pcp-current':current?'pg-active':'';
      node.dataset.choice=String(r.i);
      node.children[0].textContent=r.i<0?t('Idle','停留'):'Q'+r.i;
      const bar=node.querySelector('i'),length=r.score/scale*50;
      bar.style.left=(50+Math.min(0,length))+'%';
      bar.style.width=Math.abs(length)+'%';
      bar.style.backgroundColor=chosen?'#ffd365':r.score>0?'#89caa1':'#90aecf';
      node.children[2].textContent=(ranked?'':'N ')+r.score.toFixed(2);
      node.children[3].textContent=s.vision?(s.angles?'D '+(s.angles[r.i]*180/Math.PI).toFixed(1)+'°':''):
        r.target?xy(r.target):'';
      const branch=r.i<0?t('Stay','原位'):r.push?t('Push','推'):t('Arc','绕');
      node.children[4].textContent=(chosen?'✓ ':'')+(ranked?branch:'');
      node.title=(r.i<0?t('Stay','原位'):'Q'+r.i)+' · '+r.score+(r.gap==null?'':' · '+(s.vision?'gap ':'c ')+r.gap)+
        (r.target?' · XY '+r.target.join(', '):'');
    }
    while(table.children.length>count)table.lastElementChild.remove();
  };
}

// Several real visits to the same short Python source line can compute
// different target coordinates. The margin and highlight refer to that visit.
export function highlight(row,text,op,pretty){
  if(!op.span){
    if(row.querySelector('mark'))row.replaceChildren(pretty(text));
    return;
  }
  const [l,r]=op.span;
  const m=document.createElement('mark');
  m.append(pretty(text.slice(l,r)));
  row.replaceChildren(pretty(text.slice(0,l)),m,pretty(text.slice(r)));
  return m;
}
export function annotate(btn,s){
  if(s.op.key!=='candidate'&&s.op.key!=='idle')return;
  const tag=document.createElement('span');
  tag.className='pg-tag';
  tag.textContent=s.op.key==='idle'?'−1':'Q'+s.op.data[0];
  btn.querySelector('b').after(tag);
}
