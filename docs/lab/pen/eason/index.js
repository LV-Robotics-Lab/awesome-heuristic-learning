import {invoke,nested} from '../../calls.js';
import {solver,world} from '../../vendor/mj315/index.js?v=contacts';
import {camera} from '../index.js';
import {inputs} from './inputs.js';
import {parse,source} from './config.js';
import {asset,controller,display} from './source.js';
import {describe} from './guide.js';

const tau=2*Math.PI,fmt=n=>n.toFixed(3);
const {bounds,starts,mu,span,exponent}=inputs;
const preview=a=>Array.from(a).slice(0,3).map(fmt).join(' ')+(a.length>3?' …':'');
const totalSteps=12000,period=108;

export function engine(core,model){
  const mj=world(core,model),{data:d,model:m}=mj;
  if(m.ngeom!==94||m.nu!==22||m.nq!==29||m.nv!==28||m.opt.timestep!==.005||
    core.ctrl()-core.qpos()!==768||core.qvel()-core.qpos()!==256||m.geom_bodyid[93]!==24)throw Error('Unexpected Dex5s model');
  // This model has no activation, plugin or external force state. Its time-
  // invariant equations use qpos, qvel and the constraint warm start. Copy
  // those three aligned rows. Each new wave replaces ctrl before stepping.
  const dynamics=new Float64Array(core.memory.buffer,core.qpos(),96);
  const dry=m.dof_frictionloss.slice(0,22);
  function reset(seed){
    m.dof_frictionloss.set(dry);
    mj.mj_resetData();
    d.qpos.set(starts[seed].slice(0,7),22);
    mj.mj_forward();
  }
  function step(){
    for(let j=0;j<22;j++){
      const v=d.qvel[j];
      m.dof_frictionloss[j]=mu[j]+span[j]*mj.decay(exponent*v*v);
    }
    invoke('mj_step',mj.mj_step);
    return d.qpos;
  }
  function contacts(stat){
    let hand=false,floor=false;
    for(let i=0;i<core.ncon();i++){
      const a=m.geom_bodyid[core.contact_geom(i,0)],b=m.geom_bodyid[core.contact_geom(i,1)];
      if(a!==24&&b!==24)continue;
      if(a&&b)hand=true;else floor=true;
    }
    stat.hand_contact_steps+=+hand;stat.floor_contact_steps+=+floor;
  }
  return {mj,dynamics,reset,step,contacts};
}

function point(q){
  const a=q[25],b=q[26],c=q[27],d=q[28];
  const x=1-2*c*c-2*d*d,y=2*(b*c+a*d),z=2*(b*d-a*c);
  return [q[22],q[23],q[24],x,y,z,q[24]-.115*Math.abs(z)-.008*Math.sqrt(x*x+y*y)];
}
const cross=(a,b)=>a[3]*b[4]-b[3]*a[4];
function path(branch,cmd,steps){
  const frames=[];
  for(let i=0;i<steps;i++){
    if(!(i%4))branch.mj.data.ctrl.set(cmd[(i%period)/4]);
    frames.push(point(branch.step()));
  }
  return frames;
}

