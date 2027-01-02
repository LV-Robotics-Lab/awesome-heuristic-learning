import {sha,repo,root,path,lines} from './catalog.js';
import {verified} from '../upstream.js';
const url=name=>new URL(name,import.meta.url).href;
async function request(name){
  const r=await fetch(url(name));
  if(!r.ok)throw Error(name+' · HTTP '+r.status);
  return r;
}
async function load(name,digest){
  if(!name.endsWith('.npy'))return verified(await (await request('original/'+name)).arrayBuffer(),digest);
  const sources=['https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+path(name),
                 'https://cdn.jsdelivr.net/gh/'+repo+'@'+sha+'/'+path(name)];
  let issue;
  for(const src of sources){
    const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),12000);
    try{
      const r=await fetch(src,{credentials:'omit',referrerPolicy:'no-referrer',signal:stop.signal});
      if(!r.ok)throw Error(name+' · HTTP '+r.status);
      return await verified(await r.arrayBuffer(),digest);
    }catch(e){issue=e}
    finally{clearTimeout(timer)}
  }
  throw issue;
}

let py,trace,check,queue=[];
async function boot(){
  const hashes=await (await request('hashes.json')).json();
  const names=Object.keys(hashes).filter(key=>key!=='LICENSE');
  const [runtime,assets,observer]=await Promise.all([
    import('../pybot/python/pyodide.mjs').then(({loadPyodide})=>loadPyodide({
      indexURL:url('../pybot/python/'),packageBaseUrl:url('../hlimage/wheels/'),stdout:()=>{},stderr:()=>{}
    })).then(async runtime=>{
      await runtime.loadPackage(['numpy','pillow'],{checkIntegrity:true,messageCallback(){},errorCallback:m=>{throw Error(m)}});
      return runtime;
    }),
    Promise.all(names.map(name=>load(name,hashes[name]))),request('observe.py').then(r=>r.text())
  ]);
  py=runtime;
  const files={};
  names.forEach((name,i)=>{
    const file='/gate/original/'+name;
    py.FS.mkdirTree(file.slice(0,file.lastIndexOf('/')));
    py.FS.writeFile(file,new Uint8Array(assets[i]));
    if(name.endsWith('.py')){
      const key=name.replace('ledger/versions/','');
      files[key]={link:root+'/blob/'+sha+'/'+path(name),text:new TextDecoder().decode(assets[i])};
    }
  });
  py.FS.writeFile('/gate/observe.py',observer);
  py.runPython("import sys;sys.path.insert(0,'/gate');import observe");
  trace=py.runPython('observe.trace');check=py.runPython('observe.check');
  const thumbs=JSON.parse(py.runPython('observe.thumbnails()'));
  postMessage({type:'ready',info:{files,thumbs}});
}
function run({i,day,png}){
  const rows=lines(day);
  if(png)py.FS.writeFile('/tmp/crop.png',png);
  try{
    return JSON.parse(trace(i,day)).map((e,j,all)=>{
      const pos=rows.findIndex(([file,n])=>file===e.file&&n===e.line)+1;
      if(!pos)throw Error('Unknown trace point '+e.file+' · '+e.line);
      const last=j===all.length-1;
      return {...e,pos,cycle:1,cycleEnd:last,last,owner:e.stack[0],calls:[{path:e.stack.join(' › '),n:1}]};
    });
  }finally{if(png)py.FS.unlink('/tmp/crop.png')}
}
self.onmessage=async({data:{type,seq,payload,count}})=>{
  try{
    if(type==='boot'){await boot();return}
    if(type==='check'){
      const {start,end,day}=payload;
      postMessage({type:'check',seq,value:JSON.parse(check(start,end,day))});return;
    }
    if(type==='start')queue=run(payload);
    postMessage({type:'batch',seq,batch:queue.splice(0,count)});
  }catch(error){postMessage({type:'error',seq,why:String(error)})}
};
