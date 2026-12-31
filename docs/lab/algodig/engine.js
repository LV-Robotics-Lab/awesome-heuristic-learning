// A worker owns a single suspended computation. It cannot consult an answer
// file or sample ID. The only run inputs are PCM, sample rate and row order.
import {runtime} from '../jepa2265/source.js';
import {sources} from './hashes.js';
import {root,read,text} from './assets.js';

const site='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/algodig/';

export async function init(signal){
  const names=['infer.py','bridge.py','fisher.npz',...Object.keys(sources).map(s=>'upstream/'+s+'.txt')];
  const [py,assets]=await Promise.all([runtime(['numpy','scipy']),
    Promise.all(names.map(path=>read(path,signal)))]);
  signal.throwIfAborted();
  const files={};
  py.FS.mkdir('/dig');py.FS.mkdir('/dig/upstream');
  names.forEach((path,i)=>{
    py.FS.writeFile('/dig/'+path,assets[i]);
    if(path.endsWith('.npz'))return;
    const key=path.split('/').at(-1).replace(/\.txt$/,'');
    files[key]={text:text(assets[i]),link:sources[key]?root+sources[key]:site+path};
  });
  py.runPython(files['bridge.py'].text);
  const info=JSON.parse(py.runPython('load("/dig")'));
  py.FS.unlink('/dig/fisher.npz');
  info.files=files;
  info.weights={};
  for(const key of Object.keys(info.shapes)){
    // cho_solve returns Fortran-contiguous matrices. The inspector indexes
    // [feature, word] in row-major order independently of NumPy's storage.
    const p=py.runPython('np.ascontiguousarray(params["'+key+'"])'),b=p.getBuffer('f64');
    try{info.weights[key]=b.data.slice()}
    finally{b.release();p.destroy()}
  }
  const begin=py.globals.get('begin'),advance=py.globals.get('advance');
  function *run({mono,rate,reverse}){
    if(!(mono instanceof Float64Array)||!Number.isInteger(rate)||rate<8000||rate>96000||
       mono.length<rate*.025||mono.length>rate*6||!mono.every(Number.isFinite))
      throw Error('Expected a 25 ms to 6 s WAV');
    begin(new Uint8Array(mono.buffer,mono.byteOffset,mono.byteLength),rate,!!reverse);
    for(;;){
      const proxy=advance();
      let row,data;
      try{
        const [json,bytes]=proxy.toJs();
        row=JSON.parse(json);
        data=new Float64Array(bytes.slice().buffer);
      }finally{proxy.destroy()}
      if(!data.every(Number.isFinite))throw Error('Non-finite classifier state');
      const calls=[];
      for(const trace of row.calls){
        const path=trace.join(' › ');
        if(calls.at(-1)?.path===path)calls.at(-1).n++;
        else calls.push({path,n:1});
      }
      const last=row.kind==='pick';
      yield {...row,data,calls,owner:row.owner.join(' › '),last};
      if(last)return;
    }
  }
  return {run,info};
}
