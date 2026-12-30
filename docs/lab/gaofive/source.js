import {original as fetchFile,verified} from '../upstream.js';
import {image,repo,revision,path} from './settings.js';

async function fromImage(signal){
  if(['127.0.0.1','localhost','[::1]'].includes(location.hostname)){
    try{
      const local=await fetch(new URL('../../media/sources/hl-ZenghaoTang.py.txt',import.meta.url),{signal});
      if(local.ok)return await verified(await local.arrayBuffer(),'30a532c19f684ade7fa4c35daf10e6611bf509d29b1ed4a11a038cab75569aee');
    }catch(e){if(signal?.aborted)throw e}
  }
  const r=await fetch(image,{credentials:'omit',referrerPolicy:'no-referrer',signal});
  if(!r.ok)throw Error('Source JPEG '+r.status);
  const bytes=await r.arrayBuffer();
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./decode.js',import.meta.url),{type:'module'});
    const done=()=>{worker.terminate();signal?.removeEventListener('abort',abort)};
    const abort=()=>{done();reject(signal.reason)};
    if(signal?.aborted)return abort();
    signal?.addEventListener('abort',abort,{once:true});
    worker.onmessage=({data})=>{done();if(data.error)reject(Error(data.error));else resolve(data.payload)};
    worker.onerror=e=>{done();reject(Error(e.message))};
    worker.postMessage(bytes,[bytes]);
  });
}
export async function original({id,signal}){
  if(id==='jepa4868')return fromImage(signal);
  const file=(name,digest)=>fetchFile({repo,sha:revision,path:path+name,file:'hl-fivecpu-'+name+'.txt',digest,signal});
  const [control,calibration]=await Promise.all([
    file('policy.py','5e9f5cb0537d0e9e32d7b7be973db46df12ca86761734e05cc4fc647671782b7'),
    file('calibrate.py','ee97f4d00958d0006130aa080e029cdae6e58b528f38c79983891f4955d59fe4')
  ]);
  return new Blob([control,calibration]).arrayBuffer();
}
