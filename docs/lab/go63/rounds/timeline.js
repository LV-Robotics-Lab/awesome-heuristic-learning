import {snapshot} from './history.js?v=rounds1';
import {pass} from '../engine.js?v=rounds1';

// Keep each observation at its own C++ boundary. Matching by frame number or
// percent through a search would compare unlike operations in several players.
function leader(values){
  let top=values[pass]>0?pass:-1;
  for(let i=0;i<pass;i++)if(values[i]>0&&(top<0||values[i]>values[top]))top=i;
  return top;
}
export function annotate(log){
  const spans=[],choice=[],byStage=new Map(),clock=[0];
  for(let i=0;i<log.rows;i++){
    const {stage,line,values}=snapshot(log,i);
    let s=spans.at(-1);
    if(!s||stage!==s.stage){
      s={stage,line,start:i,end:i};
      spans.push(s);byStage.set(stage,s);
    }
    s.end=i;
    choice.push(leader(values));
  }
  for(const {stage,start,end} of spans){
    const duration=stage===2||stage===3||stage===4?4100:stage===5?900:stage===0?300:520;
    for(let i=start;i<=end;i++)clock.push(clock.at(-1)+duration/(end-start+1));
  }
  return {log,choice,byStage,spans,clock};
}
export function atTime(tape,time){
  const {clock}=tape;
  let lo=0,hi=clock.length-2;
  while(lo<hi){
    const j=(lo+hi+1)>>1;
    if(clock[j]<=time)lo=j;else hi=j-1;
  }
  return lo;
}
export function partner(tape,index,peer){
  if(!peer)return -1;
  const {stage,active}=snapshot(tape.log,index),mine=tape.byStage.get(stage),theirs=peer.byStage.get(stage);
  if(!theirs)return -1;
  const j=theirs.start+index-mine.start;
  if(j>theirs.end)return -1;
  // Candidate enumeration and reweighting order can diverge.
  return active===snapshot(peer.log,j).active?j:-1;
}
export function divergence(a,b){
  if(!a||!b)return -1;
  for(let i=1;i<a.log.rows;i++){
    const j=partner(a,i,b);
    if(j>=0&&a.choice[i]>=0&&b.choice[j]>=0&&a.choice[i]!==b.choice[j])return i;
  }
  return -1;
}
export function title(s,t){
  return [
    t('Read the position','读取局面'),
    t('Prior at the root','根节点先验'),
    t('Root visits','根节点访问次数'),
    t('Score each point','逐点评分'),
    t('Weight a candidate','给候选点赋权'),
    t('Revise a weight','修正落点权重'),
    t('Return root weights','返回落点权重'),
    t('Choose a move','选定落点'),
    t('Base search returns','基础搜索返回')
  ][s];
}
export function stack(d,s){
  const name=d.module.lines.nested?'base.search':'Player::search';
  const path=['genmove','Player::search'];
  if(d.module.lines.nested&&[1,2,8].includes(s))path.push(name);
  if(s===1)path.push('root');
  if(s===2)path.push(d.v==='6.2'?'simulate':'iter');
  if(s===3)path.push('choices');
  if(s===4||s===5)path.push('out');
  if(s===6)path.push('return');
  if(s===7)return 'genmove › max(out)';
  return path.join(' › ');
}
// The bridge supplies the search arguments and chooses the first maximum,
// the two operations of the upstream GTP driver relevant to genmove.
export function locate(d,{stage:s,line}){
  const lines=d.module.lines;
  if(s===0)return {at:lines.call,code:'Player::search(board, history, budget, out)'};
  if(s===6)return {at:65,driver:true,code:'int fresh=player.search(b,h,budget,out);'};
  if(s===7)return {at:77,driver:true,code:'if(best<0 || out[p]>out[best])best=p;'};
  const fallback=['','root → prior',d.v==='6.2'?'simulate(start) → count':'iter → root->e[j].n','choices[p]','out[moves[j].move]','out[option.p]','','','base.search → out'];
  return {at:line,code:fallback[s]};
}
