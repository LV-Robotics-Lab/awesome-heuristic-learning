import {dataset,names,methods} from './data.js';
import {fit} from './fit.js';
import {heldOut} from './experiment.js';

self.onmessage=async({data:{kind,hz,models,wide}})=>{
  try{
    const open=await dataset();
    if(kind==='fit'){
      const train=names.slice(0,6).map(n=>open(n,hz));
      const results={};
      for(const law of methods){
        results[law]=fit(train,law,progress=>postMessage({law,progress}),wide);
      }
      postMessage({results});
    }else if(kind==='test'){
      const test=names.slice(6).map(n=>open(n,hz));
      postMessage({results:heldOut(test,models)});
    }else throw Error('Unexpected run type');
  }catch(e){postMessage({error:e.message})}
};
