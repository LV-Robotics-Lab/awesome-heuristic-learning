import {verified} from '../upstream.js';
import {base,hashes,repo,sha} from './manifest.js';
import {createBundleFromBuffers,evaluateHoldoutBatch} from './nirEngine.js';
import {steps} from './stepping.js';

export const modes=['clean','mask','spike','shift','mild','noise'];
export const file='nir_v2_showcase.json';
export const remote='https://raw.githubusercontent.com/'+repo+'/'+sha+'/app/public/data/'+file;
const utf8=new TextDecoder('utf-8',{fatal:true});
const local=(name,signal)=>fetch(new URL(name,import.meta.url),{signal}).then(async response=>{
  if(!response.ok)throw Error(name+' HTTP '+response.status);
  return verified(await response.arrayBuffer(),hashes[name]);
});

// Fetch spectra only after Diesel is selected. A manual file goes through
// exactly the same hash check. No sample or user input leaves the browser.
async function diesel(blob,signal){
  if(!blob){
    let why;
    for(const url of [remote,'https://ranxxxyu.github.io/evolved-nir/data/'+file]){
      const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),8500);
      const stop=()=>ctrl.abort();
      signal.addEventListener('abort',stop,{once:true});
      try{
        signal.throwIfAborted();
        const r=await fetch(url,{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer'});
        if(!r.ok)throw Error('HTTP '+r.status);
        const data=await r.arrayBuffer();
        blob=await verified(data,hashes[file]);
        break;
      }catch(e){why=e}
      finally{clearTimeout(timer);signal.removeEventListener('abort',stop)}
    }
    if(!blob)throw why;
  }else{
    if(blob.byteLength!==222300)throw Error('Unexpected file size');
    await verified(blob,hashes[file]);
  }
  const data=JSON.parse(utf8.decode(blob)).datasets.diesel;
  delete data.python_holdout_preds;
  return data;
}

// Same levels, slip convention, mean replacement and seed sequence as the
// author's JS. A user can put the spike on any measured channel.
export function options(bundle,dataset,target,mode,channel){
  const data=bundle.datasets[dataset];
  const [low,high]=bundle.models[dataset+'.'+target].rough;
  switch(mode){
    case 'clean':return {};
    case 'mask':return {ablateTop3:true,trainMean:data.train_mean,wavelengthsNm:data.wavelengths_nm,
      top3Bands:bundle.verdict_metrics[dataset][target].top3_bands};
    case 'shift':return {shiftChannels:1.5};
    case 'mild':return {noiseSigma:(low+high)/2};
    case 'noise':return {noiseSigma:0.01};
    case 'spike':return {spikeIdx:channel,spikeAmp:0.2};
    default:throw Error('Unknown spectral perturbation');
  }
}

export function runSteps(bundle,{dataset,target,i,mode,channel}){
  const data=bundle.datasets[dataset];
  if(!data?.holdout_X[i]||!data.targets.includes(target)||!Number.isInteger(channel)||
     channel<0||channel>=data.wavelengths_nm.length)throw Error('Unknown spectrum, channel or target');
  const opts=options(bundle,dataset,target,mode,channel);
  return steps(bundle,dataset,target,data.holdout_X[i],{...opts,seed:7+i});
}

export function evaluate(bundle,dataset,mode,channel){
  const results={};
  for(const key of bundle.datasets[dataset].targets){
    const opts=options(bundle,dataset,key,mode,channel);
    const {rmsep,preds,regimeCounts}=evaluateHoldoutBatch(bundle,dataset,key,opts);
    results[key]={rmsep,preds,regimeCounts};
  }
  return results;
}

export async function init(signal){
  const [data,bytes,js,py]=await Promise.all(['bundle.json','nir_v2_weights.bin','nirEngine.js',
    'best_candidate.py.txt'].map(name=>local(name,signal)));
  const bundle=createBundleFromBuffers(JSON.parse(utf8.decode(data)),bytes);
  const {meta,datasets,verdict_metrics,models,gate,weights_manifest}=bundle;
  const info={meta,datasets,verdict_metrics,gate,weights_manifest,bytes,
    source:{'nirEngine.js':{text:utf8.decode(js),link:base+'app/src/engine/nirEngine.js'},
      'best_candidate.py':{text:utf8.decode(py),link:base+'model/best_candidate.py'}}};
  async function check({id,kind,dataset,mode,channel,blob}){
    try{
      if(kind==='diesel'){
        datasets.diesel??=await diesel(blob,signal);
        return {id,kind,data:datasets.diesel};
      }
      if(kind==='evaluate'){
        if(!datasets[dataset]||!models[dataset+'.'+datasets[dataset].targets[0]])throw Error('Unknown data');
        const result=evaluate(bundle,dataset,mode,channel);
        return {id,kind,dataset,mode,channel,result};
      }
      throw Error('Unknown check');
    }catch(e){return {id,kind,error:e.message}}
  }
  return {info,check,run:config=>runSteps(bundle,config)};
}
