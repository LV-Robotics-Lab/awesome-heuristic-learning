import {runtime} from '../../jepa2265/source.js';
import {fixed,pinned} from '../../jepa2265/simulation.js';
import {base,repo,rev,seeds} from './source.js';

const files='869ddbcfb4a84c9f9c5b99fcea63e3130f6aaa92dbb399f7265a8e07f3394ba0';
const bridge='10270be7706c43162d518703b59cb2e955048bb97fb47b435697e60e81a391f4';
const signal=new AbortController().signal;
const verified=(file,digest)=>fixed(new URL(file,import.meta.url),digest,signal);

async function scripts(){
  const manifest=JSON.parse(await verified('files.json',files));
  const texts=await Promise.all(Object.entries(manifest).map(async([path,{bytes:size,sha}])=>{
    const raw=await pinned({repo,rev,path:base+path,local:'luoject/'+path,size,sha},signal);
    return [path,new TextDecoder('utf-8',{fatal:true}).decode(raw)];
  }));
  return Object.fromEntries(texts);
}
let run;
async function open(){
  // The only source inputs are the fixed, size- and SHA-checked upstream files.
  const [py,texts,stepper]=await Promise.all([runtime(['numpy']),scripts(),verified('bridge.py',bridge)]);
  for(const [file,text] of Object.entries(texts)){
    if(file.endsWith('.py'))py.FS.writeFile(file,text);
    else py.globals.set('checkpoint',text);
  }
  py.runPython(stepper);
  run=py.globals.get('dispatch');
  return {texts,versions:py.runPython("sys.version.split()[0]+' / '+np.__version__")};
}
self.onmessage=async({data:{id,kind,seed,initial=false}})=>{
  try{
    if(kind==='open')return postMessage({id,result:await open()});
    if(!run||!seeds.includes(seed)||typeof initial!=='boolean')throw Error('Invalid trial');
    postMessage({id,result:JSON.parse(run(kind,seed,initial))});
  }catch(e){postMessage({id,error:e.message})}
};
