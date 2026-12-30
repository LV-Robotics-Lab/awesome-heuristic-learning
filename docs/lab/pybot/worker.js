// A fresh worker owns the conversation and the entire CPython interpreter.
// No message contents are interpolated into source, URLs or persistent storage.
import {loadPyodide} from './python/pyodide.mjs';

const url=path=>new URL(path,import.meta.url).href;
const emit=(type,data={})=>postMessage({type,...data});
const read=async path=>{
  const res=await fetch(url(path));
  if(!res.ok)throw Error(path+' HTTP '+res.status);
  return res;
};
const delay=ms=>new Promise(done=>setTimeout(done,ms));
let busy=false,paused=false,wake,ask,clear,history=[],latest=0,monitor=false;
let engine,number=0;
const jspi=typeof WebAssembly.Suspending==='function'&&typeof WebAssembly.promising==='function';
const pulse=new Set([89,97,98,99,100,101,104,106,115,116]);

let sent=0;
self.entered=path=>{
  const row=history.at(-1);
  // LINE fires before a statement. Count a dispatch only on entry into the
  // direct handler, never when copying its inputs or entering a nested call.
  if(row?.[0]===93&&path.split(' › ').length===2)number++;
  row?.[5].push(path);
};
self.proposal=json=>emit('proposal',{value:JSON.parse(json)});
self.execution=(line,name,n,picked)=>{
  const event=[line,name,n,picked,number,[]];
  history.push(event);
  const now=performance.now(),highlight=pulse.has(line)||history.length===1;
  if(highlight || paused || now-latest>=42){
    latest=now;
    // Include the previous suspended row again with any calls it made.
    const start=Math.max(0,sent-1);
    emit('line',{event,at:history.length-1,paused,start,chunk:history.slice(start)});
    sent=history.length;
    if(monitor){
      // Suspend the CPython frame at this line until a single step or resume.
      if(paused)return new Promise(done=>{wake=done});
      return delay(highlight?85:0);
    }
  }
};

async function boot(){
  const root=url('./python/');
  const [runtime,archive,source,manifest]=await Promise.all([
    loadPyodide({indexURL:root,stdout:()=>{},stderr:()=>{}}),
    read('bot-7d63c7f.bin').then(r=>r.arrayBuffer()),
    read('observe.py?v=paths').then(r=>r.text()),read('build.json').then(r=>r.json())
  ]);
  emit('importing');
  if(crypto.subtle){
    const sha=new Uint8Array(await crypto.subtle.digest('SHA-256',archive));
    const sum=Array.from(sha,x=>x.toString(16).padStart(2,'0')).join('');
    if(sum!==manifest.artifacts['bot-7d63c7f.bin'])throw Error('The Python archive failed verification');
  }
  runtime.FS.writeFile('/home/pyodide/pybot.zip',new Uint8Array(archive),{canOwn:true});
  runtime.runPython("import sys\nsys.path.insert(0, '/home/pyodide/pybot.zip')");
  const counts=JSON.parse(runtime.runPython(source));
  if(counts.join()!=='109,16,97,2')throw Error('Incomplete PyBot installation');
  ask=runtime.globals.get('respond');
  clear=runtime.globals.get('reset_session');
  monitor=jspi&&typeof ask.callPromising==='function';
  emit('ready',{counts,monitor});
}
function resume(){
  if(wake){const release=wake;wake=null;release()}
}
self.onmessage=async ({data})=>{
  try{
    if(data.type==='pause'){paused=true;return}
    if(data.type==='play'){paused=false;resume();return}
    if(data.type==='step'){paused=true;resume();return}
    if(data.type==='reset'&&!busy){clear?.();return}
    if(data.type!=='ask'||busy||typeof data.text!=='string'||!data.text.trim()||data.text.length>320)return;
    busy=true;
    paused=!!data.paused;
    await (engine??=boot());
    if(!monitor)paused=false;
    latest=0;number=0;sent=0;history=[];
    const value=monitor?await ask.callPromising(data.text,true):ask(data.text,false);
    emit('answer',{result:JSON.parse(value),history,monitor});
    busy=false;
  }catch(error){
    busy=false;
    emit('error',{message:String(error?.message||error).slice(-450)});
  }
};
