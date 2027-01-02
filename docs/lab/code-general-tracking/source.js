import {pins,revision} from './pins.js';
import {original} from '../upstream.js';
export const repo='wangjingbo1219/Code-General-Tracking';
export const root='https://github.com/'+repo+'/blob/'+revision+'/';
export const link=root+'scripts/example.py';
export async function sources(signal){
  const files={};
  await Promise.all(Object.entries(pins).map(async ([path,[size,digest]])=>{
    const name=path.split('/').at(-1);
    const raw=await original({repo,sha:revision,path,file:'g1-tracker/'+name,digest,signal,timeout:35000});
    if(raw.byteLength!==size)throw Error('Invalid source size');
    files[name]={bytes:new Uint8Array(raw),path,url:root+path};
  }));
  return files;
}
