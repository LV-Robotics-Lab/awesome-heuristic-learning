import {Episode,Plant,Run,practicePolicy,tossPolicy,parsePolicy,waitAfterTrigger,learnThrow,
  evaluateRepair,drain} from './engine.js';

export function lesson(mj,xml,starts){
  const sim=new Episode(new Plant(mj,xml));
  const training={scenario:starts.practice,policy:practicePolicy()};
  let learned;
  function learn(){
    if(learned)return learned;
    const frames=[];
    new Run(sim,training).finish(frames);
    const result=drain(learnThrow(training.policy,frames));
    if(!result)throw Error('Teaching throw did not yield a forecast');
    return learned=result;
  }
  function pick({task,revision,layout},fitted){
    const scenario=task==='practice'?starts.practice:starts[task][layout-1];
    const original=training.policy;
    const policy=revision==='wait'?waitAfterTrigger(original):
      revision==='hand'?tossPolicy(original.steps):
      revision==='after'?fitted||learn().policy:original;
    if(task!=='pair')return {scenario,policy};
    return {scenario,policy:parsePolicy({...policy,steps:[
      {ball:'orange',cup:'blue'},{ball:'red',cup:'white',motion:'toss'}
    ]})};
  }
  // The validation runs use a separate plant so stepping a pair does not
  // replace the displayed physical state with one of the auxiliary worlds.
  function* verify(fitted){
    const other=new Episode(new Plant(mj,xml));
    try{return yield* evaluateRepair(other,training,fitted)}
    finally{other.dispose()}
  }
  return {sim,training,learn,pick,verify};
}
