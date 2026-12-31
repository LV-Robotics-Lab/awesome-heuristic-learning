// Values enter the view at the event that produced them. In particular play(),
// the clipped command and the first measured motor force arrive separately.
export function timeline(){
  const events=[],ends=[],angles=[];
  let state,turn;
  function receive(ops){
    for(const op of ops){
      const {key:k,data:d}=op;
      if(k==='reset'){
        turn={cycle:0,first:0};
        state={step:0,ret:0,pose:d,obs:d,time:0,term:false,trunc:false};
        angles.push(d[1]);
      }
      if(k==='read'){
        turn={cycle:state.step+1,first:events.length};
        state={...state,input:d,gains:null,raw:null,command:null,motor:null,
          force:null,manual:false,partial:false,earned:null};
      }
      if(k==='gains')state={...state,gains:d};
      if(k==='raw')state={...state,raw:d};
      if(k==='action')state={...state,command:d};
      if(k==='manual')state={...state,command:d[1],manual:true};
      if(k==='motor')state={...state,motor:d};
      if(k==='tick1'||k==='tick2'){
        state={...state,pose:d.slice(0,4),time:d[4],force:d[6],partial:true};
        angles.push(d[1]);
      }
      if(k==='sensor')state={...state,obs:d};
      if(k==='health')state={...state,earned:d[0],term:d[1]};
      if(k==='limit')state={...state,trunc:d[2]};
      if(k==='reward')state={...state,step:d[0],ret:d[1],partial:false};
      if(k==='judge')state={...state,ended:true,success:d};
      const index=events.length;
      events.push({index,op,state,turn,ticks:angles.length-1});
      if(k==='setup'||k==='reward'||k==='judge')ends[state.step]=index;
    }
  }
  function fork(step,patch){
    const i=ends[step],input=events[i].state.obs;
    if(!input.every((v,j)=>v===patch[0].data[j]))throw Error('Trial state mismatch');
    const child=timeline();
    child.receive(events.slice(0,i+1).map(e=>e.op));
    child.receive(patch);
    return child;
  }
  return {
    receive,fork,events,angles,ends,
    get last(){return events.length-1},get final(){return !!state?.ended},
    get completed(){return state?.step||0},
    target(n){return ends[n]??(state?.ended&&n>state.step?events.length-1:null)}
  };
}
