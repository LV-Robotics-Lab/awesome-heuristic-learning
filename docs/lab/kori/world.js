// Rippuzzle 11M-ACT. Inputs are integration states, goal coordinates and
// prescribed external wrenches. No policy outputs or expected scores are loaded.
import {original} from '../upstream.js';
import {exact} from '../jepa2265/simulation.js';
import {fixtures} from './fixtures.js';
import {invoke} from '../calls.js';

const decode=a=>new TextDecoder('utf-8',{fatal:true}).decode(a);
const names={jepa:[...'JEPA'],pen:['pen','cup','red'],cube:['cube','face'],airpods:['ear','case','lid']};
export const external=g=>['clean','mild','strong'].includes(g);

async function bundle(name,[size,sha],signal){
  const response=await fetch(new URL(name+'.bin',import.meta.url),{signal});
  if(!response.ok)throw Error('Missing 11M-ACT fixture · '+response.status);
  return exact(response.body.pipeThrough(new DecompressionStream('gzip')),size,sha);
}
export async function assets({task,condition},signal){
  const key=external(condition)?'external':'primary',info=fixtures.tasks[task];
  const [scene,stl,inputs]=await Promise.all([
    original({repo:'rippuzzle/11M-ACT',sha:fixtures.upstream,path:'sim/'+task+'.xml',
      file:'kori/'+task+'.xml',digest:info.xml,signal}),
    bundle('lod',fixtures.meshes,signal),bundle(task+'-'+key,info[key],signal)
  ]);
  const offset=4+new DataView(inputs.buffer).getUint32(0,true);
  const rows=JSON.parse(decode(inputs.subarray(4,offset)));
  return {xml:decode(scene),stl,rows,inputs,offset};
}

export function compile(mj,assets){
  const {stl,xml}=assets;
  const path='/lod/';
  if(!mj.FS.analyzePath(path).exists)mj.FS.mkdir('/lod');
  let at=0;
  for(const [name,n] of Object.entries(fixtures.meshes[2])){
    mj.FS.writeFile(path+name,stl.subarray(at,at+n));
    at+=n;
  }
  if(at!==stl.length)throw Error('PiPER asset length');
  try{return mj.MjModel.from_xml_string(xml)}
  finally{for(const name of Object.keys(fixtures.meshes[2]))mj.FS.unlink(path+name)}
}
const norm=(a,b,n=3)=>Math.sqrt(Array.from({length:n},(_,i)=>(a[i]-b[i])**2).reduce((s,x)=>s+x,0));
const clip=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));

