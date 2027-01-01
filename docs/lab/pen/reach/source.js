import {original,verified} from '../../upstream.js';
import {runtime} from '../../jepa2265/source.js';

import {repo,sha,plan} from './options.js?v=reach22';
export {plan};
const hashes={
  '1000b':'25606af846be4ffbfe518880969cfbc0ac7fdeeced36aef89eaacc452a5fc393',
  '365b':'03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b'
};
const decoder=new TextDecoder('utf-8',{fatal:true});
async function local(name,hash,signal,gz=false){
  const r=await fetch(new URL(name+'?v='+hash.slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('Reach input HTTP '+r.status);
  const stream=gz?new Response(r.body.pipeThrough(new DecompressionStream('gzip'))):r;
  return verified(await stream.arrayBuffer(),hash);
}
export async function releases(signal){
  const b=await local('drops.bin','26868b6bf7ac7798b3930779e7a454958a4e9fcdf9a89def38f3645e9284cd01',signal,true);
  if(b.byteLength!==1536*13*8)throw Error('Wrong release count');
  const data=new DataView(b);
  return (cfg,seed)=>{
    const k=seed-cfg.first;
    if(!Number.isInteger(k)||k<0||k>=cfg.n)throw Error('No matching PR 22 seed');
    const first=13*(k+(cfg.wide?1024:0));
    const row=Array.from({length:13},(_,i)=>data.getFloat64(8*(first+i),true));
    return {q:row.slice(0,7),eye:row.slice(7)};
  };
}
export async function controller(signal){
  const [py,bridge]=await Promise.all([runtime([]),local('observe.py.txt',
    '96394f7719ecc853d8f07cc0096df5117c294a4ea2f4a96e3f30877a62054caf',signal)]);
  signal.throwIfAborted();
  py.runPython(decoder.decode(bridge));
  const install=py.globals.get('install'),play=py.globals.get('run');
  return {
    version:py.runPython('sys.version.split()[0]'),
    async open({name,file,source}){
      if(!Object.hasOwn(hashes,name)||file!==name+'.py')throw Error('Unknown pen policy');
      const bytes=await original({repo,sha,path:'unitree/'+file,file:file+'.txt',digest:hashes[name],signal});
      if(bytes.byteLength!==(name==='365b'?365:1000))throw Error('Pen source length');
      signal.throwIfAborted();
      const raw=decoder.decode(bytes);
      const blocks=JSON.parse(install(name,raw));
      if(blocks[176]?.length!==176||name==='1000b'&&blocks[360]?.length!==360)throw Error('Missing packed values');
      return {raw,source,poses:blocks[176],coefficients:blocks[360],
        run(eye){return JSON.parse(play(name,JSON.stringify(eye)))}};
    },
    destroy(){install.destroy();play.destroy()}
  };
}
