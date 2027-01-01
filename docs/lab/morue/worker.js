// AGPL-3.0-only · LV Robotics Lab, 2027-01-01
import {start} from './engine.js?v=mc1';
const load=async file=>{
  const r=await fetch(new URL(file,import.meta.url));
  if(!r.ok)throw Error(file+' · '+r.status);
  return r;
};
const core=Promise.all([start(),load('positions.json').then(r=>r.json())]);
let openings,sense;
function key(state){
  const a=state.fen.split(' ');
  return a.slice(0,3).join(' ')+' '+(state.ep?a[3]:'-');
}
async function run({setup,model,d,line,mode}){
  const [engine,positions]=await core;
  let fen=positions.find(p=>p[0]===setup)?.[3];
  if(/^dev\d{1,4}$/.test(setup)){
    openings??=load('openings.txt').then(r=>r.text()).then(s=>s.trim().split('\n'));
    fen=(await openings)[Number(setup.slice(3))-1];
  }
  if(!fen)throw Error('Board');
  const seen=new Map(),played=[];
  // Resolve the line using Morue's actual move generator. Repetition is a
  // session rule, not carried into the engine's standalone search.
  let current;
  for(;;){
    current=engine(fen,Math.min(model,2),0);
    const k=key(current),repeat=(seen.get(k)||0)+1;seen.set(k,repeat);
    if(repeat>=3&&current.status==='play')current.status='repeat';
    const move=line[played.length];
    if(current.status!=='play'||!Object.hasOwn(current.legal,move))break;
    played.push(move);
    fen=current.legal[move];
  }
  const side=current.fen.split(' ')[1],isSense=model===3;
  const thinking=current.status==='play'&&side!==mode;
  const state={current,played,side,thinking,runs:[]};
  if(isSense){
    if(thinking){
      sense??=import('./sense/engine.js?v=cs1').then(m=>m.prepare());
      const s=(await sense)(fen,d);
      if(!Object.hasOwn(current.legal,s.best))throw Error('Move · '+s.best);
      state.runs[3]=s;
    }
  }else if(thinking){
    for(const v of mode==='watch'?[0,1,2]:[model])state.runs[v]=engine(fen,v,d);
  }
  return state;
}
self.onmessage=async ({data})=>{
  const {ticket}=data;
  try{self.postMessage({ticket,result:await run(data)})}
  catch(e){self.postMessage({ticket,error:e.message})}
};
