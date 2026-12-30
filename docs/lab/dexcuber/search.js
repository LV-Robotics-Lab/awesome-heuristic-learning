// Browser search uses the same projected edge graph, slot insertions and last-layer
// vocabulary as the native planner. Score the actual two-hand action durations.
const N=12*12*2048,LINE=2048*(7*12+5),order="URFDLB";
const bits=Array.from({length:16},(_,i)=>i.toString(2).split("1").length-1);
const dec=(s,type=Uint8Array)=>new type(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer);
const text=s=>s.join(" ");
const open=t=>({R:"R",F:"U",D:"F"}[t[0]]+t.slice(1));
const logical=(t,i,rot)=>i<rot?({R:"R",U:"F",F:"D"}[t[0]]+t.slice(1)):t;
const position=q=>2048*(12*q.ep.indexOf(7)+q.ep.indexOf(5))+q.eo.slice(0,11).reduce((a,b,i)=>a+(b<<i),0);
const mask=z=>+(z[4]===4&&z[16]===32)+2*(z[5]===5&&z[17]===33)+4*(z[6]===6&&z[18]===34)+8*(z[7]===7&&z[19]===35);
function encode(q){
  if(q.eo.some(v=>v))throw Error("Unoriented edge after Cross");
  const z=new Uint8Array(20);
  for(let j=0;j<8;j++)z[q.cp[j]]=j+8*q.co[j];
  for(let j=0;j<12;j++)z[8+q.ep[j]]=24+j;
  return z;
}
function guide(z,h){
  let buried=0;
  for(let j=0;j<4;j++)buried+=!!(z[4+j]&4)+(z[16+j]>31);
  return 3850*(4-bits[h])+440*(buried-2*bits[h]);
}
class Queue{
  constructor(){this.a=[]}
  push(el){
    let i=this.a.length;
    while(i){
      const j=(i-1)>>1;
      if(this.a[j].rank<=el.rank)break;
      this.a[i]=this.a[j];i=j;
    }
    this.a[i]=el;
  }
  pop(){
    const v=this.a,first=v[0],last=v.pop();
    if(v.length){
      let i=0;
      while(2*i+1<v.length){
        let j=2*i+1;
        if(j+1<v.length&&v[j+1].rank<v[j].rank)j++;
        if(last.rank<=v[j].rank)break;
        v[i]=v[j];i=j;
      }
      v[i]=last;
    }
    return first;
  }
}
function arcs(p,cost,pre){
  const keys=pre?"RFD":"RUF";
  const list=[];
  for(const f of keys)for(const t of [f,f+"'"]){
    const q=p.decode(p.turn(p.solved,t)),dest=q.ep.map((_,j)=>q.ep.indexOf(j));
    const tr=new Uint32Array(144),flip=new Uint16Array(2048);
    for(let i=0;i<144;i++)tr[i]=2048*(dest[Math.floor(i/12)]*12+dest[i%12]);
    for(let i=0;i<2048;i++){
      let odd=0;
      for(let j=i;j;j&=j-1)odd^=1;
      const v=i|(odd<<11);
      for(let j=0;j<11;j++)flip[i]|=(((v>>q.ep[j])&1)^q.eo[j])<<j;
    }
    const tok=pre?open(t):t;
    if(cost[tok]!=null)list.push({tr,flip,tok,price:cost[tok]});
  }
  return list;
}
function project(dist,pre,post,q,max){
  const start=position(q);
  if(dist[start]===65535)return [];
  const heap=new Queue(),out=[];
  heap.push({index:start,cost:0,rank:dist[start],moves:[],rot:-1});
  for(let n=0;n<990&&heap.a.length&&out.length<max;n++){
    const {index:i,cost,moves,rot}=heap.pop();
    const previous=rot>=0;
    if(previous&&i===LINE){
      out.push({moves,rot});continue;
    }
    if(!previous&&Math.floor(i/24576)===7&&!(i&128)){
      const c=cost+(moves.length?920:0);
      heap.push({index:i,cost:c,rank:c+dist[N+i],moves,rot:moves.length});
    }
    const len=moves.length;
    for(const {tok,price,tr,flip}of previous?post:pre){
      if(len>0&&len!==rot){
        const last=moves[len-1];
        if(last[0]===tok[0]&&(last!==tok||len-2>=rot&&moves[len-2]===tok))continue;
      }
      const k=tr[i>>11]+flip[i&2047];
      const d=dist[k+(previous?N:0)];
      if(d===65535)continue;
      heap.push({index:k,cost:cost+price,rank:cost+price+d,moves:[...moves,tok],rot});
    }
  }
  return out;
}
function key(z,h){
  return String.fromCharCode(...z,h.charCodeAt(0));
}
function keep(map,z,r){
  const id=key(z,r.hand);
  if((map.get(id)?.cost??Infinity)<=r.cost)return;
  const h=mask(z);r.h=h;r.z=z;r.rank=r.cost+guide(z,h);
  map.set(id,r);
}
function clean(word,rot=0){
  const a=[];
  for(const [i,t] of word.entries()){
    if(i===rot)a.push("|");
    if(t[0]!==a.at(-1)?.[0]){a.push(t);continue}
    if(t!==a.at(-1))a.pop();
    else if(a.at(-2)===t){a.pop();a.pop();a.push(t.length===1?t+"'":t[0])}
    else a.push(t);
  }
  return a.filter(t=>t!=="|");
}
function ranked(a,b){return a.rank-b.rank||a.cost-b.cost}
// Stage-local CFOP. The opening table tracks exactly four cross edges. The
// pair tables depend on two pieces and which earlier slots must survive.
// No top-layer identity, orientation or algorithm enters the prefix cost.
function staged(p,tables,meta,score,orientation,finish){
  const opp=t=>t.length===1?t+"'":t[0];
  const inverse=w=>w.slice().reverse().map(opp);
  const combine=(c,e)=>c*24+e;
  function arc(word,price){
    const a=p.decode(word.reduce(p.turn,p.solved));
    // Transformation of positions on walking backwards from the goal.
    const E=Uint8Array.from({length:24},(_,j)=>a.ep[j%12]+12*((j>=12)^a.eo[j%12]));
    const C=Uint8Array.from({length:24},(_,j)=>a.cp[j%8]+8*(((j>>3)+3-a.co[j%8])%3));
    return {word,price,E,C};
  }
  function reverse(goal,arcs,move){
    const done=new Map(),queue=new Queue();
    queue.push({id:goal,rank:0,word:[]});
    while(queue.a.length){
      const r=queue.pop();
      if(done.has(r.id))continue;
      done.set(r.id,r.word);
      for(const a of arcs){
        const id=move(r.id,a);
        if(!done.has(id))queue.push({id,rank:r.rank+a.price,word:a.word.concat(r.word)});
      }
    }
    return done;
  }
  const price={R:46,"R'":46,U:53,"U'":66,L:79,"L'":80,F:118,"F'":172};
  const turns=faces=>[...faces].flatMap(f=>[f,opp(f)]);
  const edge=(q,i)=>{const j=q.ep.indexOf(i);return j+12*q.eo[j]};
  const corner=(q,i)=>{const j=q.cp.indexOf(i);return j+8*q.co[j]};
  // DB cannot move after the x' rotation. Place it while the puzzle is
  // tilted, then use both hands to insert the remaining three cross edges.
  const head=reverse(7,turns("RFD").map(t=>arc([t],price[open(t)])),(j,a)=>a.E[j]);
  const triple=(a,b,c)=>576*a+24*b+c;
  const tail=reverse(triple(4,5,6),turns("RUFL").map(t=>arc([t],price[t])),
    (j,a)=>triple(a.E[Math.floor(j/576)],a.E[Math.floor(j/24)%24],a.E[j%24]));
  const units=[["U"],["U'"]];
  for(const a of turns("RLF")){
    for(const u of [["U"],["U'"],["U","U"]])units.push([a,...u,opp(a)]);
  }
  // If only a back slot remains open, flip its misoriented edge while it
  // is on U. The trigger leaves all four completed slots untouched.
  const flip=p.tokens("F R U R' U' F'");
  units.push(flip,inverse(flip));
  const triggers=units.map(word=>{
    const a=arc(word,word.reduce((c,t)=>c+price[t],word[0]==="F'"&&word[1]==="U'"?920:0));
    a.touch=0;
    for(let j=0;j<4;j++)if(a.C[4+j]!==4+j||a.E[8+j]!==8+j)a.touch|=1<<j;
    return a;
  });
  const pairs=new Map();
  function insert(held,slot,c,e){
    const key=4*held+slot;
    if(!pairs.has(key)){
      const safe=triggers.filter(a=>!(a.touch&held));
      pairs.set(key,reverse(combine(4+slot,8+slot),safe,(j,a)=>combine(a.C[Math.floor(j/24)],a.E[j%24])));
    }
    return pairs.get(key).get(combine(c,e));
  }
  function slots(q){
    let h=0;
    for(let j=0;j<4;j++)if(q.cp[j+4]===j+4&&!q.co[j+4]&&q.ep[j+8]===j+8&&!q.eo[j+8])h|=1<<j;
    return h;
  }
  function opening(input){
    const starts=[];
    for(const [code,index]of Object.entries(tables.views)){
      const source=p.normalize(index.map(i=>input[i]).join(""));
      const pre=head.get(edge(p.decode(source),7));
      if(!pre)continue;
      const q=p.decode(pre.reduce(p.turn,source));
      const post=tail.get(triple(edge(q,4),edge(q,5),edge(q,6)));
      if(!post)continue;
      const rot=pre.length;
      const {moves,hand,cost}=score([...pre.map(open),...post],"C",rot);
      const setup=tables.pickup[code][Number(!!rot)].reduce((n,t)=>n+meta.actions["C:"+t].ticks,0);
      const current=moves.map((t,i)=>logical(t,i,rot)).reduce(p.turn,source);
      const a={code,rot,first:moves,f2l:[],hand,cost:cost+setup,current};
      if(!moves.length&&code===order)return [a];
      starts.push(a);
    }
    return starts.sort((a,b)=>a.cost-b.cost).slice(0,20);
  }
  function prefix(input){
    let paths=opening(input);
    for(let n=0;n<4;n++){
      const out=[];
      for(const path of paths){
        const {current,hand}=path,q=p.decode(current),h=slots(q);
        if(h===15){out.push(path);continue}
        for(let i=0;i<4;i++){
          if(h>>i&1)continue;
          const word=insert(h,i,corner(q,i+4),edge(q,i+8));
          if(!word)continue;
          const move=score(clean([...path.f2l,...word]),score(path.first,"C",path.rot).hand);
          const cost=path.base??path.cost;
          out.push({...path,base:cost,hand:move.hand,cost:cost+move.cost,
                    f2l:move.moves,current:word.reduce(p.turn,current)});
        }
      }
      paths=out;
    }
    return paths.sort((a,b)=>a.cost-b.cost)[0];
  }
  function last(grid,hand){
    const mask=orientation(p.decode(grid));
    const [number,alg]=tables.lastLayer[mask]||[null,""];
    for(const align of ["","U","U'","U U"]){
      const oll=score(clean([...p.tokens(align),...p.tokens(alg)]),hand);
      const top=oll.moves.reduce(p.turn,grid);
      const q=p.decode(top);
      if(q.co.some(Boolean)||q.eo.some(Boolean))continue;
      const [label,word]=tables.pll[top];
      const pll=finish(label,word,oll.hand);
      return {number,label,oll,pll};
    }
    throw Error("Missing OLL alignment");
  }
  return input=>{
    const choice=prefix(input);
    if(!choice)throw Error("No cross and pair path");
    const {code,rot,first,f2l,hand,cost,current}=choice;
    const {number,label,oll,pll}=last(current,hand);
    const parts=[first,f2l,oll.moves,pll.moves];
    const original=parts.flat().map((t,i)=>{
      const s=logical(t,i,rot);
      return code[order.indexOf(s[0])]+s.slice(1);
    });
    if(original.reduce(p.turn,input)!==p.solved)throw Error("Invalid CFOP path");
    if(rot)first.splice(rot,0,"x'");
    return {code,cost:cost+oll.cost+pll.cost,hand:parts.map(text),fixed:[text(original)],label,number};
  };
}
export function policy(p,tables,cache,meta){
  const dist=dec(cache.distance,Uint16Array),offset=dec(cache.offset,Uint32Array),ids=dec(cache.ids,Uint16Array);
  const pre=arcs(p,cache.price,true),post=arcs(p,cache.price,false);
  const tick=key=>meta.actions[key].ticks;
  function score(word,hand="C",rot=0){
    let cost=0;
    const moves=word.slice();
    for(let i=0;i<moves.length;i++){
      let t=moves[i],f=t[0];
      if(hand==="L"&&"RF".includes(f)){cost+=tick("L>I")+790+(t==="R'"?4600:0);hand="I"}
      if(hand==="C"&&f==="L"){cost+=tick("C>I");hand="I"}
      if(hand==="I"&&"FL".includes(f)){
        const b=f==="L"?"L":"C";cost+=tick("I>"+b)+360;hand=b;
      }
      if(f==="U"){
        const active=hand==="L"?"U'":"U";
        if(t===moves[i+1]&&i+1!==rot&&t!==active)moves[i+1]=t=moves[i]=active;
        if(t!==active)cost+=hand==="C"?220:260;
      }
      cost+=tick(hand+":"+t);
      if(t==="F'")cost+=3400;
      if(moves[i-1]==="F'"&&["R'","U'"].includes(t))cost+=6000;
      if(t==="R'"&&hand==="I"&&moves[i-1]==="U'")cost+=550;
      if(i!==rot&&moves[i-1]==="F"&&["U","U'","R'"].includes(t))cost+=490;
      if(i+1===rot)cost+=tick("C:x'");
    }
    return {cost,hand,moves};
  }
  function finish(label,word,hand){
    const moves=p.tokens(word),s=meta.skills?.[label];
    if(!s)return score(clean(moves),hand);
    // Both U-perms enter from the R/F grip. Keep the R2 direction and
    // the exact trained word. Only the AUFs are independent turns.
    let cost=hand==="L"?tick("L>I"):0;
    if(hand!=="C")cost+=tick("I>C");
    const start=moves.findIndex(t=>t[0]==="R");
    if(start<0||s.tokens.some((t,i)=>t!==moves[start+i]))return score(clean(moves),hand);
    cost+=s.keys.reduce((n,k)=>n+tick(k),0);
    cost+=score(moves.slice(0,start)).cost+score(moves.slice(start+s.keys.length)).cost;
    return {cost,moves,hand:"C"};
  }
  const entries=cache.entries.map(([alg,tr])=>{
    const word=p.tokens(alg);
    return {tr:dec(tr),C:score(word,"C"),I:score(word,"I"),L:score(word,"L")};
  });
  function starts(input){
    const result=new Map();
    for(const [code,indices]of Object.entries(tables.views)){
      const source=p.normalize(indices.map(i=>input[i]).join(""));
      for(const {moves,rot}of project(dist,pre,post,p.decode(source),32)){
        const fixed=moves.map((t,i)=>logical(t,i,rot));
        const state=fixed.reduce(p.turn,source);
        const q=p.decode(state),ends=cache.endings[[q.ep.indexOf(4),q.ep.indexOf(6)]];
        for(const side of ends.slice(0,6)){
          const cross=clean([...moves,...p.tokens(side)],rot);
          const path=score(cross,"C",rot);
          const pickup=tables.pickup[code][Number(!!rot)];
          for(const t of pickup)path.cost+=tick("C:"+t);
          const grid=path.moves.map((t,i)=>logical(t,i,rot)).reduce(p.turn,source);
          const z=encode(p.decode(grid));
          if(z[12]!==28||z[13]!==29||z[14]!==30||z[15]!==31)throw Error("Invalid Cross");
          keep(result,z,{...path,base:{code,rot,grid,first:path.moves},slots:[]});
        }
      }
    }
    return [...result.values()].sort(ranked).slice(0,116);
  }
  function expand(frontier,n=1650,k=14){
    const best=new Map();
    for(const path of frontier){
      const {h,z,hand,cost}=path;
      if(h===15){keep(best,z,path);continue}
      for(let slot=0;slot<4;slot++){
        if(h>>slot&1)continue;
        const c=z[slot+4],e=z[slot+16]-24;
        const id=2*((4*h+slot)*24*12+12*c+e)+Number(hand!=="L");
        const end=Math.min(offset[id]+k,offset[id+1]);
        for(let j=offset[id];j<end;j++){
          const a=entries[ids[j]],tr=a.tr,s=a[hand];
          const next=new Uint8Array(20);
          for(let r=0;r<20;r++)next[r]=tr[z[r]];
          keep(best,next,{hand:s.hand,cost:cost+s.cost,base:path.base,slots:[...path.slots,s.moves]});
        }
      }
    }
    return [...best.values()].sort(ranked).slice(0,n);
  }
  // The CFOP class predicates are evaluated on the output even when the
  // searched path happens to skip a stage.
  function easy(input){
    // Keep an already completed lower layer intact. A single outer turn is
    // handled by a direct stroke, with a real whole-cube pickup if needed.
    let best=null;
    for(const [code,indices]of Object.entries(tables.views)){
      const source=p.normalize(indices.map(i=>input[i]).join(""));
      const q=p.decode(source),pickup=tables.pickup[code][0];
      const time=pickup.reduce((n,t)=>n+tick("C:"+t),0);
      function add(parts,number,label){
        let total=time,hand="C";
        for(const [i,word]of parts.entries()){
          const s=i===3&&meta.skills?.[label]?finish(label,text(word),hand):score(word,hand);
          total+=s.cost;hand=s.hand;
        }
        if(best&&total>=best.cost)return;
        const original=parts.flat().map(t=>code[order.indexOf(t[0])]+t.slice(1));
        best={code,cost:total,hand:parts.map(text),fixed:[text(original)],label,number};
      }
      if([4,5,6,7].every(j=>q.cp[j]===j&&!q.co[j])&&[4,5,6,7,8,9,10,11].every(j=>q.ep[j]===j&&!q.eo[j])){
        const mask=orientation(q);
        const [id,alg]=tables.lastLayer[mask]||[null,""];
        for(const head of ["","U","U'","U U"]){
          const word=clean([...p.tokens(head),...p.tokens(alg)]),z=word.reduce(p.turn,source);
          if(!tables.pll[z])continue;
          const [label,last]=tables.pll[z];
          add([[],[],word,p.tokens(last)],id,label);
          break;
        }
      }
      for(const word of ["R","R'","R R","L","L'","L L","F","F'","F F"]){
        if(p.apply(source,word)===p.solved)add([p.tokens(word),[],[],[]],null,"AUF");
      }
    }
    return best;
  }
  function orientation(q){
    const c=q.co.slice(0,4).join(""),e=q.eo.slice(0,4).join("");
    return [0,1,2,3].map(j=>c.slice(j)+c.slice(0,j)+e.slice(j)+e.slice(0,j)).sort()[0];
  }
  let stage;
  function plan(input,mode="human"){
    const direct=easy(input);
    if(direct){
      if(p.apply(input,direct.fixed[0])!==p.solved)throw Error("Invalid endgame");
      return direct;
    }
    if(mode==="human"){
      stage??=staged(p,tables,meta,score,orientation,finish);
      return stage(input);
    }
    const start=starts(input);
    let frontier=start,answer=null;
    for(let depth=0;depth<4&&frontier.some(z=>z.h!==15);depth++)frontier=expand(frontier);
    for(const {base,slots,cost,hand,h}of frontier){
      if(h!==15)continue;
      if(answer&&cost>answer.cost)break;
      const f2l=slots.flat();
      const grid=f2l.reduce(p.turn,base.grid);
      for(const [first,top]of p.orientations(grid)){
        const [label,end]=tables.pll[top];
        const oll=score(clean(p.tokens(first)),hand);
        const pll=finish(label,end,oll.hand);
        const total=cost+oll.cost+pll.cost;
        if(answer&&total>=answer.cost)continue;
        const parts=[base.first,f2l,oll.moves,pll.moves];
        const {code,rot}=base;
        const original=parts.flat().map((t,i)=>{
          const s=logical(t,i,rot);return code[order.indexOf(s[0])]+s.slice(1);
        });
        const physical=parts.map(a=>a.slice());
        if(rot)physical[0].splice(rot,0,"x'");
        answer={code,cost:total,hand:physical.map(text),fixed:[text(original)],label,number:tables.lastLayer[orientation(p.decode(grid))]?.[0]};
      }
    }
    if(!answer)return p.plan(input);
    if(p.apply(input,answer.fixed[0])!==p.solved)throw Error("Plan validation failed");
    return answer;
  }
  return {...p,plan};
}
