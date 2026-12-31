import {runtime} from '../jepa2265/source.js';
import {origin,read,text} from './assets.js';

const site='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/exoplanet/';

function pack(light){
  if(!(light instanceof Float32Array)||light.length!==684||!light.every(Number.isFinite))
    throw Error('Expected one finite G, L, O, E row');
  return new Uint8Array(light.buffer,light.byteOffset,light.byteLength);
}

export async function init(signal){
  const bytes=await read('programs.json',signal);
  const models=JSON.parse(text(bytes)),files={},bySize=new Map();
  const py=await runtime();
  py.FS.mkdir('/exo');py.FS.mkdir('/exo/upstream');py.FS.mkdir('/exo/expanded');
  py.FS.writeFile('/exo/programs.json',bytes);
  async function add(key,path,link){
    const b=await read(path,signal);
    py.FS.writeFile('/exo/'+path,b);
    files[key]={text:text(b),link};
  }
  await Promise.all(models.map(async m=>{
    m.raw=m.file.split('/').at(-1);
    m.expanded=m.size+'.expanded.py';
    bySize.set(m.size,m);
    const path='expanded/'+m.size+'.py.txt';
    await add(m.raw,'upstream/'+m.raw+'.txt',origin+m.file);
    await add(m.expanded,path,site+path);
  }));
  signal.throwIfAborted();
  const res=await fetch(new URL('bridge.py?v=exo1',import.meta.url),{signal});
  if(!res.ok)throw Error('Trace adapter HTTP '+res.status);
  const bridge=await res.text();
  files['bridge.py']={text:bridge,link:site+'bridge.py'};
  py.runPython(bridge);
  const info={...JSON.parse(py.runPython('load("/exo")')),models,files};
  const begin=py.globals.get('begin'),advance=py.globals.get('advance'),compare=py.globals.get('compare');
  function *run({size,light}){
    const model=bySize.get(size);
    if(!model)throw Error('Unknown program');
    begin(size,pack(light));
    for(const site of model.steps){
      const proxy=advance();
      let row,numbers;
      try{
        const [json,data]=proxy.toJs();
        row=JSON.parse(json);
        numbers=new Float64Array(data.slice().buffer);
      }finally{proxy.destroy()}
      if(row.pos!==site.pos)throw Error('Program position mismatch');
      const calls=[];
      for(const frame of row.calls){
        const path=frame.join(' › ');
        if(calls.at(-1)?.path===path)calls.at(-1).n++;
        else calls.push({path,n:1});
      }
      const last=site.kind==='pick';
      if(last&&!row.checked)throw Error('Missing original-program check');
      yield {...site,...row,numbers,calls,owner:row.owner.join(' › '),last};
    }
  }
  function check({request,light}){
    return {request,results:JSON.parse(compare(pack(light)))};
  }
  return {info,run,check};
}
