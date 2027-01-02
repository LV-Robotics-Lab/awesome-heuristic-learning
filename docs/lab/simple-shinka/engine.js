// Interpret only the eight arithmetic expressions of the pinned 699-byte
// controller. No source from the network is passed to eval or to Python.
import {verified} from '../upstream.js';
import {loadBox,simulateBox} from '../classic/box/physics.js?v=walk1';
import {invoke,nested} from '../calls.js';

export const sha='74d7b80b94d1737f2c62e3278b2f1390975565f3';
const repo='the-puzzler/program_synth_llm',path='src/program_synth/policy.py';
export const base='https://github.com/'+repo+'/blob/'+sha+'/';
export const link=base+path;
const digest='59db39b083718f8da2e1d920ad9f53f53b540a6aa7c978a0b0c800328e4d517e';
async function published(signal){
  const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),12000);
  const urls=['https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+path,
    'https://api.github.com/repos/'+repo+'/contents/'+path+'?ref='+sha,
    'https://cdn.jsdelivr.net/gh/'+repo+'@'+sha+'/'+path];
  const cancel=()=>stop.abort();
  signal.addEventListener('abort',cancel,{once:true});
  try{
    return await Promise.any(urls.map(async(url,i)=>{
      const r=await fetch(url,{signal:stop.signal,referrerPolicy:'no-referrer',credentials:'omit'});
      if(!r.ok)throw Error('HTTP '+r.status);
      const data=i===1?Uint8Array.from(atob((await r.json()).content),s=>s.charCodeAt(0)).buffer:await r.arrayBuffer();
      return verified(data,digest);
    }));
  }finally{
    clearTimeout(timer);stop.abort();signal.removeEventListener('abort',cancel);
  }
}

async function local(path,digest,signal){
  const res=await fetch(new URL(path,import.meta.url),{signal});
  if(!res.ok)throw Error('Missing '+path);
  return verified(await res.arrayBuffer(),digest);
}

export async function open(signal){
  const [source,world,streams]=await Promise.all([
    published(signal),
    local('../koriwalker/world.wasm','ea232080573c446299e7fdf2ab9d7db19eea3288abea66804698e0c1945540ea',signal),
    local('streams.json','ae71892692a8063d763a6a74e25a8bd3bee50d626795a6f40a4c140eff8b250c',signal)
  ]);
  signal.throwIfAborted();
  return create(source,world,JSON.parse(new TextDecoder().decode(streams)));
}

// NumPy 2 keeps results in float32 when either operand is a sensor scalar.
// Python constants and the return value of math.tanh are ordinary doubles.
const f=Math.fround;
function binary(lhs,rhs,op){
  const narrow=lhs.narrow||rhs.narrow;
  const apply=op==='*'?(a,b)=>a*b:op==='+'?(a,b)=>a+b:(a,b)=>a-b;
  return {narrow,read:narrow?state=>f(apply(f(lhs.read(state)),f(rhs.read(state)))):
    state=>apply(lhs.read(state),rhs.read(state))};
}
function equation(line,index){
  const [,name,expr]=line.match(/^    (f[1-4]|out[0-3]) = math\.tanh\((.*)\)$/);
  const names=['a','b','c','d','f1','f2','f3','f4','out0','out1','out2','out3'];
  if(name!==names[index])throw Error('Unexpected output order');
  function term(x){
    const n=names.indexOf(x);
    if(n>=0&&n<index)return {narrow:n<4,read:state=>state[n]};
    if(!/^\d+(?:\.\d+)?$/.test(x))throw Error('Unexpected operand');
    const value=Number(x);
    return {narrow:false,read:()=>value};
  }
  const tokens=expr.split(/\s*([+*-])\s*/);
  let i=0;
  function product(){
    let acc=term(tokens[i++]);
    while(tokens[i]==='*'){i++;acc=binary(acc,term(tokens[i++]),'*')}
    return acc;
  }
  let sum=product();
  while(i<tokens.length){const op=tokens[i++];sum=binary(sum,product(),op)}
  return state=>invoke('math.tanh',()=>Math.tanh(sum.read(state)));
}
function* main(env,expressions,emit){
  const obs=env.state;
  const pad=invoke('len',()=>obs.length)<4;
  yield emit(3,pad);
  if(pad)throw Error('Expected a full BipedalWalker observation');
  const v=env.variables=Array.from(obs.slice(0,4));
  yield emit(5,v);
  for(let i=0;i<8;i++){
    const value=expressions[i](v);
    v.push(value);
    yield emit(6+i,value);
  }
  const out=v.slice(8);
  yield emit(14,out);
  return out;
}
function* decide(env,expressions,emit){
  env.variables=[];env.applied=false;
  const output=yield* nested('main',main(env,expressions,emit));
  env.pending=output.map(x=>invoke('_clip',()=>Number.isNaN(x)?0:Math.max(-1,Math.min(1,x))));
  yield emit('clip',env.pending);
  invoke('env.step',()=>env.step(env.pending));
  env.applied=true;
  yield emit('physics',env.pose[0]-env.x0);
  return env.done;
}
export async function create(bytes,world,streams){
  const text=new TextDecoder().decode(await verified(bytes,digest));
  const expressions=text.split('\n').slice(5,13).map((s,i)=>equation(s,4+i));
  const kernel=await loadBox(world);
  return {
    text,
    reset(seed){
      const env=simulateBox(kernel,'walker',streams[seed]);
      return Object.assign(env,{limit:6000,x0:env.pose[0],variables:[]});
    },
    tick:(env,emit)=>nested('evaluate',decide(env,expressions,emit)),
    dispose:()=>kernel.dispose()
  };
}
