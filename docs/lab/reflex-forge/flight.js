import {DEFAULT_SEEDS,DEFAULT_OBSTACLES,createInitialState,tick} from './runtime.js?v=swing2';

export const presets={
  base: DEFAULT_OBSTACLES,
  floor: [...DEFAULT_OBSTACLES,{id:'floor',x:454,y:233,w:38,h:267,userAdded:true}],
  ceiling: [...DEFAULT_OBSTACLES,{id:'ceiling',x:464,y:0,w:35,h:165,userAdded:true}]
};
export const seeds=batch=>DEFAULT_SEEDS.map(s=>s+batch*1000);
export const variants=['lab-final','lab-swing','lab-start','gen0'];

export function createFlight(key,seed,obstacles=presets.base,wind=true) {
  if(!variants.includes(key))throw Error('Unknown policy');
  // The framework replaces gate/range arrays on each tick. Policies are stateless
  // and none of the four mutate observations. One shallow copy keeps a checkpoint.
  const states=[{...createInitialState(seed,obstacles,wind),swingSum:0,swingScore:0}];
  const mem={};
  let last;
  function advance(){
    if(states.at(-1).done)return false;
    const state={...states.at(-1)};
    tick(state,key,mem);
    states.push(state);
    return true;
  }
  function to(n){
    while(states.length<=n && advance()){}
    return states[Math.min(states.length-1,n)];
  }
  function inspect(n){
    if(n<1)return null;
    const end=to(n);
    if(last?.after.step===end.step)return last;
    const before=states[end.step-1];
    const state={...before},events=[];
    const {obs,action}=tick(state,key,{},(id,data)=>events.push({id,data,snapshot:id<0||id===1073||id===1074?before:{...state}}));
    last={events,before,after:state,obs,action};
    return last;
  }
  return {states,to,advance,inspect,seed,key};
}

export function summarize(states) {
  const s=states.at(-1);
  return {
    step:s.step,reason:s.reason,score:s.score,swingScore:s.swingScore,swingSum:s.swingSum,passed:s.passed,
    speed:Math.hypot(s.cargoVx,s.cargoVy),swing:s.ropeAngle,omega:s.ropeOmega,
    x:s.x,y:s.y,cargoX:s.cargoX,cargoY:s.cargoY,fuel:s.fuel,
  };
}

