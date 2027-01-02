// Exercise the same seek, step and score path as the page. Compare all
// randomized starts with a separate browser execution of the author's CLI.
import {createAcro,through} from '/lab/q4flight/acro.js';
import {load} from '/lab/q4flight/source.js';
import {sha} from '/lab/q4flight/pins.js';
const tell=progress=>self.postMessage({progress});
function insist(ok,msg){if(!ok)throw Error(msg)}
function same(a,b,path){
  if(a&&typeof a==='object'){
    for(const key of Object.keys(a))same(a[key],b?.[key],path+'.'+key);
  }else insist(a===b,path+' mismatch '+a+' vs '+b);
}
self.onmessage=async({data:{reference}})=>{
  let lib,viewer;
  try{
    insist(reference.sha===sha&&reference.engine==='chrome'&&!reference.fast,'Expect complete Chrome results at the pinned commit');
    lib=await load(undefined,true);
    const test=await lib.acro();
    viewer=createAcro(lib,test);
    let paired=0,passed=0,substeps=0,probes=0,forward=0,backward=0,stopped=0;
    const modes={},boosts={};
    for(const {mode} of test.configs){
      const targets=reference.sweep[mode];
      const point=through(mode)?1024:64;
      insist(targets.length===point,mode+' seed count');
      let runs=0,checks=0,closest=Infinity,closestSeed=null,furthest=0;
      for(const [seed,result] of targets.entries()){
        insist(result.mode===mode&&result.seed===seed,mode+' order');
        viewer.reset({mode,seed});
        const shape=viewer.geometry(),time=shape.duration;
        insist(!!shape.plan,'no calibrations');
        const index=mode==='slit'?2:seed%shape.phases.length;
        const phase=shape.phases[index];
        const first=phase.start+1;
        viewer.seek(first);
        let state=viewer.packet();
        insist(state.k===first&&state.trace.ops[0].value[0]===index,'wrong phase');
        // Alternate boundary seeks and stepping. Rewind a subset to exercise
        // determinism of the reset and to check the first lift's probe list.
        if(seed%8===0){
          const original=state.trace.states.at(-1);
          viewer.seek(first-1);
          viewer.line();viewer.complete();
          state=viewer.packet();backward++;
          same(original,state.trace.states.at(-1),mode+' '+seed+' seek');
        }
        if(mode==='slit'){
          const n=state.trace.ops.filter(s=>s.key==='h80').length;
          insist(n>=1&&n<=12,'invalid number of lift trials');
          boosts[n]??={first:seed,count:0};boosts[n].count++;probes+=n;
        }
        insist(state.trace.ops.filter(s=>s.key==='m105').length===4,'missing quarter step');
        substeps+=4;forward++;
        viewer.seek(time);
        state=viewer.packet();
        insist(state.done&&state.k===time&&state.trace.ops.at(-1)?.key==='j26',mode+' score');
        const {verdict}=state;
        same(result,verdict,mode+' '+seed);
        if(verdict.pass)passed++;
        if(verdict.gapMm<closest){closest=verdict.gapMm;closestSeed=seed}
        furthest=Math.max(furthest,verdict.positionErrorMm);
        if(through(mode)){
          const witness=state.records[0];
          insist(witness.segment&&witness.mm===verdict.gapMm&&witness.ms===verdict.closestMs,'wrong gap');
          checks++;
        }
        paired++;runs++;
        if((runs%128)===0||runs===point)tell(mode+' '+runs+'/'+point+' '+Math.round(performance.now()/1e3)+' s');
      }
      if(through(mode)){
        viewer.reset({mode,tight:true});
        viewer.seek(viewer.geometry().duration);
        const final=viewer.packet(),ref=reference.negative.find(s=>s.mode===mode);
        insist(final.contact&&final.done&&!final.verdict&&final.trace.ops.at(-1).key==='m137','contact trace');
        same({ms:ref.firstContactMs,depth:ref.signedDistanceMm,pair:ref.pair},final.contact,mode+' contact');
        stopped++;
      }
      modes[mode]={runs,checks,minGapMm:closest===Infinity?null:closest,closestSeed,maxPositionMm:furthest};
    }
    insist(paired===3392&&passed===paired&&stopped===3&&probes>0,'Incomplete comparisons');
    self.postMessage({complete:{sha,paired,passed,stopped,substeps,forward,backward,probes,boosts,modes}});
  }catch(e){self.postMessage({error:e.message+' '+e.stack})}
  finally{viewer?.close();lib?.close()}
};
