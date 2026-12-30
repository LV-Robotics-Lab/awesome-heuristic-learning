// EnvPool's generator is mt19937. Its Linux build uses libstdc++'s
// generate_canonical<double,53> and the polar form of normal_distribution.
// The low 32 bits arrive first. Restart both streams for every new episode.
export const START=60_040_000;
export const COUNT=256;

export function mt19937(seed) {
  const state=new Uint32Array(624);
  state[0]=seed;
  for(let i=1;i<624;i++) {
    const x=state[i-1];
    state[i]=Math.imul(1812433253,x^(x>>>30))+i;
  }
  let ptr=624;
  function word(){
    if(ptr===624){
      for(let i=0;i<624;i++){
        const x=(state[i]&0x80000000)|(state[(i+1)%624]&0x7fffffff);
        state[i]=state[(i+397)%624]^(x>>>1)^((x&1)?0x9908b0df:0);
      }
      ptr=0;
    }
    let x=state[ptr++];
    x^=x>>>11;
    x^=(x<<7)&0x9d2c5680;
    x^=(x<<15)&0xefc60000;
    return (x^(x>>>18))>>>0;
  }
  return word;
}

function stream(seed,log){
  const word=mt19937(seed);
  let spare=null;
  function uniform(lo,hi){
    const u=Math.min(1-2**-53,(word()+word()*2**32)/2**64);
    return u*(hi-lo)+lo;
  }
  function normal(){
    if(spare!==null){
      const result=spare;
      spare=null;
      return result;
    }
    let x,y,r;
    do{
      x=uniform(-1,1);
      y=uniform(-1,1);
      r=x*x+y*y;
    }while(r>1||r===0);
    const scale=Math.sqrt(-2*log(r)/r);
    spare=scale*x;
    return scale*y;
  }
  return {uniform,normal};
}

export function initialize(key,seed,model,data,log) {
  if(!Number.isInteger(seed)||seed<START||seed>=START+COUNT)throw RangeError('Unknown EnvPool seed');
  const {uniform,normal}=stream(seed,log);
  const {qpos:q,qvel:v}=data; // mj_resetData has already installed qpos0.
  if(key==='pusher'||key==='reach'){
    const push=key==='pusher';
    if(!push)for(let i=0;i<2;i++)q[i]+=uniform(-.1,.1);
    let x,y;
    do{
      x=push?uniform(-.3,0):uniform(-.2,.2);
      y=uniform(-.2,.2);
    }while(push?Math.sqrt(x*x+y*y)<=.17:Math.sqrt(x*x+y*y)>=.2);
    q.set(push?[x,y,0,0]:[x,y],push?7:2);
    for(let i=0;i<(push?7:2);i++)v[i]+=uniform(-.005,.005);
    return;
  }
  const sigma=['walker','hopper'].includes(key)?.005:['stand','humanoid','pole'].includes(key)?.01:.1;
  const gaussian=['stride','double','trot'].includes(key);
  for(let i=0;i<q.length;i++)q[i]+=uniform(-sigma,sigma);
  for(let i=0;i<v.length;i++)v[i]+=gaussian?normal()*sigma:uniform(-sigma,sigma);
}
