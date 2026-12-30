import {invoke} from '../calls.js';
// Independent browser implementation of the 6.2 starter's deterministic move rule.
// Only row-major intersections and deterministic genmove are supported here.
const N=19, size=N*N;
export const limit=1536, pass=size, komi=7.5;
const points=Array.from({length:size},(_,p)=>p);
const col=p=>p%N, row=p=>Math.floor(p/N);
export const vertex=p=>p===pass?'pass':'ABCDEFGHJKLMNOPQRST'[col(p)]+(N-row(p));
const neighbors=points.map(p=>points.filter(q=>Math.abs(col(p)-col(q))+Math.abs(row(p)-row(q))===1));
const diagonal=points.map(p=>points.filter(q=>Math.abs(col(p)-col(q))===1&&Math.abs(row(p)-row(q))===1));
const edge=points.map(p=>[9-Math.abs(col(p)-9),9-Math.abs(row(p)-9)].sort((a,b)=>a-b));

// The source consumes one 24-bit fraction per legal intersection. BigInt
// preserves 64-bit wrapping in both the seed mixer and xorshift recurrence.
function random(seed){
  const word=n=>BigInt.asUintN(64,n);
  let s=BigInt(seed);
  s=word((s^(s>>30n))*0xbf58476d1ce4e5b9n);
  s=word((s^(s>>27n))*0x94d049bb133111ebn);
  s=(s^(s>>31n))|1n;
  return ()=>{
    s^=s>>12n; s^=word(s<<25n); s^=s>>27n;
    return Number(word(s*2685821657736338717n)>>40n)/16777216;
  };
}
export function start(seed=1){
  if(![1,2,3,4].includes(seed))throw new RangeError('Player seed must be 1 to 4');
  return {
    seed,draw:random(seed),board:new Uint8Array(size),history:new Set(),
    moves:[],passes:0,result:null,side:1,rank:[],counts:[],choice:null,decision:null,revision:0,played:false,
  };
}

// Rebuild connected chains and their unique liberties by flood fill. This
// avoids the original engine's incremental bitset representation.
function chains(board){
  const at=[];
  for(const p of points){
    if(!board[p]||at[p])continue;
    const g={side:board[p],members:[p],air:new Set()};
    at[p]=g;
    for(const q of g.members)for(const r of neighbors[q]){
      if(!board[r])g.air.add(r);
      else if(!at[r]&&board[r]===g.side){at[r]=g;g.members.push(r)}
    }
  }
  return at;
}
function distances(board,side){
  const d=new Uint8Array(size).fill(30),queue=[];
  for(const p of points)if(board[p]===side){d[p]=0;queue.push(p)}
  for(const p of queue)if(d[p]<10)for(const q of neighbors[p]){
    if(d[q]>d[p]+1){d[q]=d[p]+1;queue.push(q)}
  }
  return d;
}

// Score the position as played. A vacant region belongs to one side only
// when every bordering stone is of that color. No dead-stone adjudication.
export function area(board){
  const seen=new Uint8Array(size),counts=[0,0,0],owner=board.slice();
  for(const p of points){
    if(board[p]){counts[board[p]]++;continue}
    if(seen[p])continue;
    const region=[p];
    seen[p]=1;
    let mask=0;
    for(const i of region)for(const j of neighbors[i]){
      if(board[j])mask|=board[j];
      else if(!seen[j]){seen[j]=1;region.push(j)}
    }
    if(mask===1||mask===2){
      counts[mask]+=region.length;
      for(const i of region)owner[i]=mask;
    }
  }
  const black=counts[1],white=counts[2],margin=black-white-komi;
  return {black,white,owner,margin,score:(margin>0?'B+':'W+')+Math.abs(margin)};
}
function candidate(s,p,groups){
  const {board,side}=s;
  const adjacent=neighbors[p],free=adjacent.filter(q=>!board[q]);
  const linked=[...new Set(adjacent.map(q=>groups[q]).filter(Boolean))];
  const allies=linked.filter(g=>g.side===side),foes=linked.filter(g=>g.side!==side);
  const dead=foes.filter(g=>g.air.size===1).flatMap(g=>g.members);
  if(!free.length&&!dead.length&&!allies.some(g=>g.air.size>1))return null;
  const next=board.slice();
  next[p]=side;
  dead.forEach(q=>{next[q]=0});
  if(s.history.has(String.fromCharCode(...next)))return null;
  return {p,adjacent,free,allies,foes,dead,next};
}
function shape(s,g,m){
  const {p,adjacent,free,allies,foes,dead}=m;
  const {side,board}=s;
  const mass=(groups,n)=>groups.reduce((a,b)=>a+(b.air.size===n?b.members.length:0),0);
  const friends=adjacent.filter(q=>board[q]===side).length;
  const enemies=adjacent.length-friends-free.length;
  const diagonalOwn=diagonal[p].some(q=>board[q]===side);
  const diagonalEnemy=diagonal[p].filter(q=>board[q]===3-side).length;
  const shared=new Set(free);
  for(const group of allies)for(const q of group.air)shared.add(q);
  shared.delete(p);
  let liberties=shared.size+adjacent.filter(q=>g[q]?.side===3-side&&g[q].air.size===1).length;
  if(allies.length&&dead.length>1)liberties=Math.max(liberties,2);
  return {
    friends,enemies,liberties,diagonalOwn,diagonalEnemy,room:free.length,
    eye:!free.length&&!enemies&&diagonalEnemy<(adjacent.length===4?2:1),
    save:mass(allies,1),defend:mass(allies,2),attack:mass(foes,2),pressure:mass(foes,3),
    weak:allies.filter(x=>x.air.size<=4).length,
    stones:1+allies.reduce((n,b)=>n+b.members.length,0),captured:dead.length,
    connected:allies.length,opposing:foes.length,
  };
}

