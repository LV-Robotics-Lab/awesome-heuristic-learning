import {initial,tick,integrate} from './solver.js';
import {methods} from './data.js';

// Stores only the samples computed by the current run. Every rewind invokes
// the equations again, including the requested partial cycle.
export function experiment(run,models,active){
  let history,trace,iterator,prior;
  function reset(){
    history=[initial(run,models)];
    prior=history[0];trace={seq:0,ops:[],complete:true};iterator=null;
  }
  reset();
  function line(){
    if(!iterator){
      prior=history.at(-1);
      if(prior.n===run.count)return;
      iterator=tick(run,models,active,prior);
      trace={seq:prior.n+1,ops:[],complete:false};
    }
    const out=iterator.next();
    if(out.done)throw Error('Missing score');
    const event=out.value;trace.ops.push(event);
    if(event.tag==='record'){
      const done=iterator.next();
      if(!done.done)throw Error('Unexpected stop');
      history.push(done.value);trace.complete=true;iterator=null;
    }
    return event.tag;
  }
  function next(){
    do{line()}while(iterator);
  }
  function seek(target){
    const goal=Math.min(run.count,Math.max(0,Math.round(target)));
    if(!Number.isFinite(goal))throw Error('Invalid sample index');
    if(goal<trace.seq||iterator)reset();
    if(goal===trace.seq)return;
    while(history.length<goal)history.push(tick(run,models,active,history.at(-1),false).next().value);
    next();
  }
  function revisit(index){
    if(!Number.isInteger(index)||!trace.ops[index])return;
    const stop=trace.seq;
    seek(stop-1);
    for(let i=0;i<=index;i++)line();
  }
  function view(){
    if(trace.complete)return {frame:history.at(-1),trace,history};
    // Show measured endpoints, predictions, then the interior measurements
    // only after the corresponding statement has executed.
    const frame={...prior,states:{}};
    const row=name=>frame.states[name]??={};
    for(const e of trace.ops){
      if(e.tag==='read'){
        frame.n=trace.seq;frame.ends=e.value;frame.truth=null;
      }
      if(e.tag==='prediction')row(active).prediction=e.value;
      if(e.tag==='cooling')row(active).cooling=e.value;
      if(e.tag==='control')row(e.value[0]).prediction=e.value.slice(1);
      if(e.tag==='truth')frame.truth=e.value;
      if(e.tag==='errors')row(active).errors=e.value;
      if(e.tag==='rmse')row(active).rmse=e.value;
    }
    if(frame.n===prior.n)return {frame:prior,trace,history};
    return {frame,trace,history};
  }
  return {get n(){return trace.seq},get done(){return trace.complete&&trace.seq===run.count},
    get pending(){return !trace.complete},line,next,seek,reset,revisit,view};
}

export function combine(runs,models){
  if(!runs.length||!runs.every(r=>r.hz===runs[0].hz))throw Error('Mixed sample rates');
  const total=runs.reduce((n,r)=>n+4*r.count,0);
  const results=runs.map(run=>{
    const final=integrate(run,models);
    return {name:run.name,cells:final.n*4,states:final.states};
  });
  const rows=Object.keys(models).map(law=>{
    const perRun=results.map(d=>d.states[law].rmse);
    const sum=results.reduce((s,r)=>s+r.states[law].sum,0);
    return {law,perRun,pooled:Math.sqrt(sum/total)};
  });
  return {total,rows,runs:results.map(r=>r.name)};
}

export function heldOut(runs,models){
  if(runs.length!==3||runs.some((r,i)=>r.train||r.id!==i+6))throw Error('Expected three unseen 100 °C runs');
  if(methods.some(k=>!models[k]))throw Error('Missing equation');
  return combine(runs,models);
}