export function world(mj,m,assets,{task,layout,condition}){
  const d=new mj.MjData(m);
  const row=assets.rows[layout-1];
  const horizon=fixtures.tasks[task].horizon;
  const map=(kind,n)=>Object.fromEntries(Array.from({length:n},(_,i)=>[mj.mj_id2name(m,mj.mjtObj[kind].value,i),i]));
  const bodies=map('mjOBJ_BODY',m.nbody),sites=map('mjOBJ_SITE',m.nsite);
  const joints=map('mjOBJ_JOINT',m.njnt);
  const pos=name=>d.xpos.subarray(3*bodies[name],3*bodies[name]+3);
  const rot=name=>d.xmat.subarray(9*bodies[name],9*bodies[name]+9);
  const site=name=>d.site_xpos.subarray(3*sites[name],3*sites[name]+3);
  const angle=name=>d.qpos[m.jnt_qposadr[joints[name]]];
  const sim=Float64Array.from(row.state),bits=mj.mjtState.mjSTATE_INTEGRATION.value;
  if(sim.length!==mj.mj_stateSize(m,bits))throw Error('Incompatible 11M-ACT state');
  const group=condition==='replay'?'push':condition;
  const [focus,times,base]=row[group]||[null,[],0];
  const forces=new Map(times.map((k,i)=>[k,new Float64Array(assets.inputs.buffer,assets.offset+base+1120*i,140)]));
  const kicks=times.filter(k=>!forces.has(k-1));
  const joint=({cube:'twist',airpods:'hinge'})[task];
  const torque=joint?m.jnt_dofadr[joints[joint]]:-1;
  const state={};
  function reset(){
    mj.mj_resetData(m,d);
    if(row.fixed)m.body_pos.set(row.fixed[1],bodies[row.fixed[0]]*3);
    mj.mj_setState(m,d,sim,bits);
    mj.mj_fwdPosition(m,d);
    Object.assign(state,{tick:0,passed:0,valid:true,done:false,vmax:0,result:null,
      pulses:0,active:false,pushes:[],origin:null,lastPush:-20,final10:0});
  }
  function metric(){
    if(task==='jepa'){
      const errors=names.jepa.map((letter,i)=>norm(pos(letter),row.target[i]));
      const yaw=names.jepa.map(letter=>Math.abs(Math.atan2(rot(letter)[3],rot(letter)[0])));
      return {error:Math.max(...errors)*1000,yaw:Math.max(...yaw)*180/Math.PI,
        aligned:errors.filter((x,i)=>x<.020&&yaw[i]<Math.PI/9).length,first:errors[0]*1000};
    }
    const clear=['L','R'].every(hand=>names[task].every(o=>norm(site(hand),pos(o))>.067));
    if(task==='cube'){
      const radians=angle('twist'),z=pos('cube')[2];
      return {clear,degrees:radians*180/Math.PI,ok:Math.abs(radians+Math.PI/2)<.11&&rot('cube')[8]>.97&&z>.028&&z<.036};
    }
    if(task==='airpods'){
      const p=pos('ear'),gap=norm(p,row.target[0],2),lid=angle('hinge');
      return {clear,mm:gap*1000,lid:lid*180/Math.PI,ok:gap<.012&&p[2]>.022&&p[2]<.038&&lid>1.48&&rot('ear')[6]>.85};
    }
    const count=['pen','red'].filter(o=>{
      const r=rot(o),p=pos(o);
      const foot=Array.from(p,(x,i)=>x-.077*r[i*3]);
      return norm(foot,pos('cup'),2)<.029&&foot[2]>.002&&foot[2]<.016&&r[6]>.91;
    }).length;
    return {clear,count,ok:count===2};
  }
  function reached(){
    const info=metric();
    return task==='jepa'?info.aligned===4:info.clear&&info.ok;
  }
  // Advance a full 50 ms interval. Leave a suspension point after each
  // four-step block so the trace and the rendered arm can be examined together.
  function *advance(action,undisturbed=false){
    if(action.length!==16||!action.every(Number.isFinite))throw Error('Invalid joint target');
    const k=state.tick,start=Float64Array.from(d.ctrl);
    const delta=invoke('clip target',()=>Float64Array.from(action,(x,i)=>
      clip(clip(x,m.actuator_ctrlrange[2*i],m.actuator_ctrlrange[2*i+1])-start[i],-.22,.22)/5));
    yield ['limit',Math.max(...delta.map(Math.abs)).toFixed(4)];
    const force=undisturbed?null:forces.get(k);
    if(force&&!forces.has(k-1)){
      state.pulses++;
      state.origin=Array.from(pos(focus));state.lastPush=k;
    }
    state.active=!!force;
    for(let i=0;i<20;i++){
      if(i%4===0){
        invoke('set ctrl',()=>d.ctrl.set(start.map((x,j)=>x+(1+i/4)*delta[j])));
        yield ['set',(1+i/4)+' / 5 · '+d.ctrl[0].toFixed(3)+' / '+d.ctrl[8].toFixed(3)];
      }
      if(force){
        invoke('apply wrench',()=>{
          d.xfrc_applied.set(force.subarray(7*i,7*i+6),bodies[focus]*6);
          if(torque>=0)d.qfrc_applied[torque]=force[7*i+6];
        });
        if(i%4===0)yield ['force',focus+' · '+Math.hypot(...force.subarray(7*i,7*i+3)).toFixed(3)+' N'];
      }
      invoke('mj_step',()=>mj.mj_step(m,d));
      if(i%4===3)yield ['step',(i+1)+' / 20 · '+((20*k+i+1)/400).toFixed(4)+' s'];
    }
    if(force)invoke('clear wrench',()=>{
      d.xfrc_applied.fill(0,bodies[focus]*6,bodies[focus]*6+6);
      if(torque>=0)d.qfrc_applied[torque]=0;
    });
    invoke('mj_fwdPosition',()=>mj.mj_fwdPosition(m,d));
    state.tick++;
    state.vmax=Math.max(state.vmax,...d.qvel.map(Math.abs));
    state.valid=state.valid&&d.qpos.every(Number.isFinite)&&state.vmax<=50;
    if(focus&&forces.has(k-5)&&!forces.has(k-4)&&state.origin)state.pushes.push(norm(pos(focus),state.origin)*1000);
    yield ['refresh',k+1+' / '+horizon];
    if(state.tick>horizon-10){
      if(invoke('reached',reached))state.final10++;
      yield ['check',state.final10+' / 10'];
    }
    if(!state.valid||state.tick>=horizon){
      state.done=true;
      state.result={ok:state.valid&&state.final10===10,final10:state.final10,steps:state.tick,
        pushes:state.pushes.slice(),end:Object.fromEntries(names[task].map(n=>[n,[...pos(n),...d.xquat.subarray(4*bodies[n],4*bodies[n]+4)]]))};
      yield ['result',String(state.result.ok)];
    }
  }
  reset();
  return {model:m,data:d,state,horizon,bodies,sites,metric,reset,advance,kicks,focus,dispose:()=>d.delete()};
}
