// One MjData for the experiment, a separate MjData for post-step drawings.
// No target trace, decisions or results are imported into this worker.
import init from '../../vendor/mj42/init.js';
import {verified} from '../../upstream.js';
import {pin} from './pin.js';

const utf=new TextDecoder();
export async function asset(file,signal){
  const sha=pin.sha256[file];
  if(!sha)throw Error('Missing digest for '+file);
  const res=await fetch(new URL(file+'?v='+sha.slice(0,12),import.meta.url),{signal});
  if(!res.ok)throw Error(file+' HTTP '+res.status);
  return verified(await res.arrayBuffer(),sha);
}

async function physics(signal){
  const res=await fetch(new URL('../../vendor/mj42/mujoco.bin',import.meta.url),{signal});
  if(!res.ok)throw Error('MuJoCo '+res.status);
  const wasmBinary=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='4.2.0')throw Error('MuJoCo 4.2.0 required');
  return mj;
}
async function controller(signal){
  const {instance}=await WebAssembly.instantiate(await asset('policy.wasm',signal),{});
  const c=instance.exports;
  c._initialize();
  const view=(name,n)=>new Float64Array(c.memory.buffer,c[name](),n);
  return {reset:c.reset,run:c.control,input:view('input',38),cmd:view('output',12),
          state:view('memory_state',22),trace:view('trace',320*7)};
}
async function perturbations(signal){
  // The stress variant uses the same NumPy random stream and sample order.
  const [py,text]=await Promise.all([
    import('../../jepa2265/source.js').then(m=>m.runtime()),asset('noise.py',signal)]);
  py.runPython(utf.decode(text));
  const fn=py.globals.get('perturbations');
  return (seed,bias)=>{
    const table=fn(seed,bias),v=table.getBuffer('f64');
    try{
      if(v.data.length!==6250*40)throw Error('Invalid stress packet');
      return v.data.slice();
    }finally{v.release();table.destroy()}
  };
}
const angle=c=>Math.acos(Math.max(-1,Math.min(1,c)))*180/Math.PI;
const trio=()=>[-1,-1,-1];

