import {experiment} from './trial.js';
const ctrl=new AbortController();
let api,queue=Promise.resolve();
self.onmessage=({data})=>{
  const {type,id,group,seed,validate,n=1,hit=-1}=data;
  queue=queue.then(async()=>{
    if(type==='reset'){
      api??=await experiment(ctrl.signal);
      const config=await api.reset(group,seed,validate);
      postMessage({id,config,state:api.snapshot()});return;
    }
    if(type==='rewind')api.rewind();
    else if(type==='advance'){
      if(Number.isInteger(data.from)&&api.step(0)!==data.from){api.rewind();api.step(data.from)}
      api.step(n,hit);
    }else if(type==='seek'){
      const k=api.step(0);
      if(n<k)api.rewind();
      api.step(n-api.step(0));
    }
    else throw Error('Bad request');
    postMessage({id,state:api.snapshot()});
  }).catch(e=>postMessage({id,error:e.message,stack:e.stack}));
};
