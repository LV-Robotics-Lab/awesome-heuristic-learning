// Four disks, one nonrotating square and a circular goal. Independent scalar
// evaluation of the Transport equations. Positions and arithmetic use float32.
import {penetration} from './contact.js';
const f=Math.fround;
const DT=f(.1), WALL=f(1.21), HALF=f(.075), SKIN=f(4/600), R=f(.03), GOAL=f(.15);
const TURN=f(Math.cos(f(Math.PI/2)));
const EDGE=[[1,0,TURN,1],[-1,0,TURN,1],[TURN,1,1,0],[-TURN,-1,1,0]];
const clip=x=>Math.max(-WALL,Math.min(WALL,x));
export const norm=(x,y)=>f(Math.sqrt(f(f(x*x)+f(y*y))));


export function transport(){
  const state=new Float32Array(20),force=new Float32Array(10),goal=new Float32Array(2);
  const obs=new Float32Array(44),action=new Float32Array(8);
  let shape,mass,done,steps,total,progress,gap,bump,touch;
  function reset(start,m){
    if(start.length!==12||!start.every(Number.isFinite)||(m!==50&&m!==70))throw Error('Invalid transport start');
    mass=m;
    state.fill(0);force.fill(0);action.fill(0);
    for(let i=0;i<5;i++){state[i*4]=start[i*2];state[i*4+1]=start[i*2+1]}
    goal.set(start.slice(10));
    gap=norm(f(state[16]-goal[0]),f(state[17]-goal[1]));
    shape=f(gap*100);
    steps=total=progress=bump=touch=0;done=false;
  }
  function observations(){
    for(let i=0;i<4;i++){
      const a=i*4,k=i*11;
      obs[k]=state[a];obs[k+1]=state[a+1];obs[k+2]=state[a+2];obs[k+3]=state[a+3];
      obs[k+4]=state[16]-goal[0];obs[k+5]=state[17]-goal[1];
      obs[k+6]=state[16]-state[a];obs[k+7]=state[17]-state[a+1];
      obs[k+8]=state[18];obs[k+9]=state[19];obs[k+10]=done?1:0;
    }
    return obs;
  }
  function actuate(raw){
    if(raw.length!==8||!raw.every(v=>Number.isFinite(v)&&Math.abs(v)<=1))throw Error('Invalid transport action');
    action.set(raw);force.fill(0);
    for(let j=0;j<8;j++)force[j]=action[j]*f(.6);
  }
  // Closest point on the four finite sides. All rotations stay zero. TURN
  // retains the residual cosine of a right angle in single precision.
  let sx,sy;
  function closest(x,y){
    let best=Infinity;
    for(let k=0;k<4;k++){
      const edge=EDGE[k],u=edge[2],v=edge[3];
      const a=f(state[16]+f(HALF*edge[0])),b=f(state[17]+f(HALF*edge[1]));
      const t=f(f(f(a-x)*u)+f(f(b-y)*v));
      const h=Math.min(HALF,Math.max(-HALF,t));
      const px=f(a-f(h*u)),py=f(b-f(h*v)),dist=norm(f(x-px),f(y-py));
      if(dist<best){best=dist;sx=px;sy=py}
    }
    return best;
  }
  function repel(i,j,dx,dy,limit){
    const d=norm(dx,dy);
    if(d>limit||d<f(1e-6))return false;
    const push=penetration(f(limit-d));
    const x=f(f(f(100*dx)/d)*push),y=f(f(f(100*dy)/d)*push);
    force[i]+=x;force[i+1]+=y;force[j]-=x;force[j+1]-=y;
    return true;
  }
  function pairs(){
    bump=0;
    for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){
      if(repel(2*i,2*j,f(state[4*i]-state[4*j]),f(state[4*i+1]-state[4*j+1]),R+R))bump++;
    }
    return bump;
  }
  function contacts(active){
    touch=0;
    for(let i=0;i<4;i++){
      if(!(active&(1<<i)))continue;
      const x=state[4*i],y=state[4*i+1];
      const d=closest(x,y);
      const u=f(sx-x),v=f(sy-y),a=f(state[16]-sx),b=f(state[17]-sy);
      const depth=d?f(f(f(u*a)+f(v*b))/d):0;
      const px=f(sx+(d?f(f(u/d)*depth):sx)),py=f(sy+(d?f(f(v/d)*depth):sy));
      if(repel(i*2,8,f(x-px),f(y-py),f(f(R+SKIN)+Math.abs(depth))))touch|=1<<i;
    }
    return touch;
  }
  function integrate(){
    for(let i=0;i<10;i++){
      const p=2*(i&~1)+(i&1);
      state[p+2]=f(state[p+2]*.75)+f(f(force[i]/(i<8?1:mass))*DT);
      state[p]=clip(f(state[p]+f(state[p+2]*DT)));
    }
  }
  function measure(){
    const edgeGap=closest(goal[0],goal[1]);
    gap=norm(f(state[16]-goal[0]),f(state[17]-goal[1]));
    done=edgeGap<f(GOAL+SKIN)||gap<norm(f(state[16]-sx),f(state[17]-sy));
    const next=f(100*gap);
    progress=done?0:f(shape-next);shape=next;total+=progress;steps++;
    return done;
  }
  return {state,force,goal,action,reset,observations,actuate,pairs,contacts,integrate,measure,
    get gap(){return gap},get progress(){return progress},get total(){return total},get steps(){return steps},
    get done(){return done},get touch(){return touch},get bump(){return bump},get mass(){return mass}};
}

// The native broad phase evaluates a body pair if any world in the batch
// is close. Each narrow-phase force is then computed in its own world.
// All 128 environments therefore keep running until the selected delivery.
const RANGE=f(.03+Math.sqrt(.075**2+.075**2));
export function batch(){
  const worlds=Array.from({length:128},()=>transport());
  const input=new Float32Array(128*44),scores=[];
  let clock=0;
  function reset(starts,mass){
    if(starts.length!==128)throw Error('Transport expects one complete 128-world batch');
    clock=0;scores.length=0;
    for(let i=0;i<128;i++){
      worlds[i].reset(starts[i],mass);
      scores.push({done:false,steps:0,reward:0});
    }
  }
  function observations(){
    for(let i=0;i<128;i++)input.set(worlds[i].observations(),44*i);
    return input;
  }
  function actuate(commands){
    if(commands.length!==1024)throw Error('Transport action batch has a different shape');
    for(let i=0;i<128;i++)worlds[i].actuate(commands.subarray(i*8,i*8+8));
  }
  function broad(){
    let mask=0;
    for(const w of worlds){
      const p=w.state;
      for(let i=0;i<4;i++)if((mask&(1<<i))===0&&norm(f(p[4*i]-p[16]),f(p[4*i+1]-p[17]))<=RANGE)mask|=1<<i;
      if(mask===15)break;
    }
    return mask;
  }
  function pairs(){for(const w of worlds)w.pairs()}
  function contacts(mask){for(const w of worlds)w.contacts(mask)}
  function integrate(){for(const w of worlds)w.integrate()}
  function measure(){
    clock++;
    for(let i=0;i<128;i++){
      const w=worlds[i],r=scores[i];
      w.measure();
      if(!r.done){r.done=w.done;r.steps=clock;r.reward+=w.progress}
      if(clock===200||clock===600||clock===1300)r['r'+clock]=r.reward;
    }
  }
  return {reset,worlds,scores,observations,actuate,broad,pairs,contacts,integrate,measure,
    get clock(){return clock}};
}
