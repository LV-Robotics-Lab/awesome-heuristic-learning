// JavaScript port of the observation wrapper in demo.py and controller.py.
// The original g1.c and the MuJoCo 3.5.0 C solver run together in WebAssembly.
const Q=36,N=29,DT=.02,H=10;
const clip=(x,l,h)=>Math.max(l,Math.min(x,h));
export const framesMax=601;
export function instantiate(wasm,model){
  const mod=new WebAssembly.Module(wasm),imports={};
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    const lib=imports[module]??={};
    lib[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unsupported simulator import '+name)};
  }
  const e=new WebAssembly.Instance(mod,imports).exports;
  e._initialize();
  const allocate=n=>{const ptr=e.allocate(n);if(!ptr)throw Error('No simulation memory');return ptr};
  const data=allocate(model.byteLength);
  new Uint8Array(e.memory.buffer,data,model.byteLength).set(new Uint8Array(model));
  const version=e.open(data,model.byteLength);
  if(version!==3005000)throw Error('MuJoCo model version '+version);
  const view=(ptr,n)=>new Float64Array(e.memory.buffer,ptr,n);
  // Finish growing linear memory before taking any long-lived typed views.
  const policy=allocate(e.g1_bytes());
  let next=allocate((763+N*3+framesMax*Q)*8);
  const reserve=n=>{const p=next;next+=8*n;return view(p,n)};
  const obs=reserve(763),act=reserve(N),prev=new Float64Array(N);
  const neutral=reserve(N),scale=reserve(N),traces=view(e.observations(),4*128);
  const q=view(e.state(),Q),v=view(e.velocity(),35),ctrl=view(e.goal(),N),lim=view(e.limits(),58);
  const goal=reserve(framesMax*Q);
  const pose=i=>goal.byteOffset+i*Q*8;
  const rots=new Float64Array(9*framesMax),velocity=new Float64Array(N*framesMax);
  const selected=new Uint16Array(H);
  let count=0,tick=0,sum=0,worst=0;
  const R=()=>view(e.rot(q.byteOffset+24),9);
  const record=()=>({
    tick,sim:q.slice(),ref:goal.slice(tick*Q,tick*Q+Q),t:e.time(),
    // Dedicated scratch data, independent of the simulation and policy.
    left:view(e.display(pose(tick),0),31*7).slice(),
    right:view(e.display(q.byteOffset,1),31*7).slice()
  });
  e.g1_scale(neutral.byteOffset,scale.byteOffset);
  function reset(sequence){
    count=sequence.length/Q;
    if(!Number.isInteger(count)||count<2||count>framesMax||!sequence.every(Number.isFinite))
      throw Error('Expected finite qpos[T,36]');
    tick=sum=worst=0;
    goal.set(sequence);
    for(let i=0;i<count;i++){
      rots.set(view(e.rot(pose(i)+24),9),i*9);
      const a=Math.max(0,i-1),b=Math.min(i+1,count-1);
      for(let j=0;j<N;j++)velocity[i*N+j]=(goal[b*Q+j+7]-goal[a*Q+j+7])/((b-a)*DT);
    }
    e.reset();
    q.set(goal.subarray(0,Q));
    for(let j=0;j<N;j++){
      const l=lim[2*j],h=lim[2*j+1];
      q[7+j]=clip(q[7+j],.95*l+.05*h,.05*l+.95*h);
    }
    for(let j=0;j<3;j++)v[j]=(goal[Q+j]-goal[j])/DT;
    e.diff(pose(1)+24,pose(0)+24);
    for(let j=3;j<6;j++)v[j]/=DT;
    v.set(velocity.subarray(0,N),6);
    e.forward();
    e.g1_reset(policy);prev.fill(0);
    return record();
  }
  function observe(){
    if(tick+1>=count)throw Error('No more reference frames');
    const now=R().slice();
    for(let j=0;j<N;j++)obs[j]=q[7+j]-neutral[j];
    obs.set(v.subarray(6),29);obs.set(v.subarray(3,6),58);
    for(let k=0;k<3;k++)obs[61+k]=-now[6+k];
    obs.set(prev,64);
    for(let i=0;i<H;i++){
      const idx=selected[i]=Math.min(tick+1+5*i,count-1);
      const g=idx*Q,base=selected[0],at=93+67*i;
      obs.set(goal.subarray(g+7,g+36),at);
      obs.set(velocity.subarray(idx*N,(idx+1)*N),at+N);
      for(let j=0;j<3;j++){
        let u=0;
        for(let k=0;k<3;k++)u+=(goal[g+k]-goal[base*Q+k])*rots[base*9+k*3+j];
        obs[at+58+j]=u;
        for(let c=0;c<2;c++){
          let a=0;
          for(let k=0;k<3;k++)a+=now[k*3+j]*rots[9*idx+k*3+c];
          obs[at+61+2*j+c]=a;
        }
      }
    }
    return {indices:selected.slice(),observation:obs.slice(),rotation:now};
  }
  function apply(){
    e.clear();
    if(e.g1_step(policy,obs.byteOffset,act.byteOffset)!==0)throw Error('Nonfinite motor target');
    for(let j=0;j<N;j++)prev[j]=(act[j]-neutral[j])/scale[j];
    return {targets:act.slice(),ops:traces.slice(0,4*e.visits())};
  }
  function step(){
    ctrl.set(act);
    for(let i=0;i<4;i++){
      const warning=e.step();
      if(warning)throw Error('MuJoCo warning '+warning);
    }
    if(!q.every(Number.isFinite))throw Error('Nonfinite state');
    tick++;
    let square=0;
    for(let i=7;i<Q;i++)square+=(q[i]-goal[tick*Q+i])**2;
    sum+=square;
    const height=Math.abs(q[2]-goal[tick*Q+2]),tilt=Math.abs(R()[8]-rots[9*tick+8]);
    const reason=Number(height>.25)+2*Number(tilt>.8);
    worst=Math.max(worst,height);
    return {...record(),height,tilt,reason,worst,rms:Math.sqrt(sum/(tick*N)),instant:Math.sqrt(square/N),
      complete:tick===count-1||reason!==0};
  }
  return {reset,observe,apply,step,scale:scale.slice(),neutral:neutral.slice(),version};
}
