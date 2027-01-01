// The worker only advances the active iterator on request. There is no timer
// here, and nothing is sent to a server for inference.
let driver,session=-1,iterator,chain=Promise.resolve();
const ctrl=new AbortController();
async function handle({type,id,seq,payload,count,untilCycle}){
  if(type==='boot'){
    const module=id==='swiftvo'?await import('../swiftvo/engine.js'):
      id==='hl879'?await import('../hl879/engine.js?v=anu2'):
      id==='retry'?await import('../retry/engine.js?v=retry1'):
      id==='domino'?await import('../domino/engine.js?v=dom1'):
      id==='inkmatch'?await import('../inkmatch/engine.js?v=inkmatch1'):
      id==='emnist'?await import('../emnist/engine.js'):
      id==='ftlc'?await import('../ftlc/engine.js'):
      id==='go2'?await import('../go2/engine.js'):
      id==='go2-gerald'?await import('../go2/gerald/engine.js'):
      id==='g1-snowboard'?await import('../g1-snowboard/engine.js'):
      id==='baxter'?await import('../baxter/engine.js'):
      id==='g1nav'?await import('../g1nav/engine.js'):
      id==='boneseed'?await import('../boneseed/engine.js'):
      id==='bimanual-hl'?await import('../bimanual-hl/engine.js?v=bi1'):
      id==='libero-67kb'?await import('../libero67/engine.js?v=l671'):
      id==='novak-jepa'&&new URL(location.href).searchParams.get('foam')==='pa'?await import('../novakfoam/pa/engine.js'):
      id==='novak-jepa'?await import('../novakfoam/engine.js?v=foam1'):
      id==='novak101'?await import('../novak101/engine.js?v=novak1'):
      id==='so101'?await import('../so101/engine.js'):
      id==='ruhl'?await import('../ruhl/engine.js'):
      id==='word-switch'?await import('../word-switch/engine.js'):
      id==='sketch-4kb'?await import('../sketch-4kb/engine.js'):
      id==='penlogic'?await import('../penlogic/engine.js'):
      id==='promptpo'?await import('../promptpo/engine.js?v=pp1'):
      id==='exoplanet'?await import('../exoplanet/engine.js?v=exo1'):
      id==='evolved-nir'?await import('../evolved-nir/engine.js'):
      id==='algodig'?await import('../algodig/engine.js'):
      id==='wake-score'?await import('../wake-score/engine.js'):
      id==='lambda-star'?await import('../lambda-star/engine.js'):
      id==='nlp-rules'?await import('../nlp-rules/engine.js'):await import('../table-grid/engine.js');
    driver=id==='bimanual-hl'||id==='libero-67kb'||id==='promptpo'||id==='novak101'?await module.init(ctrl.signal,payload):await module.init(ctrl.signal);
    postMessage({type:'ready',info:driver.info});
    return;
  }
  if(type==='check'){
    postMessage({type,seq,value:await driver.check(payload)});
    return;
  }
  if(type==='start'){
    session=seq;
    iterator?.return?.();
    iterator=await driver.run(payload);
  }
  if(seq!==session||!iterator)return;
  iterator.requestStops?.(count);
  const batch=[];
  for(let i=0;i<count;i++){
    const item=await iterator.next();
    if(item.done)throw Error('Program ended before returning a result');
    batch.push(item.value);
    if(item.value.last){iterator.return?.();iterator=null;break}
    if(untilCycle&&(item.value.cycleEnd||item.value.yieldFrame))break;
  }
  postMessage({type:'batch',seq,batch});
}
self.onmessage=({data})=>{
  chain=chain.then(()=>handle(data)).catch(error=>{
    postMessage({type:'error',seq:data.seq,why:String(error.message||error).slice(0,360)});
  });
};
