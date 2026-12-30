// Only this main-thread module sees both colors. The isolated engine receives
// one opposing move at a time, or a request to generate its own next move.
import {slug,revision,pass,sha256} from './engine.js?v=pachi';

export const rivals={pachi:'Pachi 500',gnu:'GNU Go 10',kata:'KataGo S65M'};
export const archiveURL=p=>'https://raw.githubusercontent.com/'+slug+'/'+revision+'/go/'+p.records;

export async function decodeRecords(bytes,config){
  if(await sha256(bytes)!==config.recordHash)throw Error('record-hash');
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const rows=(await new Response(stream).text()).trimEnd().split(/\r?\n/);
  if(rows.shift()!=='rival,seed,side,result,agreement,diff,peer_diff,trials,moves')throw Error('record-format');
  const games=config.rematch?{pachi:[]}:{pachi:[],gnu:[],kata:[]};
  for(const row of rows){
    const [key,rng,side,outcome,agreement,diff,peer,trials,list]=row.split(',');
    if(!Object.hasOwn(games,key))throw Error('record-rival');
    const partial=agreement==='unfinished',color=side==='B'?1:2;
    const moves=list.trim()?list.trim().split(/\s+/).map(Number):[];
    if(!['B','W'].includes(side)||!Number.isSafeInteger(+rng)||partial!==(!diff&&!peer&&!trials)||
       moves.some(m=>!Number.isInteger(m)||m<0||m>pass))throw Error('record-values');
    games[key].push({id:games[key].length,key,rival:rivals[key],seed:+rng,color,outcome,agreement,partial,
      margin:partial?null:+diff,peer:partial?null:+peer,trials:partial?null:+trials,moves,
      total:Math.floor((moves.length+2-color)/2)});
  }
  if(!Object.values(games).every(group=>group.length===512))throw Error('record-count');
  return games;
}

export const rematchHash='b4cdf14f79670b9f891f98fb1b573ea935b06bfd1634101412677d87642a317e';
export const rematchWins=358;
export const rematchData='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/tools/go/rematch.csv';

// Our games are stored separately from the author's three panels. If this
// optional archive is unavailable, the original panels must still work.
export async function fetchRematch(signal){
  const url=new URL('./rematch.csv.gz?v='+rematchHash.slice(0,10),import.meta.url);
  const response=await fetch(url,{credentials:'omit',signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])});
  if(!response.ok)throw Error('record-rematch');
  const {pachi}=await decodeRecords(await response.arrayBuffer(),{recordHash:rematchHash,rematch:true});
  if(pachi.filter(g=>g.outcome==='win').length!==rematchWins)throw Error('record-results');
  return pachi.map(row=>({...row,key:'rerun',rival:'Pachi 500 · rerun'}));
}

export async function fetchRecords(config,signal){
  const urls=[archiveURL(config),'https://cdn.jsdelivr.net/gh/'+slug+'@'+revision+'/go/'+config.records];
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname))
    urls.unshift(new URL('../../media/sources/'+config.local+'-games.csv.gz',import.meta.url));
  for(const url of urls){
    try{
      const r=await fetch(url,{credentials:'omit',signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])});
      if(r.ok)return await decodeRecords(await r.arrayBuffer(),config);
    }catch{signal.throwIfAborted()}
  }
  throw Error('record-download');
}

// Compare after the program has committed a move. Stop before consuming a
// reply to a different position. A partial record cannot certify a result.
export class RecordCheck {
  constructor(game){
    this.game=game;
    this.index=this.matched=this.trials=0;
    this.failure='';
    this.done=game.moves.length===0;
  }
  next(){
    if(this.done)throw Error('record-end');
    if(1+this.index%2===this.game.color)return {type:'advance'};
    return {type:'play',move:this.game.moves[this.index]};
  }
  accept(state,decision){
    const game=this.game;
    const ours=1+this.index%2===game.color;
    const actual=state.moves[this.index],expected=game.moves[this.index];
    if(this.done||state.ply!==this.index+1||ours!==!!decision||(ours&&decision.choice!==actual))
      throw Error('record-sync');
    this.index++;
    if(ours)this.trials+=decision.fresh;
    if(actual!==expected)this.failure='move';
    else if(ours)this.matched++;
    const atEnd=this.index===game.moves.length;
    if(!this.failure&&state.finished!==(!game.partial&&atEnd))this.failure='length';
    if(!this.failure&&atEnd&&!game.partial){
      if(state.area-state.komi!==game.margin)this.failure='margin';
      else if(this.trials!==game.trials)this.failure='trials';
    }
    this.done=atEnd||!!this.failure;
  }
}
