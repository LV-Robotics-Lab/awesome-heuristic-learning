// Only real worker operations enter the timeline. Views of prior operations
// use the corresponding pose, sensor reading, actuator and accumulated score.
export function timeline(){
  const events=[],complete=[];
  let turn=null,cur;
  function add(p){
    if(p.kind==='reset'||p.kind==='policy'){
      turn={seq:p.step+1,rows:[],start:events.length};
      if(p.kind==='reset'){
        turn.seq=0;
        cur={step:0,ret:0,obs:p.obs,state:p.state,applied:null,action:null,raw:null};
        complete[0]=cur;
      }else{
        cur={...cur,raw:null,action:null,applied:null,reward:null};
      }
    }
    let slope=0;
    for(const op of p.events){
      if(op.key==='slope')op.k=++slope;
      if(op.key==='read')cur={...cur,input:op.data};
      if(op.key==='raw')cur={...cur,raw:p.raw,rawType:op.data.type};
      if(op.key==='action')cur={...cur,action:p.action};
      if(op.key==='integrate')cur={...cur,applied:cur.action};
      if(op.key==='state')cur={...cur,step:p.step,state:p.state,obs:p.obs,term:p.term};
      if(op.key==='limit')cur={...cur,trunc:p.trunc};
      if(op.key==='reward'){
        cur={...cur,reward:p.reward,ret:p.ret};
        complete[p.step]=cur;
      }
      if(op.key==='judge')cur={...cur,end:p.end};
      const event={op,turn,value:cur,index:events.length};
      events.push(event);turn.rows.push(event);
    }
  }
  return {events,complete,add,
    get done(){return !!cur?.end},
    get last(){return events.length-1},
    get current(){return cur},
    at(i){return events[i]},
    nextStep(i){
      if(events[i]?.value.end)return i;
      const number=events[i]?.value.step||0;
      for(let j=i+1;j<events.length;j++){
        const event=events[j];
        if(event.op.key==='judge')return j;
        if(event.op.key==='reward'&&event.value.step>number&&!event.value.term&&!event.value.trunc)return j;
      }
      return -1;
    }
  };
}
