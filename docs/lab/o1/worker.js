import {createRuntime} from './runtime.js';

let runtime,settings,epoch=0,pending,held,busy=false,mode='tick',budget=1,request=.4;
const send=payload=>postMessage({...payload,epoch});
const tickTask=()=>new Promise(resolve=>setTimeout(resolve,0));

async function advance(){
  if(busy)return;
  busy=true;
  try{
    for(;;){
      if(pending){
        const input=pending;pending=null;epoch=input.epoch;
        settings=input;
        const frame=runtime.reset(input.course,input.mu);
        send({type:'state',reset:true,frames:[frame],complete:true,end:'',
          horizon:runtime.horizon,front:runtime.front,back:runtime.back});
        return;
      }
      const s=runtime.simulation,frames=[];
      const command=settings.schedule==='reverse'?
        (s.count<20?.4:s.count<120?-.39:.32):settings.schedule==='change'?(s.count<60?.28:.36):request;
      await runtime.tick(command,frame=>{
        if(pending)return;
        frames.push(frame);
        if(mode!=='step'||!frame.pausable||frame.tag==='sense'||(frame.tag==='ground'&&frame.fell))return;
        // Remain in the actual async call until the user releases this checkpoint.
        return new Promise(resume=>{
          held=resume;send({type:'state',frames,complete:false,end:''});
        });
      });
      if(pending)continue;
      const limit=settings.schedule==='reverse'?220:settings.schedule==='change'?250:runtime.horizon;
      const end=s.fell?'fall':settings.edge&&runtime.outcome?runtime.outcome:
        (s.count>=limit&&!settings.edge?'window':s.count>=5000?'cap':'');
      if(end||mode==='step'||(mode==='tick'&&--budget<=0)){
        send({type:'state',frames,complete:true,end});
        return;
      }
      if(mode==='jump'&&s.count%24===0){
        send({type:'state',frames,complete:true,more:true,end:''});
        await tickTask();
      }
    }
  }catch(e){send({type:'error',message:String(e)})}
  finally{busy=false}
}

onmessage=({data:m})=>{
  if(m.type==='init'){
    createRuntime({progress:(done,total,file)=>send({type:'progress',done,total,file})})
      .then(r=>{
        runtime=r;
        const {robot,courses,sources,coefficients,visuals,jspi}=r;
        postMessage({type:'loaded',robot,courses,sources,coefficients,visuals,jspi},[coefficients,visuals]);
      }).catch(e=>send({type:'error',message:String(e)}));
    return;
  }
  if(!runtime)return;
  if(m.type==='reset')pending=m;
  else{
    if(m.epoch!==epoch||pending)return;
    if(m.type==='pause'){
      if(busy&&!held){mode='tick';budget=1}
      return;
    }
    if(!['tick','step','jump'].includes(m.type)||busy&&!held)return;
    mode=m.type;
    budget=Math.min(12,Math.max(1,m.ticks||1));
    request=m.command;
  }
  if(held){
    const resume=held;held=null;resume();
  }else advance();
};