export function simulation(live,branch,visual,program,seed,t){
  const {mj}=live,{data:d}=mj,model=display(mj.model,visual);
  const {keys,lines,guide}=describe(t);
  const {sin,cos}=program;
  let p=program.p;
  function wave(a){
    return sin.map((s,i)=>{
      const row=new Float64Array(22);
      for(let j=0;j<22;j++){
        const target=a[1+j]+a[23+j]*s+a[45+j]*cos[i];
        row[j]=Math.min(bounds[1][j],Math.max(bounds[0][j],target));
      }
      return row;
    });
  }
  function goal(){
    branch.reset(0);
    const base=invoke('wave',()=>wave(p));
    return invoke('trace',()=>path(branch,base,period*3)).slice(period,period*2);
  }
  function predict(state,params){
    branch.dynamics.set(state);
    const cmd=invoke('wave',()=>wave(params));
    const q=invoke('trace',()=>path(branch,cmd,period*2));
    if(branch.mj.warning())return -999;
    let spin=0;
    const cost=[0,0];
    for(let i=0;i<q.length;i++){
      const a=q[i],b=ref[i%period];
      if(!Number.isFinite(a[6]))return -999;
      if(a[6]<=0)return -100+i/q.length;
      if(i)spin+=cross(q[i-1],a);
      let sum=0;
      for(let j=0;j<3;j++){
        const dx=(a[j]-b[j])*(j===2?60:35);
        const dv=a[j+3]-b[j+3];
        sum+=dx*dx+4*dv*dv;
      }
      cost[+(i>=period)]+=sum;
    }
    return 1.6*(spin/tau)-(.6*cost[0]+.4*cost[1])/period;
  }
  const history=new Float64Array(29*totalSteps);
  let r,k,commands,last,ref,prev,spin,choices,selected;
  function reset(n=seed){
    seed=parse(n);
    live.reset(seed);program.seed(seed);
    r={seed,step:0,cycle:0,pick:null,best:null,scores:[],turns:0,min:Infinity,pass:null,warning:false};
    k=0;ref=commands=prev=null;last=p;choices=[];selected=[];spin=0;
  }
  function* choose(){
    const state=invoke('capture',()=>live.dynamics.slice());
    r.cycle++;r.row=null;r.pick=r.best=null;r.scores=[];
    yield {line:keys.state,value:'xyz · '+preview(state.subarray(22,25))+' m'};
    const pool=invoke('candidates',()=>program.pool(last));
    yield {line:keys.pool,value:'2 + '+(pool.length-2)+' × 66'};
    for(let i=0;i<pool.length;i++){
      const s=invoke('predict',()=>predict(state,pool[i]));
      r.scores.push(s);
      if(r.best==null||s>r.scores[r.best])r.best=i;
      yield {line:keys.predict,value:'['+i+'] '+fmt(s),hold:.01};
    }
    r.pick=invoke('argmax',()=>r.scores.indexOf(Math.max(...r.scores)));
    choices.push([r.pick,r.scores[r.pick]]);
    last=pool[r.pick];selected.push(last);
    yield {line:keys.best,value:'['+r.pick+'] '+fmt(r.scores[r.pick]),hold:.08};
    commands=invoke('wave',()=>wave(last));
    yield {line:keys.wave,value:'27 × 22 · '+preview(commands[0])+' rad'};
  }
  function replay(){
    branch.reset(seed);
    let old,first,turns=0,late=0,angle=0,min=Infinity,count=0;
    const stat={hand_contact_steps:0,floor_contact_steps:0,max_qpos_error:0};
    for(const candidate of selected){
      const cmd=wave(candidate);
      for(const row of cmd){
        if(count>=r.step)break;
        branch.mj.data.ctrl.set(row);
        for(let j=0;j<4;j++){
          const q=branch.step(),a=point(q);
          for(let h=0;h<29;h++)stat.max_qpos_error=Math.max(stat.max_qpos_error,Math.abs(q[h]-history[29*count+h]));
          branch.contacts(stat);
          min=Math.min(min,a[6]);
          const yaw=Math.atan2(a[4],a[3]);
          if(old){
            turns+=cross(old,a);
            if(count>r.step-2000)late+=cross(old,a);
            const delta=yaw-first;
            angle+=delta-tau*Math.round(delta/tau);
          }
          first=yaw;old=a;count++;
        }
      }
    }
    Object.assign(stat,{seconds:count/200,effective:Math.abs(turns)/tau,last10:Math.abs(late)/tau,
      min_mm:min*1000,yaw_turns:angle/tau,warnings:branch.mj.warning()});
    stat.pass=stat.seconds>=60&&stat.effective>=10&&stat.last10>1&&stat.min_mm>0&&
      stat.hand_contact_steps>0&&!stat.floor_contact_steps&&!stat.warnings&&stat.max_qpos_error<1e-7;
    return stat;
  }
  const status=()=>r.pass===null?(r.pick===null?t('Planning','规划中'):t('Moving','执行中')):
    r.pass?t('Pass','通过'):t('Fail','未通过');
  function* tick(){
    if(!k){
      last=p=invoke('read_wave',program.read);
      yield {line:keys.p,value:'27 · '+preview(p.subarray(1))};
      ref=invoke('goal',goal);
      yield {line:keys.goal,value:'108 × 6 · '+fmt(ref.at(-1)[2])+' m',hold:.2};
    }
    if(k%27===0)yield* nested('Planner.choose',choose());
    const row=k%27;
    invoke('write_ctrl',()=>d.ctrl.set(commands[row]));
    r.row=row;
    yield {line:keys.write,value:'['+row+'] '+preview(d.ctrl)+' rad'};
    for(let j=0;j<4;j++){
      const q=invoke('Hand.step',live.step);
      history.set(q,r.step*29);r.step++;
      r.warning=!!mj.warning();
      yield {line:keys.step,value:r.step+' · '+fmt(d.time)+' s',hold:.005};
    }
    invoke('measure',()=>{
      for(let j=r.step-4;j<r.step;j++){
        const v=point(history.subarray(j*29,j*29+29));
        if(prev)spin+=cross(prev,v);
        prev=v;r.min=Math.min(r.min,v[6]);
      }
      r.turns=Math.abs(spin)/tau;
    });
    k++;
    const done=r.step===totalSteps||(k%27===0&&(r.min<=0||r.warning));
    yield {line:keys.check,value:fmt(r.min*1000)+' mm · '+fmt(r.turns)};
    if(done){
      r.stats=invoke('replay',replay);r.pass=r.stats.pass;
      yield {line:keys.verify,value:status()+' · '+fmt(r.stats.effective)+' / 10 · '+fmt(r.stats.last10)+' / 1'};
    }
    return done;
  }
  reset();
  const readout=()=>[[t('Turns','有效圈'),r.turns.toFixed(2)],[t('Min gap','最低间隙'),r.step?Math.round(r.min*1000)+' mm':'—'],[t('State','状态'),status()]];
  return {mj,model,data:d,camera,dt:.02,paceByEvent:true,limitAdvance:true,tick,reset,readout,lines,guide,
    language:'Python',source,raw:program.raw,fixPhase(){},checkpoint:()=>r.pick!=null,
    detail:()=>({eason:{...r,actual:Array.from(d.qpos.subarray(0,22)),target:Array.from(d.ctrl),
      base:Array.from(p),active:Array.from(last)}}),report:()=>({seed,choices,stats:r.stats}),
    destroy(){program.destroy();model.delete();branch.mj.model.delete()}};
}
export async function load({zh,seed,signal=new AbortController().signal,accelerate=true}){
  const [core,other,hand,visual,program]=await Promise.all([solver(signal,accelerate),solver(signal,accelerate),
    asset('hand',signal),asset('visual',signal),controller(signal)]);
  signal.throwIfAborted();
  return simulation(engine(core,hand),engine(other,hand),visual,program,parse(seed),(en,cn)=>zh?cn:en);
}
