import {verified} from '../upstream.js';
export const revision='1eee18e784b768a96a762386da5f245502f4fa72';
export const upstream='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/'+revision+'/extensions/bandits/';
export const schedule='https://github.com/SMPyBandits/SMPyBandits/blob/89723f14fdb084a1b7a4a94cd1ba2996162a3882/SMPyBandits/configuration_nonstationary.py#L132-L275';
export const names=['A2','Global','S160','W500'];
export const total=20000;
export const pins={
  'policies.hpp.txt':'f55c0c1452cc1bf91c2259d75d98c98ae19d40a003b132e4a693254874c06008',
  'scores.csv':'ebad95af66af04e3005e31f4d8dd88d2600996c5e5b113bb57a81052f41f6f1b',
  'arena.hpp.txt':'dc5574750811f5efef2c2d7da08800ac3848c2b9f8c4179dd4caebcd87208bdc',
  'bandit.wasm':'3751b953f4d4565324949c3f8a6d931d96d3ceacf283a317ad2c5ec63b4a45cb'
};

async function read(name){
  const res=await fetch(new URL(name,import.meta.url));
  if(!res.ok)throw Error(name+' '+res.status);
  const bytes=await verified(await res.arrayBuffer(),pins[name]);
  return name.endsWith('.wasm')?bytes:new TextDecoder().decode(bytes);
}
export function published(csv){
  const cases={},means=Array.from({length:8},()=>Array(4).fill(0));
  for(const row of csv.trim().split('\n').slice(1)){
    const [p,seed,,method,loss,paid,resets]=row.split(',');
    const i=names.indexOf(method);
    means[+p][i]+=(+loss)/128;
    (cases[p+'-'+seed]??=[])[i]={regret:+loss,reward:+paid,resets:+resets};
  }
  return {cases,means};
}
export async function init(){
  const [policies,csv,arena,wasm]=await Promise.all(Object.keys(pins).map(read));
  const reject=()=>{throw Error('Unexpected WASI call')};
  const {instance:{exports:api}}=await WebAssembly.instantiate(wasm,{
    wasi_snapshot_preview1:{fd_close:reject,fd_seek:reject,fd_write:reject,poll_oneoff:reject}
  });
  api._initialize();
  const text={policies,arena};
  const archive=published(csv);
  function report(side){
    const start=api.trace_for(side);
    const rows=new Float64Array(api.memory.buffer,start);
    const [size,action,reward,paid,loss,resets,retested,phase,arms,turn,delay,count]=rows;
    const state=[],events=[];
    for(let i=0;i<arms;i++){
      const [odds,w0,l0,t0,n0,w,l,t,n,draw]=rows.subarray(12+i*10);
      state.push({odds:odds/1000,w0,l0,t0,n0,w,l,t,n,draw});
    }
    for(let i=0;i<size;i++)events.push(Array.from(rows.subarray(72+i*6,78+i*6)));
    return {action,reward,paid,regret:loss/1000,resets,retested,phase,turn,delay,count,state,events};
  }
  return {
    text,archive,
    start(problem,seed){
      if(!Number.isInteger(problem)||problem<0||problem>5||!Number.isInteger(seed)||seed<9600||seed>9727)throw Error('Case');
      api.begin_trial(problem,seed);
    },
    seek(round,stop=0,side=0){
      const index=api.advance_to(round,stop,side);
      return {index,players:names.map((_,i)=>report(i))};
    },
    // The verification pass compares the complete 4 × 20,000 action/reward
    // stream, accumulated reward and regret, and reset count against C++.
    log(){return new Uint8Array(api.memory.buffer,api.history_ptr(),4*total*16).slice()}
  };
}