export async function experiment(signal){
  const [mj,c]=await Promise.all([physics(signal),controller(signal)]);
  const vfs=new mj.MjVFS(),force=new mj.DoubleBuffer(6),trials=new Map();
  const name=(obj,i)=>mj.mj_id2name(m,mj.mjtObj[obj].value,i);
  let noisy,noise,m,d,visual,world,base,hammer,bobs,bodies,buf,config,cfg,group;
  let k,nxt,mincos,peak,fail,reason,first,release,impulse,count,contacts,checked;
  const releaseData=()=>{visual?.delete();d?.delete();m?.delete();m=d=visual=undefined};
  async function load(which){
    if(!trials.has(which)){
      const data=await asset(which+'.bin',signal);
      const json=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
      if(json.dt!==.002||json.steps!==6250||json.cases.length!==500)throw Error('Bad trial inputs');
      trials.set(which,json);
    }
    return trials.get(which);
  }
  let journal=[];
  const priorQ=new Float64Array(22),priorState=new Float64Array(22),priorImpulse=new Float64Array(3);
  async function reset(which,seed,check=false){
    if(!['course','stock','unitree','stress'].includes(which))throw Error('Unknown condition');
    if(!Number.isInteger(seed)||seed<90031000||seed>=90031500)throw Error('Seed out of range');
    group=which;
    [world]=await Promise.all([load(group),
      group==='stress'&&!noisy?perturbations(signal).then(fn=>{noisy=fn}):null]);
    cfg=world.cases[seed-90031000];
    if(cfg.seed!==seed)throw Error('Wrong seed');
    noise=group==='stress'?noisy(seed,cfg.bias):null;
    buf=noise?new Float64Array(cfg.lag*12):null;
    const xml=world.template.map((s,i)=>s+(cfg.values[i]??'')).join('');
    releaseData();
    m=mj.MjModel.from_xml_string(xml,vfs);
    if(m.nq!==22||m.nv!==21||m.nu!==12||m.nsensordata!==38)throw Error('Unexpected Go2 model');
    d=new mj.MjData(m);
    visual=new mj.MjData(m);
    const names=Array.from({length:m.nbody},(_,i)=>name('mjOBJ_BODY',i));
    const geoms=Array.from({length:m.ngeom},(_,i)=>name('mjOBJ_GEOM',i));
    base=names.indexOf('base');hammer=names.indexOf('hammer0');
    bobs=[0,1,2].map(i=>geoms.indexOf('bob'+i));
    if(base!==1||hammer!==m.nbody-3||Math.min(...bobs)<0)throw Error('Invalid collision groups');
    bodies=m.geom_bodyid.slice();
    const {values,start,...meta}=cfg;
    const {template,cases,...layout}=world;
    config={...meta,...layout,group,bodies:names};
    checked=check?1:0;
    rewind();
    return config;
  }
  function rewind(){
    mj.mj_resetData(m,d);d.qpos.set(cfg.start);
    mj.mj_forward(m,d);
    d.qfrc_applied.set(d.qfrc_bias.slice(-3),m.nv-3);
    journal=[];c.reset();buf?.fill(0);
    k=nxt=count=peak=0;mincos=1;fail=reason='';first=trio();release=trio();
    impulse=[0,0,0];contacts=[0,0,0];
  }
  function score(){
    if(fail)return fail;
    if(d.qpos[0]<world.finish)return 'timeout';
    if(Math.abs(d.qpos[1])>.30)return 'finish';
    return Math.min(...impulse)<.5?'miss':'pass';
  }
  function collision(){
    contacts[0]=contacts[1]=contacts[2]=0;
    if(!d.ncon)return;
    const pairs=d.contact;
    try{
      for(let j=0;j<d.ncon;j++){
        const pair=pairs.get(j);
        const g1=pair.geom1,g2=pair.geom2;
        pair.delete();
        const a=bodies[g1],b=bodies[g2];
        if((a===0&&b===base)||(b===0&&a===base))fail='body';
        if((a>=hammer&&b>0&&b<hammer)||(b>=hammer&&a>0&&a<hammer)){
          const h=Math.max(a,b)-hammer;
          if(g1===bobs[h]||g2===bobs[h]){
            mj.mj_contactForce(m,d,j,force);
            const n=Math.max(0,force.GetView()[0]);
            contacts[h]+=n;impulse[h]+=n*.002;
            journal.push([187,h,n,impulse[h]]);
            if(first[h]<0)first[h]=d.time;
          }
        }
      }
    }finally{pairs.delete()}
  }
  function tick(){
    journal=[];
    const q=d.qpos;
    priorQ.set(q);priorState.set(c.state);priorImpulse.set(impulse);
    if(nxt<3&&q[0]>=cfg.gates[nxt]){
      release[nxt]=k*.002;
      d.qfrc_applied[m.nv-3+nxt]=0;
      journal.push([162,nxt,q[0],cfg.gates[nxt]]);
      nxt++;
    }
    mj.mj_step1(m,d);
    journal.push([164,d.time]);
    const s=d.sensordata,packet=c.input;
    if(noise){
      const at=k*40,a=noise[at],b=noise[at+1];
      for(let i=4;i<38;i++)packet[i]=s[i]+noise[at+2+i];
      packet[0]=a*s[0]-b*s[3];packet[1]=a*s[1]-b*s[2];
      packet[2]=a*s[2]+b*s[1];packet[3]=a*s[3]+b*s[0];
      journal.push([169,packet[0],packet[1],packet[2],packet[3]]);
    }else packet.set(s);
    journal.push([noise?170:174]);
    count=c.run(checked);
    if(count<=0)throw Error('Observed and original C++ disagree at tick '+k+' ('+count+')');
    if(noise){
      const ix=k%cfg.lag*12;
      d.ctrl.set(buf.subarray(ix,ix+12));
      buf.set(c.cmd,ix);
      journal.push([171,cfg.lag,d.ctrl[0],c.cmd[0]]);
    }else d.ctrl.set(c.cmd);
    mj.mj_step2(m,d);
    journal.push([176,d.time,q[0],q[1]]);
    collision();
    const tilt=1-2*(q[4]**2+q[5]**2);
    mincos=Math.min(mincos,tilt);
    peak=Math.max(peak,Math.abs(q[1]));
    k++;
    if(!Number.isFinite(q[0]+q[1]+q[2]+tilt)||Math.abs(d.time-k*.002)>1e-6)fail='numerical';
    if(q[2]<.16)fail||='low';
    if(tilt<.5735764363510462)fail||='tilt';
    if(peak>.60)fail||='lane';
    if(fail||q[0]>=world.finish||k===world.steps){
      reason=score();journal.push([204,reason]);
    }
  }
  function pose(q){
    visual.qpos.set(q);mj.mj_kinematics(m,visual);
    const body=new Float32Array(7*m.nbody);
    body.set(visual.xpos);body.set(visual.xquat,3*m.nbody);
    return body;
  }
  function result(){
    const report={seed:cfg.seed,group,policy:'policy',ok:+(reason==='pass'),reason,time:d.time,
                  x:d.qpos[0],y:d.qpos[1],peak_offset:peak,tilt:angle(mincos)};
    for(let j=0;j<3;j++){
      report['J'+(j+1)]=impulse[j];report['t'+(j+1)]=first[j];report['release'+(j+1)]=release[j];
    }
    return report;
  }
  function snapshot(){
    return {k,done:!!reason,report:result(),q:d.qpos.slice(),pose:pose(d.qpos),
      release:release.slice(),first:first.slice(),impulse:impulse.slice(),contacts:contacts.slice(),
      packet:k?c.input.slice():null,cmd:k?c.cmd.slice():null,applied:d.ctrl.slice(),state:c.state.slice(),
      previous:k?{q:priorQ.slice(),pose:pose(priorQ),state:priorState.slice(),impulse:priorImpulse.slice()}:null,
      journal,rows:c.trace.slice(0,count*7)};
  }
  function step(n=1,hit=-1){
    if(hit>=0&&first[hit]>=0)rewind();
    while(n-->0&&!reason){
      tick();
      if(hit>=0&&first[hit]>=0)break;
    }
    return k;
  }
  function dispose(){releaseData();vfs.delete();force.delete()}
  return {reset,step,snapshot,rewind,result,dispose};
}
