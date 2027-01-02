import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {verified} from '../upstream.js';
import {engine} from './engine.js';
const url=file=>new URL(file,import.meta.url).href;
const emit=(type,fields={})=>self.postMessage({type,...fields});
const phase=label=>emit('phase',{label});
const text=bytes=>new TextDecoder().decode(bytes);
const wheel='shapely-2.1.2-cp314-cp314-pyemscripten_2026_0_wasm32.whl';

async function bytes(path){
  const response=await fetch(path,{signal:AbortSignal.timeout(40000),credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('HTTP '+response.status+' · '+path);
  return new Uint8Array(await response.arrayBuffer());
}
async function dependencies(){
  const [py,geos]=await Promise.all([
    loadPyodide({indexURL:url('../pybot/python/'),packageBaseUrl:url('../hlimage/wheels/'),
      stdout:()=>{},stderr:()=>{}}),
    bytes('https://cdn.jsdelivr.net/pyodide/v314.0.8/full/'+wheel).then(b=>verified(b,'0c2dec4d6d251e53007db02416d0163e272a161dbb9248d31a841032098e75a3'))
  ]);
  const opt={checkIntegrity:true,messageCallback:()=>{},errorCallback:e=>{throw Error(e)}};
  const actualFetch=self.fetch;
  try{
    self.fetch=(path,...args)=>String(path?.url||path).endsWith('/'+wheel)?
      Promise.resolve(new Response(geos)):actualFetch(path,...args);
    await py.loadPackage(['numpy','shapely'],opt);
  }finally{self.fetch=actualFetch}
  return py;
}

// Pause the running Python frame when the viewer stops requesting events.
// Without JSPI the same worker can finish ahead, but the viewer still exposes
// only the state requested at its current stop.
let gate=false,limit=0,produced=0,wake;
function record(raw){
  const event=JSON.parse(raw);
  emit('event',{event});
  if(gate&&!event.last&&++produced>=limit)return new Promise(done=>{wake=done});
}
async function prepare(){
  phase('load');
  const [py,mj,zip,adapter,binding,probes]=await Promise.all([
    dependencies(),engine(),bytes(url('source.bin')),bytes(url('bridge.py')),bytes(url('mujoco.py')),bytes(url('probes.py'))
  ]);
  phase('compile');
  const packed=await new Response(new Response(zip).body.pipeThrough(new DecompressionStream('gzip'))).json();
  const files={};
  const root='/original';
  for(const [path,b64] of Object.entries(packed)){
    const raw=Uint8Array.from(atob(b64),x=>x.charCodeAt(0));
    const f=root+'/'+path;
    py.FS.mkdirTree(f.slice(0,f.lastIndexOf('/')));
    py.FS.writeFile(f,raw);
    if(path.endsWith('.py'))files[path]=text(raw);
  }
  py.FS.writeFile('/mujoco.py',binding);
  py.FS.writeFile('/probes.py',probes);
  py.registerJsModule('pa_engine',mj);
  py.globals.set('pa_emit',record);
  py.runPython("import sys; sys.path.insert(0,'/')");
  py.runPython(text(adapter));
  py.runPython("import probes; sys.meta_path.insert(0,probes.Loader()); preview=prepare('/original')");
  const widths=JSON.parse(py.runPython("from push_alphabet import words; rec=words.records(); json.dumps({c:rec.word_goals_rel(c)[1] for c in rec.ALPHABET})"));
  const stops=JSON.parse(py.runPython('json.dumps(probes.STOPS)'));
  const execute=py.runPython(`
def trial(word,seed,budget):
    probes.Trace(pa_emit)
    return json.dumps(preview.preview(word,seed,Path('/out'),budget,False))
trial
`);
  gate=typeof WebAssembly.Suspending==='function'&&typeof WebAssembly.promising==='function'&&typeof execute.callPromising==='function';
  emit('ready',{files,widths,stops,gate});
  return {execute,mj};
}
let runtime;
self.onmessage=async e=>{
  const {type,word,seed,budget}=e.data;
  if(type==='through'){
    limit=Math.max(limit,e.data.limit);
    if(wake&&limit>produced){const resolve=wake;wake=null;resolve()}
    return;
  }
  try {
    runtime??=prepare();
    const {execute,mj}=await runtime;
    if(type==='run'){
      produced=0;limit=e.data.limit;
      try {
        const raw=gate?await execute.callPromising(word,seed,budget):execute(word,seed,budget);
        const result=JSON.parse(raw);
        emit('result',{result,steps:mj.steps()});
      }finally{mj.close()}
    }
  }catch(error){emit('error',{error:String(error)})}
};
