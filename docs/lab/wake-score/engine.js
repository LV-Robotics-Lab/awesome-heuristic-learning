import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';
import {detector} from './c99/manifest.js';
import {hashes} from './digests.js';
import {detect,records} from './detector.js';

export const post='https://x.com/xxm459259/status/2138254157052043514';
export const rev='1652a1a55a836e4205616c2f5c8a1e3f4a3fb109';
export const github='https://github.com/cailurus/ai-passport-xiaozhi-wake/blob/'+rev+'/';
export const weights='https://raw.githubusercontent.com/cailurus/ai-passport-xiaozhi-wake/'+rev+'/nihaoxiaozhi/mandarin.weights';
export const weightSha='f4b827df9771e8daea440415c61aa416f4fe629d8d7406b687724d4c6affbb17';
export const source='ww_esp32c3_xiaozhi.c.in';
export const header='ww_esp32c3_xiaozhi.h';

async function local(path,signal,sha){
  const file=new URL(path,import.meta.url);
  const response=await fetch(file,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error(path+' HTTP '+response.status);
  return verified(await response.arrayBuffer(),sha);
}
async function readFiles(signal){
  const files={};
  for(const key of ['expanded.py','f.py.txt',source,header,'bridge.py']){
    const cn=!!detector.digests[key],path=(cn?'c99/':'')+key;
    const text=new TextDecoder('utf-8',{fatal:true}).decode(
      await local(path,signal,cn?detector.digests[key]:hashes[key]));
    const link=cn?github+'nihaoxiaozhi/'+key:key==='f.py.txt'?post:new URL(path,import.meta.url).href;
    files[key]={text,link};
  }
  return files;
}
function bytes(x){
  return new Uint8Array(x.buffer,x.byteOffset,x.byteLength);
}
function read(proxy){
  try{
    const [text,buffer]=proxy.toJs();
    const event=JSON.parse(text);
    event.data=new Float64Array(buffer.slice().buffer);
    event.owner='f';
    event.calls=event.calls.map(path=>({path,n:1}));
    event.last=event.kind==='score';
    return event;
  }finally{proxy.destroy()}
}

export async function init(signal){
  const [py,files,module]=await Promise.all([
    runtime(),readFiles(signal),
    local('c99/detector.wasm',signal,detector.digests['detector.wasm']).then(b=>WebAssembly.compile(b))
  ]);
  signal.throwIfAborted();
  py.runPython(files['bridge.py'].text);
  const setup=py.globals.get('setup'),begin=py.globals.get('begin'),resume=py.globals.get('resume');
  const compare=py.globals.get('compare');
  const info=JSON.parse(setup(files['f.py.txt'].text,files['expanded.py'].text));
  setup.destroy();
  info.files=files;
  async function model(input){
    if(!(input instanceof Uint8Array)||input.length!==4680)throw Error('Model size mismatch');
    await verified(input,weightSha);
    return input;
  }
  function* python(samples,unit){
    begin(bytes(samples),unit);
    for(;;){
      const event=read(resume());
      yield event;
      if(event.last)return;
    }
  }
  return {
    info,
    async run({samples,unit,cn}){
      if(!(samples instanceof Int16Array)||!samples.length||samples.length>96000)throw Error('PCM16 length');
      return cn?detect(module,await model(cn),samples):python(samples,unit);
    },
    // The verifier feeds the same raw PCM bytes through both NumPy listings,
    // then compares C state against a separately compiled host library.
    async check({samples,cn}){
      const scores=samples.length%16000?null:JSON.parse(compare(bytes(samples)));
      const state=[];
      if(cn){
        const v=await model(cn),stride=scores?16000:samples.length;
        for(let i=0;i<samples.length;i+=stride)state.push(records(module,v,samples.subarray(i,i+stride)));
      }
      return {scores,state};
    }
  };
}
