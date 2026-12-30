// The exported tables are the same finite projections as the Python settle planner.
// The planner has no access to a scramble, seed, trajectory or simulator state.
function makePlanner(data) {
  const {solved, edge, corner, views, pair, slots, moves, graph} = data;
  const tree = Uint8Array.from(atob(graph), c=>c.charCodeAt(0));
  const order="URFDLB";
  const zip=(indices,s)=>indices.map(i=>s[i]).join("");
  const tokens=s=>s?s.split(" "):[];
  const turn=(s,t)=>zip(moves[t],s);
  const apply=(s,alg)=>tokens(alg).reduce(turn,s);
  const translate=(s,from,to)=>Array.from(s,c=>from.includes(c)?to[from.indexOf(c)]:c).join("");
  const original=(word,code)=>translate(word,order,code);
  const open=word=>translate(word,"FD","UF");
  const ensure=(ok,why)=>{ if(!ok)throw new Error(why||"解法自检未通过。") };
  const labels=faces=>Object.fromEntries(faces.flatMap((f,i)=>{
    const code=zip(f,solved);
    return f.map((_,j)=>[code.slice(code.length-j)+code.slice(0,code.length-j),[i,j]]);
  }));
  const faces=[labels(corner),labels(edge)];
  const parity=arr=>arr.reduce((odd,a,i)=>arr.slice(i+1).reduce((s,b)=>s^(b<a),odd),0);
  function decode(s,check=false) {
    const [cp,co,ep,eo]=[[],[],[],[]];
    for(const [g,indices]of [corner,edge].entries()){
      const target=g?ep:cp,orientation=g?eo:co;
      for(const slots of indices){
        const key=zip(slots,s);
        const pair=faces[g][key];
        if(!pair)throw new Error((g?"棱块 ":"角块 ")+key+" 的颜色或顺序不合法，请检查展开方向。");
        target.push(pair[0]);
        orientation.push(pair[1]);
      }
      if(check)ensure(new Set(target).size===indices.length,(g?"棱块":"角块")+"重复或缺少，请核对颜色。")
    }
    if(check){
      ensure(!(co.reduce((a,b)=>a+b,0)%3),"角块扭转量不合法，请检查角块颜色。");
      ensure(!(eo.reduce((a,b)=>a+b,0)%2),"有奇数条棱被翻转，请检查棱块颜色。");
      ensure(parity(cp)===parity(ep),"角块与棱块置换奇偶性不一致，请核对交换的位置。");
    }
    return {cp,co,ep,eo};
  }
  function normalize(source){
    const chars=Array.from(source.replace(/\s/g,""));
    ensure(chars.length===54,"需要 54 格，当前为 "+chars.length+" 格。");
    const centre=Array.from(order,(_,j)=>chars[9*j+4]);
    ensure(new Set(centre).size===6,"六个中心必须使用不同颜色。");
    for(const label of centre)ensure(chars.filter(c=>c===label).length===9,"每种中心色应出现 9 次，请核对色格。");
    const state=chars.map(c=>order[centre.indexOf(c)]).join("");
    decode(state,true);
    return state;
  }
  function parse(text,commands){
    const s=text.normalize("NFKC").replace(/[’‘′`]/g,"'").replace(/[\s,，]/g,"").toUpperCase();
    let i=0;
    function seq(n){
      ensure(n<=6,"括号层数过多。");
      const out=[];
      while(i<s.length && s[i]!==")"){
        if(s[i]==="("){
          i++;
          const part=seq(n+1);
          ensure(s[i]===")"&&part.length,"请补全括号中的公式。");
          i++;
          const m=s.slice(i).match(/^(?:[X*×]?(\d+))/);
          const repeats=m?Number(m[1]):1;
          ensure(repeats>=1&&repeats<=100,"重复次数应在 1 到 100 之间。");
          if(m)i+=m[0].length;
          for(let j=0;j<repeats;j++)out.push(...part)
        }else{
          const m=s.slice(i).match(/^([URFDLB])(2'|'2|2|')?/);
          ensure(m,"第 "+(i+1)+" 个字符无法识别。可用 U R F D L B、′、2 和括号。");
          i+=m[0].length;
          if(m[2]?.includes("2"))out.push(m[1],m[1]);else out.push(m[0]);
        }
        ensure(out.length<=800,"打乱过长，请直接粘贴 54 格。");
      }
      return out;
    }
    const words=seq(0);
    ensure(i===s.length,"出现未匹配的右括号。");
    if(commands)commands.push(...words);
    return words.reduce(turn,solved)
  }
  const mask=q=>slots.reduce((m,_,j)=>m|((q.cp[j+4]===j+4&&q.co[j+4]===0&&q.ep[j+8]===j+8)?1<<j:0),0);
  const bits=Array.from({length:16},(_,i)=>i.toString(2).split("1").length-1);
  function cross(s) {
    let q=decode(s);
    const parts=[[],[]];let side=0,cost=0;
    for(let i=0;i<70;i++){
      let flip=0;
      for(let j=0;j<11;j++)flip|=q.eo[j]<<j;
      const index=2048*(12*q.ep.indexOf(7)+q.ep.indexOf(5))+flip;
      const raw=tree[index+side*12*12*2048];
      if(raw===255)return null;
      if(!raw){
        if(side)break;
        side=1;
        if(parts[0].length)cost+=920;
        continue;
      }
      const t=data.codes[raw];
      parts[side].push(t);
      cost+=data.cost[side?t:open(t)];
      s=turn(s,t);q=decode(s);
    }
    const [extra,lr]=data.side[[q.ep.indexOf(4),q.ep.indexOf(6)]];
    const [before,after]=parts.map(g=>g.join(" "));
    const words=[before,after,lr].filter(Boolean).join(" ");
    const hand=[open(before),before?"x'":"",after,lr].filter(Boolean).join(" ");
    return {state:apply(s,lr),cost:cost+extra,before,after,lr,words,hand}
  }
  function handCost(word,side="R"){
    let cost=0;
    for(const t of tokens(word)){
      cost+=data.price[t];
      if(t[0]==="R"||t[0]==="L"){
        if(t[0]!==side)cost+=630;
        side=t[0]
      }
    }
    return {cost,side}
  }
  const cmp=(a,b)=>a<b?-1:a>b?1:0;
  function insertions(start){
    let paths=[{state:start.state,side:handCost(start.lr).side,cost:0,slots:[],tie:""}];
    for(let n=0;n<4;n++){
      const next=[];
      for(const path of paths){
        const q=decode(path.state),m=mask(q);
        if(m===15){next.push(path);continue}
        for(let i=0;i<4;i++){
          if(m>>i&1)continue;
          const c=q.cp.indexOf(4+i),e=q.ep.indexOf(8+i);
          const alg=pair[[m,i,c,q.co[c],e]];
          ensure(alg);
          const state=apply(path.state,alg);
          const h=handCost(alg,path.side);
          const chain=[...path.slots,[slots[i],alg]];
          const cost=path.cost+h.cost;
          next.push({state,side:h.side,cost,slots:chain,tie:chain.flat().join("\u0001"),
            rank:cost-2650*bits[mask(decode(state))]})
        }
      }
      paths=next.sort((a,b)=>a.rank-b.rank||cmp(a.tie,b.tie)).slice(0,18);
      if(paths.every(p=>mask(decode(p.state))===15))break;
    }
    return paths;
  }
  function orientations(s){
    const q=decode(s);
    const c=q.co.slice(0,4).join("");
    if(c==="0000")return [["",s]];
    const id=[0,1,2,3].map(j=>c.slice(j)+c.slice(0,j)).sort()[0];
    const answers=[];
    for(const head of ["","U","U'","U U"]){
      const alg=[head,data.orient[id]].filter(Boolean).join(" ");
      const after=apply(s,alg);
      if(data.pll[after])answers.push([alg,after])
    }
    return answers
  }
  const count=(text,fragment)=>text.split(fragment).length-1;
  function plan(source){
    const input=normalize(source);
    if(input===solved)return {input,initial:input,hand:["","","",""],fixed:["","","",""],slots:[],code:order,seen:24,names:["Cross","F2L","OLL","PLL"],label:"AUF",cost:0};
    let best=null,seen=0;
    const last=new Map();
    for(const [code,v]of Object.entries(views)){
      const grip=zip(v,input);
      const start=cross(translate(grip,code,order));
      if(!start)continue;
      seen++;
      const w=start.hand;
      const pre=start.cost+1000*count(w,"F")+600*Number(!!start.before)
        +1500*count(w,"F R")+2000*count(w,"F' R'")+1200*count(w,"F U")+1000*count(start.before,"F");
      for(const path of insertions(start)){
        if(!last.has(path.state))last.set(path.state,orientations(path.state));
        for(const [oll,post]of last.get(path.state)){
          const [label,pll]=data.pll[post];
          const cost=pre+path.cost+handCost([oll,pll].filter(Boolean).join(" "),path.side).cost
             +12000*Number(pll.includes("F"))+1800*count(pll,"F");
          const tie=[code,start.before,start.after,start.lr,path.tie,oll,pll,label].join("\u0001");
          if(best && (cost>best.cost || cost===best.cost&&tie>=best.tie))continue;
          const f2l=path.slots.map(z=>z[1]).join(" ");
          const names=["Cross","F2L","OLL","PLL"];
          const fixed=[start.words,f2l,oll,pll].map(alg=>original(alg,code));
          const hand=[start.hand,f2l,oll,pll];
          const initial=start.before?turn(grip,"x"):grip;
          best={cost,tie,code,names,fixed,hand,initial,input,slots:path.slots,label}
        }
      }
    }
    ensure(best);
    for(const [state,word] of [[input,best.fixed],[best.initial,best.hand]]){
      const result=apply(state,word.filter(Boolean).join(" "));
      ensure(normalize(result)===solved);
    }
    return {...best,seen}
  }
  return {normalize,parse,decode,turn,apply,plan,tokens,solved,order,orientations};
}

export {makePlanner};
