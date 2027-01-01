// Independent reconstruction. θ is excess temperature in °C.
// For four interior probes, dθ/dt = k Δθ − β θ − c. Here Δ is the
// nearest-neighbor second difference. Only one loss term can be active.
const indices=[0,1,2,3];
export const basis=indices.map(m=>indices.map(i=>
  Math.sqrt(2/5)*Math.sin((m+1)*(i+1)*Math.PI/5)));
export const poles=indices.map(m=>2-2*Math.cos((m+1)*Math.PI/5));

// The normalized sine matrix is symmetric and orthogonal.
export function transform(x){
  return basis.map(v=>v[0]*x[0]+v[1]*x[1]+v[2]*x[2]+v[3]*x[3]);
}

// The wrapper enters and leaves the real generator stack. With no observer,
// the same equations run to completion in a single call to next().
function* call(trace,fn,...args){
  if(!trace)return yield* fn(null,...args);
  trace.stack.push(fn.name);
  try{return yield* fn(trace,...args)}
  finally{trace.stack.pop()}
}
function invoke(trace,fn,...args){
  if(trace)trace.calls.push({path:[...trace.stack,fn.name].join(' › '),n:1});
  return fn(...args);
}
function probe(trace,tag,value){
  return {tag,value,owner:trace.stack.join(' › '),calls:trace.calls.splice(0)};
}

function* coefficients(trace,model,dt){
  const {k, law, loss} = model;
  if(trace)yield probe(trace,'k',k);
  if(!['none','proportional','constant'].includes(law))throw Error('Unknown equation');
  let beta=0,constant=0;
  if(law==='proportional'){
    beta = loss;
    if(trace)yield probe(trace,'beta',beta);
  }else if(law==='constant'){
    constant = loss;
    if(trace)yield probe(trace,'constant',constant);
  }else{
    beta = constant = 0;
    if(trace)yield probe(trace,'none',law);
  }
  const rates = poles.map(p => k*p + beta);
  if(trace)yield probe(trace,'rates',rates);
  const decay = rates.map(r => Math.exp(-r*dt));
  if(trace)yield probe(trace,'decay',decay);
  const area = rates.map(r => -Math.expm1(-r*dt)/r);
  if(trace)yield probe(trace,'area',area);
  const right = rates.map((r, i) => (1-area[i]/dt)/r);
  if(trace)yield probe(trace,'right',right);
  const left = area.map((a, i) => a-right[i]);
  if(trace)yield probe(trace,'left',left);
  return {k,constant,decay,left,right,area};
}

export function kernel(model,dt){
  return coefficients(null,model,dt).next().value;
}

function* boundary(trace,ends,k,constant){
  const [near, far] = ends;
  if(trace)yield probe(trace,'ends',ends);
  const input = [k*near-constant, -constant, -constant, k*far-constant];
  if(trace)yield probe(trace,'input',input);
  const drive = invoke(trace, transform, input);
  if(trace)yield probe(trace,'drive',drive);
  return drive;
}

// Diagnostic only. The loss has already been integrated by the kernel.
// A positive value means that the model removes heat at this point.
function lossRates(model,prediction){
  if(model.law==='proportional')return prediction.map(theta=>model.loss*theta);
  if(model.law==='constant')return prediction.map(()=>model.loss);
  return prediction.map(()=>0);
}

// Solve each of the four scalar ODEs with an affine input on this interval.
function* propagate(trace,q,previous,current,model,dt){
  const h=yield* call(trace,coefficients,model,dt);
  const start = yield* call(trace, boundary, previous, h.k, h.constant);
  if(trace)yield probe(trace,'start',start);
  const end = yield* call(trace, boundary, current, h.k, h.constant);
  if(trace)yield probe(trace,'end',end);
  const retained = q.map((x, i) => h.decay[i]*x);
  if(trace)yield probe(trace,'retained',retained);
  const forced = start.map((a, i) => a*h.left[i]+end[i]*h.right[i]);
  if(trace)yield probe(trace,'forced',forced);
  const next = retained.map((x, i) => x + forced[i]);
  if(trace)yield probe(trace,'next',next);
  const prediction = invoke(trace, transform, next);
  if(trace)yield probe(trace,'prediction',prediction);
  const cooling = invoke(trace, lossRates, model, prediction);
  if(trace)yield probe(trace,'cooling',cooling);
  return {q:next,prediction,cooling};
}

function* score(trace,prediction,truth,total,n){
  const errors = prediction.map((x, i) => x - truth[i]);
  if(trace)yield probe(trace,'errors',errors);
  const sum = errors.reduce((a, e) => a + e*e, total);
  if(trace)yield probe(trace,'sum',sum);
  const rmse = Math.sqrt(sum/(4*n));
  if(trace)yield probe(trace,'rmse',rmse);
  return {sum,rmse,errors};
}

export function initial(run,models){
  const ends=run.ends(0);
  const truth=run.inside(0);
  const q=transform(truth);
  const states={};
  for(const name of Object.keys(models))
    states[name]={q,prediction:truth,cooling:lossRates(models[name],truth),errors:null,sum:0,rmse:null};
  return {n:0,ends,truth,states};
}

// All predictions precede the scoring read. No held-out interior measurement
// enters propagate. q contains only the model's own state from the last sample.
function* step(trace,run,models,selected,prior){
  const n = prior.n + 1;
  if(trace)yield probe(trace,'n',n);
  const ends = invoke(trace, run.ends, n);
  if(trace)yield probe(trace,'read',ends);
  const states={};
  const q = prior.states[selected].q;
  if(trace)yield probe(trace,'q',q);
  states[selected] = yield* call(trace, propagate, q, prior.ends, ends, models[selected], run.dt);
  if(trace)yield probe(trace,'predicted',states[selected].prediction);
  for(const name of Object.keys(models)){
    if(name===selected)continue;
    const prev=prior.states[name].q;
    states[name] = yield* invoke(trace, propagate, null, prev, prior.ends, ends, models[name], run.dt);
    if(trace)yield probe(trace,'control',[name,...states[name].prediction]);
  }
  const truth = invoke(trace, run.inside, n);
  if(trace)yield probe(trace,'truth',truth);
  for(const name of Object.keys(models)){
    const record=states[name],total=prior.states[name].sum;
    const result=yield* call(name===selected?trace:null,score,record.prediction,truth,total,n);
    Object.assign(record,result);
  }
  const estimate = states[selected].rmse;
  if(trace)yield probe(trace,'record',estimate);
  return {n,ends,truth,states};
}

export function tick(run,models,selected,prior,observe=true){
  if(prior.n>=run.count)throw Error('End of experiment');
  return call(observe?{stack:[],calls:[]}:null,step,run,models,selected,prior);
}
export function integrate(run,models,accept){
  const primary=Object.keys(models)[0];
  let frame=initial(run,models);
  accept?.(frame);
  while(frame.n<run.count){
    frame=tick(run,models,primary,frame,false).next().value;
    accept?.(frame);
  }
  return frame;
}
