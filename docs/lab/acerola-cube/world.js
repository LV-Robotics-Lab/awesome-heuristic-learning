import init from '../vendor/mj41/init.js';
import {control,faces} from './control.js';
import {observe,command} from './pose.js';

export async function create(spec,wasm,pack){
  const mj=await init({wasmBinary:wasm});
  if(mj.mj_versionString()!=='4.1.0')throw Error('Expected MuJoCo 4.1.0');
  const w=spec.world;
  mj.FS.mkdir('/assets');mj.FS.mkdir('/assets/visual_nails');
  let at=0;
  for(const [path,n] of spec.parts){
    mj.FS.writeFile('/'+path,pack.subarray(at,at+n));
    at+=n;
  }
  if(at!==pack.length)throw Error('Unexpected model layout');
  const m=mj.MjModel.from_xml_path('/scene.xml');
  if(m.nq!==145||m.nv!==124||m.nu!==52||m.ngeom!==428)throw Error('Unexpected hand model');
  w.wrist.forEach((j,i)=>m.jnt_axis.set(i%2?[0,0,1]:[0,1,0],3*j));
  for(const g of w.touch){
    m.geom_solref.set([.004,1],2*g);m.geom_solimp.set([.98,.999,.0002,.5,2],5*g);
  }
  for(const j of w.hard){
    m.jnt_solref.set([.002,1],2*j);m.jnt_solimp.set([.98,.999,.002,.5,2],5*j);
  }
  m.opt.timestep=.001;m.opt.impratio=100;
  const d=new mj.MjData(m),view=new mj.MjData(m),sides=['right','left'];
  const angles=()=>w.spin.map((a,i)=>-w.sense[i]*d.qpos[a]*2/Math.PI);
  const offset=()=>Math.hypot(...d.qpos.subarray(w.base,w.base+3))*1000;
  function state(cycle){
    view.qpos.set(d.qpos);mj.mj_kinematics(m,view);
    return {time:cycle/100,p:new Float32Array(view.xpos),r:new Float32Array(view.xquat),angles:angles(),offset:offset()};
  }
  function* run(input,mode){
    const moves=input.turns,seen=[],last=[{},{}];
    const target=Array.from(faces,(_,i)=>moves.filter(x=>x===i).length);
    const pulse=mode==='push1'?1:mode==='push2'?2:0;
    const records=[];
    let owner='run',calls=[];
    // Record actual synchronous entries between two stops. Keep pure
    // arithmetic on its owner, with no synthetic helper on the call stack.
    function call(name,fn){
      const path=owner+' › '+name;
      const prior=calls.at(-1);
      if(prior?.path===path)prior.n++;
      else calls.push({path,n:1});
      return fn();
    }
    function resume(reading){
      owner='run › control';
      try{return program.next(reading)}
      finally{owner='run'}
    }
    function log(pos,fn,display){
      const val=fn();
      records.push({pos,owner,calls,value:display?display(val):val});calls=[];
      return val;
    }
    const program=control(spec.bytes,moves,log,call);
    mj.mj_resetData(m,d);
    let policy=resume().value,prev=command(policy.hands,last);
    sides.forEach((s,i)=>w.q[s].forEach((q,j)=>d.qpos[q]=prev[i][j]));
    d.qpos.set(input.pose,w.base);mj.mj_forward(m,d);
    let pose=state(0),kick=null,count=0,force=[0,0,0];
    const flush=(frame,last=false)=>records.splice(0).map((event,i,a)=>({
      ...event,frame,cycle:frame.cycle,cycleEnd:event.pos!==11&&i===a.length-1,last:last&&i===a.length-1
    }));
    yield*flush({cycle:0,pose,policy,force});
    for(let k=0;k<1500+1200*moves.length;k++){
      if(pulse&&k>60){
        if(input.kicks[count]?.[0]===k)kick=input.kicks[count++];
        force=k-kick[0]<15?kick.slice(1).map(x=>pulse*x):[0,0,0];
        d.xfrc_applied.set(force,w.core*6);
        log(9,()=>Math.hypot(...force).toFixed(1)+' N');
      }
      const reading=log(10,()=>{
        seen.push({X:call('observe',()=>observe(d.qpos.subarray(w.base,w.base+7))),angles:call('angles',angles)});
        if(seen.length>6)seen.shift();
        return mode==='late'?seen[0]:seen.at(-1);
      },data=>(data.X[3]*57).toFixed(2)+' mm');
      const next=resume(reading);
      const cycle=k+1;
      const before={cycle,pose,policy,force};
      if(!next.done){
        policy=next.value;
        const cmd=log(11,()=>call('command',()=>command(policy.hands,last,prev)),
          q=>q.map(a=>a[3].toFixed(2)).join(' / ')+' rad');
        yield*flush({...before,policy});
        const c=d.ctrl,a0=w.act.right,a1=w.act.left;
        for(let i=1;i<=10;i++){
          for(let j=0;j<26;j++){
            c[a0[j]]=prev[0][j]+i/10*(cmd[0][j]-prev[0][j]);
            c[a1[j]]=prev[1][j]+i/10*(cmd[1][j]-prev[1][j]);
          }
          call('mj_step',()=>mj.mj_step(m,d));
          if(k<25){
            d.qpos.set(input.pose,w.base);d.qvel.fill(0,w.velocity,w.velocity+6);
          }
        }
        prev=cmd;
        pose=state(cycle);
        log(12,()=>pose.time.toFixed(2)+' s');
      }
      const fell=log(13,()=>cycle>40&&pose.offset>60,()=>pose.offset.toFixed(2)+' mm');
      const frame={cycle,pose,policy,force};
      if(fell||next.done||cycle===1500+1200*moves.length){
        const error=log(14,()=>Math.max(...pose.angles.map((angle,i)=>{
          const d=angle-target[i];return Math.abs(d-4*Math.floor((d+2)/4))*90;
        })),x=>x.toFixed(2)+'°');
        const ok=log(15,()=>next.done&&!fell&&error<15,B=>B?'Pass':fell?'Dropped':'Incomplete');
        frame.result={ok,fell,error,done:next.done};
        yield*flush(frame,true);
        return;
      }
      yield*flush(frame);
    }
  }
  return {m,d,run};
}
