import {invoke} from '../calls.js';
// Ant-v5, MpcResidualAntAgent, default configuration in the pinned experiment.
// The source runs a separate MuJoCo model for the 96 imagined rollouts.
// Only the chosen action crosses into the EnvPool dynamics instance.
import {noise} from './normal.js';
const clip=(v,b=1)=>Math.max(-b,Math.min(b,v));
const tau=2*Math.PI;
const advance=v=>Math.max(.62,Math.min(.72,.660934259732249-.02*(v-5.8)));
const kp=.8108143632989734;
const hipSign=[-1,1,1,-1],ankleSign=[1,1,-1,-1];
export function normalize(q,i){
  // NumPy 1.26.4's four-element dot product reduces its two lanes last.
  const even=q[i]*q[i]+q[i+2]*q[i+2],odd=q[i+1]*q[i+1]+q[i+3]*q[i+3];
  const n=Math.sqrt(even+odd)+1e-12;
  for(let k=i;k<i+4;k++)q[k]/=n;
}
// Match the Python view: in-place normalization also changes subsequent steps.
function attitude(q,i,out,math=Math){
  normalize(q,i);
  const w=q[i],x=q[i+1],y=q[i+2],z=q[i+3];
  out[0]=math.atan2(2*(w*x+y*z),1-2*(x*x+y*y));
  out[1]=math.asin(clip(2*(w*y-z*x)));
  out[2]=math.atan2(2*(w*z+x*y),1-2*(y*y+z*z));
}
function rhythmic(phase,q,v,rpy,u,math=Math){
  const duty=Math.max(.60,Math.min(.67,.6355364206196007-.01*(v[0]-5.8)));
  const steer=-.12067720879887742*rpy[2]+.04418873596679619*v[5];
  const lateral=-.25536960225655303*rpy[0]+.023293075237761272*v[3];
  const longitudinal=-.19444590796726124*rpy[1]+.04099276700871415*v[4];
  // All derivative and foot-force gains in this run are exactly zero.
  for(let i=0;i<4;i++){
    const frac=((phase+(i%2)*Math.PI)%tau)/tau;
    const t=tau*(frac<duty?.5*frac/duty:.5+.5*(frac-duty)/(1-duty));
    const hip=.12217781430672398+(t<Math.PI?1.0479076970107701:1.0031777685985328)*(
      .5705418365199333*math.sin(t)+.10975404801587477*math.sin(2*t+2.0862256065597453)
        +.04827596673280693*math.sin(3*t-.49944083263433436));
    const ankle=.36651046903486795+(t<Math.PI?.976603459922793:.9374473230114526)*(
      .26587749767314783*math.cos(t)-.003434817287963554*math.cos(2*t+1.2927488104774438)
        -.06968988354403895*math.cos(3*t+1.5873441034476188));
    const balance=ankleSign[i]*longitudinal-hipSign[i]*lateral;
    const j=7+(2*i+6)%8;
    u[2*i]=clip(kp*(hipSign[i]*hip+ankleSign[i]*steer-q[j]));
    u[2*i+1]=clip(kp*(ankleSign[i]*(ankle+balance)-q[j+1]));
  }
  return duty;
}

