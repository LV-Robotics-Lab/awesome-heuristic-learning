import {legal,cap} from './kernel.js';

export const number=x=>x.toLocaleString('en-US');
export const part=i=>'ABC'[i>>1]+(i%2?'ᵀ':'');
export const direction=d=>({U:'↑',D:'↓',L:'←',R:'→'})[d];
const cell=i=>'('+(1+(i>>2))+','+(1+i%4)+')';
const cpp='solve.cpp',pdb='patterns.h';
const path=d=>'main › search['+d+']';
const sign=x=>x>=0?'+'+x:String(x);

export function trace(run,round,t){
  const {nodes,limit}=round,root=nodes[0],solved=nodes.at(-1).status==='goal';
  const events=[],moves=[],neighbors=nodes.map(()=>({}));
  let packet;
  function open(depth,edge=null){
    packet={depth,edge,rows:[],start:events.length};
  }
  function mark(n,title,value,after=false,owner=path(packet.depth),file=cpp){
    const e={n,title,value:String(value),after,owner,file,packet,pos:events.length};
    packet.rows.push(e);events.push(e);
    return e.pos;
  }

  function enter(v){
    const d=v.depth;
    mark(52,t('Check the bound','检查下界'),d+' + '+v.h+(v.gate===52?' > ':' ≤ ')+limit);
    if(v.gate>=53)mark(53,t('Goal test','是否到达目标'),v.gate===53?t('Solved at ','已解出 · ')+d:'h = '+v.h);
    if(v.gate>=54)mark(54,t('Expansion budget','扩展预算'),number(v.before)+' / '+number(cap));
    if(v.gate===55)mark(55,t('Expand this board','扩展棋盘'),number(v.before+1));
  }
  function descend(v,c){
    const d=v.depth,h=v.h;
    const raw=h+Math.abs((c.tile>>2)-(v.hole>>2))+Math.abs(c.tile%4-v.hole%4)
      -Math.abs((c.tile>>2)-(c.next>>2))-Math.abs(c.tile%4-c.next%4);
    mark(57,t('Neighbor','相邻格'),direction(c.direction)+' '+cell(c.next));
    mark(58,t('Skip an immediate undo','跳过原路返回'),t('Continue','继续'));
    mark(59,t('Tile to move','要移动的滑块'),c.tile);
    mark(60,t('Distance update','距离增量'),h+' '+sign(raw-h)+' = '+raw);
    if(run.version===1&&c.line>=0){
      mark(66,t('Remove old conflict','减去原冲突'),raw+' − '+(raw-c.partial)+' = '+c.partial,false,path(d)+' › conflicts');
    }
    mark(68,t('Slide tile into the blank','将滑块移入空格'),c.tile+' · '+cell(c.next)+' → '+cell(v.hole),true);
    if(c.line>=0)mark(69,t('Add new conflict','加入新冲突'),c.partial+' + '+(c.h2-c.partial)+' = '+c.h2,true,path(d)+' › conflicts');
    if(run.version>=2){
      const banks=c.score.partitions;
      for(let i=0;i<banks.length;i+=2){
        const prefix=path(d)+' › toggleAll';
        mark(96,t('Update partition','更新分组')+' '+part(i),banks[i].costs.join(' + ')+' = '+banks[i].sum,true,prefix+' › Group::toggle',pdb);
        mark(97,t('Update transpose','更新转置')+' '+part(i+1),banks[i+1].costs.join(' + ')+' = '+banks[i+1].sum,true,prefix+' › Group::toggle',pdb);
        mark(98,t('Running maximum','当前最大值'),Math.max(...banks.slice(0,i+2).map(p=>p.sum)),true,prefix,pdb);
      }
      mark(70,t('Strongest lower bound','最强下界'),'h₂ = '+c.h2,true,path(d)+' › toggleAll');
    }
    const pos=mark(71,t('Search the child','递归进入子节点'),(d+1)+' + '+c.h2+(d+1+c.h2>limit?' > ':' ≤ ')+limit,
      true,path(d)+' › search['+(d+1)+']');
    neighbors[d][c.direction]=pos;
    return pos;
  }
  function restore(v,c){
    open(v.depth,c);
    if(run.version>=2)mark(72,t('Restore pattern keys','还原分组索引'),c.h2+' → '+v.h,true,path(v.depth)+' › toggleAll');
    mark(73,t('Restore parent board','还原父棋盘'),t('Blank ','空格 ')+cell(v.hole));
    mark(74,t('Returned result','递归返回'),c.ok?t('Keep ','保留 ')+c.direction:t('Failed · ','未解出 · ')+number(c.to-c.from));
    if(!c.ok)mark(75,t('Continue or stop','继续或停止'),number(c.to)+' / '+number(cap));
  }
  function explore(d){
    const v=nodes[d];
    if(d===0){
      open(0);
      if(!round.start){
        mark(90,t('Manhattan distance','曼哈顿距离'),v.score.taxicab,false,'main');
        if(run.version===1)mark(99,t('Include line conflicts','加上线性冲突'),v.h,false,'main › conflicts');
        else mark(100,t('Initial bound','初始下界'),v.h,false,'main › setupBoard');
      }
      mark(102,t('Depth threshold','深度阈值'),limit,false,'main');
      mark(103,t('Search the root','搜索根节点'),number(round.start),false,path(0));
    }else open(d);
    enter(v);
    if(d===0||v.gate!==55)moves[d]=events.length-1;
    const choices=legal(v.hole).filter(([,next])=>v.seen&(1<<next));
    for(const [dir,next] of choices){
      if(next===v.prev){
        open(d);
        mark(57,t('Neighbor','相邻格'),direction(dir)+' '+cell(next));
        mark(58,t('Immediate undo','原路返回'),t('Skip','跳过'));
        continue;
      }
      const c=v.children.find(edge=>edge.next===next);
      open(d,c);
      const i=descend(v,c);
      if(c===v.children.at(-1)){
        moves[d+1]=i;explore(d+1);
      }
      restore(v,c);
    }
  }
  explore(0);
  return {events,moves,neighbors,nodes,solved,limit,round,run};
}

// A search decision is a parent and its recorded immediate children.
// A source stop before a swap shows the parent. The post-swap trace shows its child.
export function at(trace,index){
  const event=trace.events[index],{depth,edge}=event.packet;
  const v=trace.nodes[depth],child=event.after&&edge;
  const g=depth+Number(Boolean(child)),score=child?edge.score:v.score;
  const tiles=child?edge.state:v.tiles;
  const terminal=!child&&v.status!=='expand';
  const progress=event.packet.rows.some(r=>r.n===73&&r.file==='solve.cpp')&&edge?edge.to:
    edge?edge.from:event.n===55?v.before+1:v.before;
  return {event,node:v,edge,child,g,score,tiles,terminal,progress};
}
