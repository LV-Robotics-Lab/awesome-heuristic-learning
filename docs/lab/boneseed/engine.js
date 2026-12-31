import {load,sources,assets} from './source.js';

const simulation='simulate';
const action=simulation+' › Controller.act';
const packed=action+' › __call__';
const entry=packed+' › g1_step';
const policy=entry+' › policy';
const whole=policy+' › whole';
const dynamic=policy+' › dynamic_read';
// Each C probe is placed just after the given line of the pinned source.
// Only the visits actually emitted by g1_step make it to the player.
const paths={
  3742:[entry,'memcpy'],2430:[dynamic,'pose'],2435:[dynamic,'command'],2438:[dynamic,'densify'],
  3527:[policy,'dynamic_read'],3532:[policy,'squat_program'],3536:[policy,'tempo_gate'],
  3538:[policy,'timed_landing'],1766:[whole,'inertias'],1770:[whole,'footprint'],
  1772:[whole,'swing_plan'],1778:[whole,'preparation'],1780:[whole,'pressure_path'],
  1784:[whole,'predict'],1794:[whole,'pose_tasks'],1797:[whole,'foot_tasks'],
  1801:[whole,'resolve'],1808:[whole,'servo'],1827:[whole],3540:[policy,'whole'],
  3544:[policy,'seat'],3550:[policy,'hand_preview'],3551:[policy,'tempo_filter'],
  3555:[policy,'memcpy'],3743:[entry,'policy']
};

export async function init(signal){
  const [{core,sequence},files,geometry]=await Promise.all([load(signal),sources(signal),assets(signal)]);
  const info={...geometry,files,initial:core.reset(sequence),scale:core.scale,neutral:core.neutral};
  function* run({motion}={}){
    let state=core.reset(motion??sequence);
    while(!state.complete){
      const cycle=state.tick+1;
      // All stop records in this tick share the current input and pose.
      // Expose outputs only once the matching instruction has returned.
      function stop(pos,owner,fn=null,fields={},n=1){
        return {cycle,state,pos,owner,calls:fn?[{path:owner+' › '+fn,n}]:[],...fields};
      }
      const {rotation,indices,observation}=core.observe();
      yield stop(139,simulation,'rotation',{rotation});
      yield stop(140,simulation,'minimum',{indices});
      yield stop(141,simulation,null,{indices,delta:observation.slice(67+93+58,67+93+61)});
      yield stop(142,simulation,'command_window',{indices});
      const input={indices,observation};
      yield stop(160,action+' › observe','_checked',input);
      const {targets,ops}=core.apply();
      for(let k=0;k<ops.length;k+=4){
        const pos=ops[k],[owner,fn]=paths[pos];
        const a=ops[k+1],b=ops[k+2],c=ops[k+3];
        yield stop(pos,owner,fn,{...input,a,b,c,...(pos===3743?{targets}:{})});
      }
      const output={...input,targets};
      yield stop(146,packed,null,output);
      yield stop(143,simulation,'Controller.act',output);
      state=core.step();
      yield stop(144,simulation,'mj_step',output,4);
      yield stop(150,simulation,null,{...output,cycleEnd:true,last:state.complete});
    }
  }
  return {info,run};
}