// Apply single-precision rounding at the boundaries of the source's float
// additions. The geometric prior, tactical terms and noise are separate stages.
const f=Math.fround;
function prior(p,us,them,opening){
  const [a,b]=edge[p],nearest=Math.min(us,them);
  let v=0;
  const add=n=>{v=f(v+f(n))};
  if(!a)add(Math.max(us,them)<=2?-1.8:-4.5);
  if(a===1)add(-f(1.35)-f(f(.9)*opening));
  if(a===2||a===3){
    add(.5+opening);
    if(b<=4&&nearest>=5)add(opening*f(f(3-f(f(.32)*Math.abs(b-3)))-f(f(.22)*Math.abs(a-3))));
  }
  if(a>=5)add(-f(1.2)*opening);
  if(a>=2&&a<=4&&nearest>=3)add(opening*f(nearest<=6?.8:.45));
  if(them<=3&&us<=4)add(1.2);
  if(them<=3&&us===2)add(.55);
  if(us<=2&&them>us+2)add(-2);
  if(them<=2&&us>them+2)add(-1.25);
  return v;
}

function tactics(v,t,p,us,them,last){
  const add=n=>{v=f(v+f(n))};
  const log=n=>f(Math.log1p(Math.min(64,n)));
  const {friends,enemies,diagonalOwn,diagonalEnemy,room,liberties,
         connected,opposing,save,defend,attack,pressure,captured,stones,weak,eye}=t;
  if(room<2&&!enemies)add(-1.5);
  if(connected===1&&!save&&!defend&&friends>=2)add(-1);
  if(friends===1&&!enemies&&!diagonalOwn&&us+2<them)add(-.75);
  if(connected>1&&(enemies||diagonalEnemy))add(f(1.1)+f(f(.4)*weak));
  if(opposing>1&&(friends||diagonalOwn))add(1.35);
  if(diagonalOwn&&room>=2&&them<=3)add(.5);
  if(!connected&&enemies>=2&&room<=2&&!captured)add(-1.6);
  if(enemies&&connected&&room>=2)add(.4);
  if(eye&&!save)add(-13);
  if(captured)add(f(f(3.9)+f(f(1.4)*log(captured)))+(save?f(1.2):0));
  else if(liberties<=1)add(-6.5-log(stones));
  else if(liberties===2&&room<=1)add(-.85);
  if(save&&liberties>=2)add(f(f(2.6)+f(f(1.55)*log(save)))+f(liberties>2?1.2:-.7));
  if(attack&&liberties>1)add(f(f(1.35)+f(f(.73)*log(attack)))+(opposing>1?f(.4):0));
  if(defend&&liberties>=3)add(f(.9)+f(f(.53)*log(defend)));
  if(pressure&&liberties>=2)add(f(.32)+f(f(.28)*log(pressure)));
  if(last!=null&&last!==pass&&Math.min(us,them)<=3){
    const a=Math.abs(row(last)-row(p)),b=Math.abs(col(last)-col(p));
    const r=a+b+Math.max(a,b);
    add(r<=3?.65:r<=6?.32:0);
  }
  if(eye||(liberties===1&&!captured))add(-4);
  return v;
}

