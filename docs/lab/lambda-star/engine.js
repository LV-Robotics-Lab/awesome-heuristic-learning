
import {runtime} from '../jepa2265/source.js';
import {verified,original} from '../upstream.js';
import {sha,repo,files} from './manifest.js';

const adapterHash='4b1a6add175aff3285dd3c376043c332ce1e82e163e3ec6c005d719ff6857d52';
async function loader(signal){
  const r=await fetch(new URL('inspect_policy.py?v='+adapterHash.slice(0,10),import.meta.url),{signal});
  if(!r.ok)throw Error('Missing policy adapter');
  return verified(await r.arrayBuffer(),adapterHash);
}

export async function init(signal){
  const payload=Object.entries(files).map(async([path,digest])=>{
    const data=await original({repo,sha,path,file:'lambda-star/'+path,digest,signal,timeout:14000});
    return [path,new Uint8Array(data)];
  });
  const [py,source,adapter]=await Promise.all([runtime([]),Promise.all(payload),loader(signal)]);
  const code={},decode=new TextDecoder('utf-8',{fatal:true});
  for(const [path,bytes] of source){
    const file='/lambda/'+path;
    py.FS.mkdirTree(file.slice(0,file.lastIndexOf('/')));
    py.FS.writeFile(file,bytes);
    if(!path.endsWith('.xz'))code[path]=decode.decode(bytes);
  }
  py.runPython(decode.decode(adapter));
  const info=JSON.parse(py.runPython('setup()'));
  const begin=py.globals.get('begin'),advance=py.globals.get('advance');
  function* run({policy,ordinal,reset}){
    if(!['mid','final'].includes(policy)||!Number.isInteger(ordinal)||ordinal<1||ordinal>info.count)
      throw Error('Unknown policy or observation');
    begin(policy,ordinal,!!reset);
    for(;;){
      const r=JSON.parse(advance());
      if(r.rolling)r.delay=12;
      yield r;
      if(r.last)return;
    }
  }
  return {info:{...info,code},run};
}