export function makePlanner(mj,model,math){
  const d=new mj.MjData(model);
  const base=new Float64Array(8),command=new Float64Array(8),obs=new Float64Array(27);
  const score=new Float64Array(96),plan=new Float64Array(80),rpy=new Float64Array(3);
  const u=new Float64Array(8);
  let best=new Float64Array(80),test=new Float64Array(80);
  let phase,rng,winner,duty;
  function reset(){
    rng=noise();phase=0;plan.fill(0);mj.mj_resetData(model,d);
  }
  function restore(){
    const q=d.qpos; q[0]=q[1]=0;
    q.set(obs.subarray(0,13),2);d.qvel.set(obs.subarray(13));
    invoke('mj.mj_forward',()=>mj.mj_forward(model,d));
  }
  function begin(input){
    obs.set(input);invoke('restore',restore);
    // Applied actions use the scalar angle routines. Imagined trajectories
    // use JS math and a private MuJoCo 3.15.0 scratch world.
    invoke('normalize',()=>normalize(obs,1));
    invoke('attitude',()=>attitude(obs,1,rpy,math));
    duty=invoke('rhythmic',()=>rhythmic(phase,d.qpos,d.qvel,rpy,base,math));
    best.set(plan);winner=0;
    return duty;
  }
  function rollout(residual){
    invoke('restore',restore);
    const q=d.qpos,v=d.qvel,ctrl=d.ctrl;
    let total=0,p=phase;
    for(let k=0;k<80;k+=8){
      attitude(q,3,rpy);
      rhythmic(p,q,v,rpy,u);
      let cost=0;
      for(let j=0;j<8;j++){
        const a=clip(u[j]+residual[k+j]);ctrl[j]=a;cost+=a*a;
      }
      const x=q[0];
      for(let i=0;i<5;i++)invoke('mj.mj_step',()=>mj.mj_step(model,d));
      const vx=(q[0]-x)/.05,z=q[2];
      attitude(q,3,rpy);
      total+=vx+(.2<=z&&z<=1?1:-50);
      total-=.5*cost;
      total-=23.348190567885954*(rpy[0]*rpy[0]+rpy[1]*rpy[1]);
      total-=2.7292168081366723*rpy[2]*rpy[2];
      total-=2.1215830559511737*(z-.4519975076600261)**2;
      if(z<.23||z>.95)total-=100;
      p+=advance(vx);
    }
    let vel=0;
    for(let i=6;i<14;i++)vel+=v[i]*v[i];
    return total-.01*vel;
  }
  function warmStart(){
    return score[0]=invoke('rollout',()=>rollout(best));
  }
  function perturb(){
    for(let j=0;j<80;j++)test[j]=clip(best[j]+.07614211639071694*invoke('rng',rng),.12016284361036686);
    // NumPy smooths with the previous unmodified row.
    for(let j=79;j>=8;j--)test[j]=.6*test[j]+.4*test[j-8];
    return test[0];
  }
  function evaluate(i){
    return score[i]=invoke('rollout',()=>rollout(test));
  }
  function select(i){
    if(score[i]>score[winner]){
      winner=i;const tmp=test;test=best;best=tmp;
    }
    return winner;
  }
  function improve(n=95){
    for(let i=1;i<=n;i++){perturb();evaluate(i);select(i);}
    return winner;
  }
  function search(){warmStart();return improve();}
  function shift(){
    phase+=invoke('advance',()=>advance(obs[13]));
    for(let j=0;j<72;j++)plan[j]=.504186948858276*best[j+8];
    plan.fill(0,72);
  }
  function act(){
    for(let j=0;j<8;j++)command[j]=invoke('clip',()=>clip(base[j]+best[j]));
    return command;
  }
  function commit(){shift();return act();}
  reset();
  return {reset,begin,warmStart,improve,shift,act,search,commit,score,base,plan,get phase(){return phase;},
    perturb,evaluate,select,dispose:()=>d.delete()};
}
export function observe(d){
  const obs=new Float64Array(27);
  obs.set(d.qpos.subarray(2));obs.set(d.qvel,13);
  return obs;
}
export function step(d,action){
  const x=d.xpos[3];invoke('d.ctrl.set',()=>d.ctrl.set(action));
  invoke('d.step',()=>d.step(5));invoke('d.post',()=>d.post());
  const vx=(d.xpos[3]-x)/.05;
  let effort=0,contact=0;
  for(const u of action)effort+=.5*u*u;
  const forces=d.cfrc_ext;
  for(let j=6;j<forces.length;j++){const f=clip(forces[j]);contact+=.0005*f*f;}
  const healthy=.2<=d.qpos[2]&&d.qpos[2]<=1;
  return {healthy,vx,reward:Math.fround(vx+(healthy?1:0)-effort-contact)};
}
