// AGPL-3.0-only · LV Robotics Lab
// Indices below refer only to this worker response. Depth d can have
// several root passes in Stockfish, and some finish without a new leader.
import {notation} from './board.js?v=mc1';
import {number} from './trace.js?v=mc1';

export function visits(run,alt,tape,sense,fmt,t){
  const last=tape.at(-1);
  if(!last.end||!run)return [];
  const depths=new Map(),seen=new Map();
  let top,redo;
  for(const p of tape){
    if(!p.move)continue;
    if(!p.d||p.order===1||p.d!==top?.d)top=null;
    if(p.bound==='interrupted'){
      last.partial=p;
      continue;
    }
    if(p.better)top=p;
    if(top&&p.d<=(sense?run.completedDepth:run.depth)){
      depths.set(p.d,{d:p.d,k:top.count,move:notation(top.move),
        value:fmt(top.high,top.highKind),n:number(p.n)});
    }
    const key=p.d+'-'+p.move;
    const first=seen.get(key);
    if(sense&&first&&!first.better&&p.better&&p.d<=run.completedDepth){
      // Prefer a re-search in which the score stayed exactly the same.
      if(!redo||p.raw===first.raw)redo=[first,p];
    }
    seen.set(key,p);
  }
  last.rounds=[...depths.values()];
  const previews=[];
  if(last.partial)previews.push([last.partial,t('Cut short','中途停止')]);
  if(redo&&!last.partial){
    last.retry=redo;
    for(const q of redo)previews.push([q,q.better?t('Keep','保留'):t('Skip','跳过')]);
  }else if(sense){
    const chosen=last.rounds.at(-1);
    if(chosen)previews.push([tape[chosen.k],t('Best','首选')]);
    const leaf=tape.findLast(p=>p.leaf?.path?.includes('0000'));
    if(leaf&&previews.length<2)previews.push([leaf,t('Null move','空着')]);
  }else if(alt&&run.best!==alt.best){
    last.compare=[run.best,alt.best].map(m=>tape.findLast(q=>q.move===m&&q.d===run.depth)).filter(Boolean);
  }
  return previews;
}

export function decision(box,page,t,jump,fmt){
  const heading=s=>{
    const h=document.createElement('h4');
    h.textContent=s;box.append(h);
  };
  function link(k,label,values,row){
    const b=document.createElement('button');
    b.type='button';
    b.className='mc-visit';b.dataset.candidate=k;
    for(const v of [label,...values,'↗']){
      const el=document.createElement('span');el.textContent=v;b.append(el);
    }
    b.onclick=()=>jump(k,row);
    box.append(b);
  }
  if(page.partial){
    const p=page.partial;
    heading(t('Where the search stopped','搜索在哪里中断'));
    link(p.count,'#'+p.count,[notation(p.move),t('No return','无返回值'),number(p.nodes)+t(' nodes',' 节点')]);
  }
  if(page.retry){
    const [a,b]=page.retry;
    heading(a.raw===b.raw?t('Same score, different cutoff','分数没变，门槛变了'):t('A move reconsidered','同一手再搜一次'));
    for(const p of [a,b])link(p.count,'#'+p.count,[notation(p.move),p.raw+(p.raw===p.alphaRaw?' = ':p.raw>p.alphaRaw?' > ':' < ')+p.alphaRaw,
      p.better?t('Keep','保留'):t('Skip','跳过')],p.rows.findIndex(r=>r.line===1307&&r.returned));
  }
  if(page.compare?.length===2){
    heading(t('Compare these moves in this version','比较这版程序给两手棋的分数'));
    for(const p of page.compare){
      const focus=p.rows.findIndex(r=>r.leaf&&r.file==='eval'&&r.line===41||r.leaf&&r.file==='king'&&r.call.includes('tapered_king_value'));
      link(p.count,'#'+p.count,[notation(p.move),(p.better?'':'≤ ')+fmt(p.score),number(p.nodes)+t(' nodes',' 节点')],focus>=0?focus:undefined);
    }
  }
  if(page.rounds?.length){
    heading(t('Best move by depth · cumulative nodes','各层首选着法与累计节点数'));
    for(const r of page.rounds)link(r.k,'D'+r.d,[r.move,r.value,r.n]);
  }
}

export function shortcuts(box,items,go){
  box.replaceChildren();box.hidden=!items.length;
  for(const [p,title] of items){
    const b=document.createElement('button');
    b.type='button';b.dataset.jump=p.count;
    const tag=document.createElement('b');tag.textContent='#'+p.count;
    b.append(tag,document.createTextNode(' '+title));
    b.onclick=()=>{
      const i=p.rows.findIndex(x=>x.returned&&x.line===1307);
      go(p.count,i<0?undefined:i);
    };
    box.append(b);
  }
}
