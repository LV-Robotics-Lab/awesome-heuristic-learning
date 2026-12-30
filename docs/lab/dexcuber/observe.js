// Cube-local geometry. The initial state is reconstructed from stickers alone.
// Read all later states from the twenty measured ball-joint orientations.
import {Vector3,Quaternion,Matrix4} from "./math182.js";
const ord="URFDLB",hinges="RLBFUD",rad=Math.PI/180;
const V=Vector3,Q=Quaternion;
const x=new V(1,0,0);
export const rotated=new Q().setFromAxisAngle(x,-Math.PI/2);
const unit=new Q();
export function pose(centres,tables){
  const x=new V(...tables.normal[ord.indexOf(centres[1])]),z=new V(...tables.normal[ord.indexOf(centres[0])]);
  const basis=new Matrix4().makeBasis(x,new V().crossVectors(z,x),z);
  return new Q().setFromRotationMatrix(basis).normalize();
}
export function bodyTurn(token){
  return new Q().setFromAxisAngle(token[0]==="x"?x:new V(0,0,1),(token.endsWith("'")?1:-1)*Math.PI/2);
}
const fromTable=arr=>arr.map(v=>new V(...v));
const basis=([a,b])=>new Matrix4().makeBasis(a,b,new V().crossVectors(a,b));
export function makeObserver(tables,homes){
  const up=fromTable(tables.up),right=fromTable(tables.right),normal=fromTable(tables.normal);
  const home=fromTable(homes),names=new Map();
  const addr=v=>v.x+3*v.y+9*v.z;
  const colors=home.map((h,i)=>{
    names.set(addr(h),i);
    return normal.map((n,j)=>n.dot(h)===1?j:null).filter(x=>x!==null);
  });
  const stickers=Array.from({length:54},(_,k)=>{
    const f=Math.floor(k/9);
    const loc=normal[f].clone().addScaledVector(right[f],k%3-1).addScaledVector(up[f],1-Math.floor(k%9/3));
    return [names.get(addr(loc)),f];
  });
  const q=new Q(),l=new V(),n=new V();
  function rotations(state){
    const slots=home.map(()=>[]);
    for(let k=0;k<54;k++){
      if(k%9===4)continue;
      const [here,f]=stickers[k];slots[here].push([ord.indexOf(state[k]),f]);
    }
    const targets=new Array(20);
    for(const slot of slots){
      const src=slot.map(([j])=>normal[j]),dst=slot.map(([,f])=>normal[f]);
      const h=src.reduce((a,n)=>a.add(n),new V());
      const i=names.get(addr(h));
      if(i==null||targets[i])throw Error("Duplicate piece");
      const m=basis(dst).multiply(basis(src).transpose());
      targets[i]=new Q().setFromRotationMatrix(m).normalize();
    }
    return targets;
  }
  function initialize(d,state,initial,grip){
    if(d.time!==0||grip.length!==54||d.qpos.length!==147)throw Error("Bad initial state");
    const a=d.qpos;
    a.fill(0);
    a.set([initial.w,initial.x,initial.y,initial.z],3);
    rotations(state).forEach((r,i)=>a.set([r.w,r.x,r.y,r.z],13+i*4));
    a.set(grip,93);
    if(read(a)!==state)throw Error("Bad physical initialization");
  }
  function read(a){
    const out=Array(54).fill(null);
    for(let j=0;j<6;j++)out[9*j+4]=ord[j];
    for(let i=0;i<20;i++){
      const k=13+4*i;
      q.set(a[k+1],a[k+2],a[k+3],a[k]);
      l.copy(home[i]).applyQuaternion(q);
      for(const j of colors[i]){
        n.copy(normal[j]).applyQuaternion(q);
        let f=-1;
        for(let g=0;g<6;g++)if(n.dot(normal[g])>Math.cos(10*rad)){f=g;break}
        if(f===-1)return null;
        const row=Math.round(1-l.dot(up[f])),col=Math.round(1+l.dot(right[f]));
        const slot=f*9+3*row+col;
        if(out[slot]||row<0||row>2||col<0||col>2)return null;
        out[slot]=ord[j];
      }
    }
    return out.join("");
  }
  function evaluate(a,state,expected,tilted){
    const wanted=rotations(state);
    let dot=1,drift=0;
    for(let i=0;i<20;i++){
      const k=13+4*i;
      q.set(a[k+1],a[k+2],a[k+3],a[k]);
      dot=Math.min(dot,Math.abs(q.dot(wanted[i])));
    }
    for(let j=0;j<6;j++)drift=Math.max(drift,Math.abs(a[7+j]-expected[j]));
    const frame=new Q(a[4],a[5],a[6],a[3]).normalize().angleTo(tilted||unit);
    const measured=read(a);
    const block=2*Math.acos(dot);
    return {ok:measured===state&&Math.max(block,drift,frame)<=10*rad,stickers:measured,block_deg:block/rad,hinge_deg:drift/rad,frame_deg:frame/rad};
  }
  return {initialize,read,evaluate};
}
export function targets(move,angles){
  const i=hinges.indexOf(move[0]);
  if(i===-1||move.includes("2"))throw Error("Expected one quarter turn");
  angles[i]+=move[1]==="'"?Math.PI/2:-Math.PI/2;
  return i;
}
export function logical(t,i,rot){
  return i<rot?({U:"F",F:"D",R:"R"}[t[0]]+t.slice(1)):t;
}
export function describe(planner,tables,state,mode,meta){
  const p=planner.plan(state,mode);
  const turns=p.hand.flatMap(planner.tokens);
  const rot=turns.indexOf("x'");
  if(rot>=0)turns.splice(rot,1);
  const stages=p.hand.map(alg=>planner.tokens(alg).filter(t=>t!=="x'").length);
  // A half turn has two equivalent windings. Use D -> U on the right,
  // reflected on the left. Reversing both quarters preserves the endpoint
  // but changes the middle sticker state. Preserve each CFOP milestone.
  const linked=meta?.skills?.[p.label],end=turns.length-(linked?stages[3]:0);
  const cuts=new Set([rot,stages[0],stages[0]+stages[1],turns.length-stages[3]]);
  for(let i=0;i+1<end;i++){
    const t=turns[i];
    if(t!==turns[i+1]||cuts.has(i+1))continue;
    if(t==="R'"&&meta?.skills?.["C:R2"]&&meta.skills["I:R2"])turns[i]=turns[i+1]="R";
    else if(t==="L"&&meta?.skills?.["L:L2"])turns[i]=turns[i+1]="L'";
    i++;
  }
  const canonical=planner.normalize(tables.views[p.code].map(i=>state[i]).join(""));
  const expected=[canonical];
  const moves=turns.map((t,i)=>logical(t,i,rot));
  for(const m of moves)expected.push(planner.turn(expected[expected.length-1],m));
  if(expected.at(-1)!==planner.solved)throw Error("Inconsistent sticker plan");
  const pickup=tables.pickup[p.code][Number(rot>0)];
  const original=moves.map(t=>p.code[ord.indexOf(t[0])]+t.slice(1)).join(" ");
  if(planner.apply(state,original)!==planner.solved)throw Error("Invalid input-frame solution");
  return {plan:{state,turns,stages,pickup,initial:ord,input_frame:true,mode,oll:p.number,pll:p.label,rot:Math.max(0,rot),centres:p.code,original},expected,moves};
}
