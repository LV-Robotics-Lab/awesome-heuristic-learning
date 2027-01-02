import {hashes} from './hashes.js';
import {verified} from '../upstream.js';

export async function read(name,signal){
  const response=await fetch(new URL(name,import.meta.url),{credentials:'omit',signal});
  if(!response.ok)throw Error(name+' · HTTP '+response.status);
  const bytes=await verified(await response.arrayBuffer(),hashes[name]);
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}

export async function study(signal){
  const [scores,programs,arena,engine,observer]=await Promise.all(
    ['study.json','programs.json','arena.py','program.py','observe.py'].map(name=>read(name,signal))
  );
  const {cases,programs:source}=JSON.parse(programs);
  return {...JSON.parse(scores),cases,source,files:{'arena.py':arena,'program.py':engine,'observe.py':observer}};
}
