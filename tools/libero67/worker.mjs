// Dedicated verification worker. Use the production driver, without extra
// viewer-only images, or with all stops when tracing an individual run.
import {init} from '/lab/libero67/engine.js';
let driver;
self.onmessage=async({data})=>{
  try{
    if(data.boot){
      driver=await init(new AbortController().signal,data.boot);
      postMessage({info:driver.info});
      return;
    }
    const iterator=driver.run(data.config,!!data.trace);
    let item,first,frames=0,controls=0,retries=0;
    const kinds={},hits={},paths=new Set();
    try{
      while(true){
        item=iterator.next().value;
        if(!item)throw Error('Missing final result');
        if(!item.owner||!item.pos)throw Error('Missing execution context at '+item.kind);
        hits[item.kind]??=item.cycle;
        kinds[item.kind]=(kinds[item.kind]||0)+1;
        for(const {path} of item.calls)paths.add(path);
        if(item.rgb)frames++;
        if(item.move&&(item.kind==='cmd'||item.kind==='cmdDemo'))controls++;
        if(item.kind==='retry')retries++;
        if(item.kind==='home'&&item.warm===10){
          first={pose:item.pose,front:item.rgb.front,wrist:item.rgb.wrist};
        }
        if(item.last)break;
      }
    }finally{iterator.return()}
    if(data.trace&&controls!==item.result.steps)throw Error('Unexpected action count');
    if(data.trace&&!data.demo&&(kinds.sample!==controls+20||kinds.torque!==controls+20||
      kinds.physics!==controls+20||kinds.check!==controls+20))throw Error('Incorrect physics cycle');
    if(data.trace&&!data.demo&&!Array.from(paths).some(x=>x.endsWith('OperationalSpaceController.run_controller')))
      throw Error('Missing controller entry');
    postMessage({result:item.result,report:item.report,
      ...(data.trace?{evidence:{kinds,hits,frames,controls,retries,pathCount:paths.size},first}:null)});
  }catch(error){postMessage({error:String(error.stack||error.message||error)})}
};
