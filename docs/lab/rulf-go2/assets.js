import {verified} from '../upstream.js';
import {pinned} from './pin.js';

const decoder=new TextDecoder('utf-8',{fatal:true});
export async function load(file,signal) {
  const key=file==='unitree.xml'?pinned.unitree:pinned.files[file];
  if(!key)throw Error('Unknown Rulf asset '+file);
  const url=new URL((file==='unitree.xml'?'../go2/gerald/':'./')+file+'?v='+key.slice(0,12),import.meta.url);
  const res=await fetch(url,{signal});
  if(!res.ok)throw Error(file+' · HTTP '+res.status);
  const bytes=await verified(await res.arrayBuffer(),key);
  if(!file.endsWith('.bin'))return decoder.decode(bytes);
  const plain=new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
  return file.startsWith('step-')?new Uint8Array(await plain.arrayBuffer()):plain.json();
}
