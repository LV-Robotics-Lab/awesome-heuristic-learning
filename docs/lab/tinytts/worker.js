import {loadPyodide} from '../pybot/python/pyodide.mjs';

const url=path=>new URL(path,import.meta.url).href;
let synth,small,queue;
async function read(path){
  const r=await fetch(url(path));
  if(!r.ok)throw new Error(path+' · '+r.status);
  return r.text();
}
async function boot(id){
  small=id==='tts993';
  const files=small?['tts999_v3.py','demo.py']:['zh_tts.py'];
  const [py,observer,...texts]=await Promise.all([
    loadPyodide({indexURL:url('../pybot/python/'),packageBaseUrl:url('../hlimage/wheels/'),
      stdout:()=>{},stderr:()=>{}}),
    read('./observe.py'),...files.map(name=>read('../'+id+'/'+name))
  ]);
  if(small)await py.loadPackage('numpy',{checkIntegrity:true,messageCallback:()=>{},
    errorCallback:msg=>{throw Error(msg)}});
  files.forEach((name,i)=>py.FS.writeFile(name,texts[i]));
  synth=py.runPython(observer+'\nrun_phrase');
  postMessage({type:'ready',info:Object.fromEntries(files.map((name,i)=>[name,texts[i]]))});
}
self.onmessage=async({data:{type,payload,seq,count}})=>{
  try{
    if(type==='boot')return await boot(payload.id);
    if(type==='start'){
      queue=JSON.parse(synth(payload.text,small));
      if(queue.error)return postMessage({type:'error',seq,why:queue.error});
    }
    if(type==='start'||type==='next')postMessage({type:'batch',seq,batch:queue.splice(0,count)});
  }catch(e){postMessage({type:'error',seq,why:e.message})}
};
