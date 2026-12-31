// The upstream Python beam search calls this process for actual Wasm steps.
// A saved state contains the integration variables, never a future pose.
import {createInterface} from 'node:readline';
import {load} from './model.mjs';
import {reset,apply,interpolate,limits,contacts,friction,Judge} from '../../docs/lab/baoding/physics.js';
import {spec} from '../../docs/lab/baoding/model.js';

const {mj,m,d}=await load(process.argv[2]);
const bits=mj.mjtState.mjSTATE_INTEGRATION.value;
const buf=new mj.DoubleBuffer(mj.mj_stateSize(m,bits));

function capture(){
  mj.mj_getState(m,d,buf,bits);
  return Array.from(buf.GetView());
}
function step(ctrl){
  d.ctrl.set(ctrl);
  let depth;
  for(let i=0;i<10;i++){
    friction(m,d);mj.mj_step(m,d);
    if(limits(m,d))return null;
    depth=0;
    contacts(d,c=>{depth=Math.min(depth,c.dist)});
    if(depth<=-.002)return null;
  }
  const xyz=d.geom_xpos;
  return {q:Array.from(d.qpos.subarray(0,22)),v:Array.from(d.qvel.subarray(22)),
    p:Array.from(d.xpos.subarray(72)),tips:spec.tips.map(i=>[xyz[i*3],xyz[i*3+1],xyz[i*3+2]]),
    depth};
}
function verify(poses,knots=true){
  reset(mj,m,d);
  const judge=new Judge();
  const n=poses.length*(knots?5:1);
  for(let i=0;i<60+n;i++){
    const seg=Math.floor((i-10)/5);
    const q=seg<0?spec.hold:i-10>=n?poses.at(-1):!knots?poses[i-10]:
      interpolate(seg===0?spec.hold:poses[seg-1],poses[seg],i%5);
    apply(m,d,q);
    for(let j=0;j<10;j++){
      friction(m,d);mj.mj_step(m,d);judge.update(m,d);
    }
    if(judge.drop)break;
  }
  return judge.summary();
}
function run({op,data}){
  if(op==='cold'){
    reset(mj,m,d);
    return {ctrl:Array.from(d.ctrl),tips:spec.tips};
  }
  if(op==='restore'){mj.mj_setState(m,d,Float64Array.from(data),bits);return true}
  if(op==='capture')return capture();
  if(op==='step')return step(data);
  if(op==='verify')return verify(data);
  if(op==='replay')return verify(data,false);
  throw Error(op);
}
const lines=createInterface({input:process.stdin});
try{
  for await(const line of lines)console.log(JSON.stringify(run(JSON.parse(line))));
}finally{buf.delete();d.delete();m.delete()}