export const lines=[
  'side = board.to_play()',
  'groups = chains(board)',
  'moves = legal_points(board, groups)',
  'own, enemy = distances(board, side)',
  'v = opening_scores(moves, own, enemy)',
  'v = apply_tactics(v, groups, last_move)',
  'v += 0.45 * random_units(len(moves))',
  'n = maximum(1, (100 * exp(.8 * minimum(v, 8))).astype(int))',
  'stop = best(v) < -2.8 or ahead_after_pass(board)',
  'keep = n >= max(n) // 2',
  'choice = PASS if stop else best_move(moves, n, keep)',
  'board.play(choice)',
  'if board.passes == 2: score_area(board, komi=7.5)',
];
export function* step(s){
  if(s.result||s.moves.length>=limit)return true;
  const trace=(line,value)=>{s.revision++;return {line,value:String(value)}};
  s.side=1+s.moves.length%2;
  s.played=false;s.rank=[];s.choice=null;
  yield trace(0,s.side===1?'●':'○');
  const groups=invoke('chains',()=>chains(s.board));
  yield trace(1,new Set(groups.filter(Boolean)).size);
  const moves=points.filter(p=>!s.board[p]).map(p=>invoke('candidate',()=>candidate(s,p,groups))).filter(Boolean);
  yield trace(2,moves.length);
  const us=invoke('distances',()=>distances(s.board,s.side)),them=invoke('distances',()=>distances(s.board,3-s.side));
  yield trace(3,'19 × 19 × 2');
  const occupied=s.board.filter(Boolean).length;
  const opening=Math.max(0,f(1-f(occupied/110)));
  const base=moves.map(({p})=>invoke('prior',()=>prior(p,us[p],them[p],opening)));
  yield trace(4,'max '+Math.max(-100,...base).toFixed(3));
  const adjusted=moves.map((m,i)=>invoke('tactics',()=>tactics(base[i],shape(s,groups,m),m.p,us[m.p],them[m.p],s.moves.at(-1))));
  yield trace(5,'max '+Math.max(-100,...adjusted).toFixed(3));
  const v=adjusted.map(x=>f(x+f(f(.45)*invoke('s.draw',()=>s.draw()))));
  yield trace(6,'max '+Math.max(-100,...v).toFixed(3));
  const counts=v.map(x=>Math.max(1,Math.trunc(f(100*f(Math.exp(f(f(.8)*Math.min(x,8))))))));
  const best=Math.max(0,...counts), min=Math.floor(best/2);
  // Record the actual components before the board changes. Inspecting a
  // decision must never draw another random number or alter the opening.
  const top=moves.map((_,i)=>i).sort((i,j)=>counts[j]-counts[i]).slice(0,4);
  const weak=Math.max(-100,...v)<f(-2.8);
  const ahead=!!(s.passes&&occupied>160&&invoke('area',()=>area(s.board)).margin*(s.side===1?1:-1)>0);
  const stop=weak||ahead;
  s.decision={stop,weak,ahead,move:s.moves.length+1,side:s.side,legal:moves.length,top:top.map(i=>({
    point:vertex(moves[i].p),base:base[i],tactics:adjusted[i]-base[i],
    noise:v[i]-adjusted[i],score:v[i],weight:counts[i]
  }))};
  yield trace(7,'max '+best);
  yield trace(8,stop?'True':'False');
  s.counts=Array(size+1).fill(0);
  if(stop)s.counts[pass]=1;
  else {
    moves.forEach(({p},i)=>{if(counts[i]>=min){s.counts[p]=counts[i];s.rank.push(p)}});
    yield trace(9,s.rank.length);
  }
  const move=stop?null:moves[counts.indexOf(best)];
  s.choice=move?.p??pass;
  yield trace(10,vertex(s.choice));
  if(move){
    s.board=move.next;s.history.add(String.fromCharCode(...s.board));s.passes=0;
  }else s.passes++;
  s.moves.push(s.choice);s.played=true;
  yield trace(11,vertex(s.choice));
  if(s.passes===2)s.result=invoke('area',()=>area(s.board));
  yield trace(12,s.result?.score??(s.passes+' / 2'));
  return !!s.result||s.moves.length>=limit;
}
