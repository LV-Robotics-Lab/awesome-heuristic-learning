// A single worker owns the suspended CPython program. It never receives a
// filename, sample id, answer key or the name of the word being classified.
import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';
import {digests} from './manifest.js';

let begin,resume,weight,session,done=true;
async function file(name){
  const url=new URL(name+'?v='+digests[name].slice(0,12),import.meta.url);
  const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error(name+' HTTP '+response.status);
  return new Uint8Array(await verified(await response.arrayBuffer(),digests[name]));
}
async function load(){
  const [py,source,model,bridge]=await Promise.all([
    runtime(),file('kws.py'),file('model.npz'),file('bridge.py')
  ]);
  const decode=a=>new TextDecoder('utf-8',{fatal:true}).decode(a);
  py.FS.mkdir('/kws');
  py.FS.writeFile('/kws/kws.py',source);
  py.FS.writeFile('/kws/model.npz',model);
  py.runPython(decode(bridge));
  const info=JSON.parse(py.runPython('setup("/kws/kws.py")'));
  // All five arrays have been loaded. Release the archive from MEMFS.
  py.FS.unlink('/kws/model.npz');
  begin=py.globals.get('begin');resume=py.globals.get('resume');weight=py.globals.get('weight');
  postMessage({type:'ready',info,raw:decode(source)});
}
function read(proxy){
  try{
    const [text,bytes]=proxy.toJs();
    const data=new Float32Array(bytes.slice().buffer);
    if(!data.every(Number.isFinite))throw Error('Nonfinite activation');
    return [JSON.parse(text),data];
  }finally{proxy.destroy()}
}
function step(){
  if(done)throw Error('No suspended classification');
  const [row,data]=read(resume());
  const calls=[];
  for(const path of row.calls){
    const name=path.join(' › ');
    if(calls.at(-1)?.path===name)calls.at(-1).n++;
    else calls.push({path:name,n:1});
  }
  done=row.kind==='pick';
  return {...row,owner:row.owner.join(' › '),calls,data};
}
function fail(error){postMessage({type:'error',message:String(error?.message||error)})}
self.onmessage=({data:q})=>{
  try{
    if(q.action==='reset'){
      session=q.session;
      if(!(q.samples instanceof Int16Array)||!q.samples.length||q.samples.length>2000000)
        throw Error('Invalid audio');
      begin(new Uint8Array(q.samples.buffer,q.samples.byteOffset,q.samples.byteLength));
      done=false;
      postMessage({type:'start',session});
    }else if(q.action==='weight'){
      const [pair,row]=read(weight(q.name,q.index));
      postMessage({type:'weight',name:q.name,index:q.index,ticket:q.ticket,pair,row},[row.buffer]);
    }else if(q.session===session&&(q.action==='step'||q.action==='finish')&&!done){
      const events=[step()];
      if(q.action==='finish')while(!done)events.push(step());
      postMessage({type:'events',events,session,done},events.map(e=>e.data.buffer));
    }
  }catch(e){fail(e)}
};
load().catch(fail);
