import {runtime} from '../jepa2265/source.js';
import {exact} from '../jepa2265/simulation.js';
import {verified} from '../upstream.js';
import {entered} from '../calls.js';
import {files} from './pins.js';
import {moduleFile,link,confirm} from './options.js';

const bridge='22e2bcf3e8b5d17e6db49d12381df47fe13d666e9ea8a2fd4c17143029d79f02';
const fixed='dda25febf82a5268db50dfce63e8400ccc6c4543075b3d0483989eca0dba9c21';
const src=new TextDecoder('utf-8',{fatal:true});
const frameSize=320*240*3;
let instance;
async function setup(signal){
  const filenames=['rail.xml','weights.npz','camera.py','model.py','adaptive.py','controller.py','compact.py','template.py','fits.json','weights.json','bridge.py','fixed.py'];
  const [py,...data]=await Promise.all([runtime(),...filenames.map(async f=>{
    const u=new URL(f==='fixed.py'?'../jepa2265/compact.py':f,import.meta.url);
    const r=await fetch(u,{signal});
    if(!r.ok)throw Error(f+' '+r.status);
    return verified(new Uint8Array(await r.arrayBuffer()),f==='bridge.py'?bridge:f==='fixed.py'?fixed:files[f]);
  })]);
  const source={};
  py.FS.mkdirTree('/rail/goal_jepa');
  py.FS.writeFile('/rail/goal_jepa/__init__.py','');
  for(const [i,f] of filenames.entries()){
    if(f!=='weights.npz')source[f]=src.decode(data[i]);
    const folder=['camera.py','model.py','adaptive.py','weights.npz'].includes(f)?'goal_jepa/':'';
    py.FS.writeFile('/rail/'+folder+f,data[i]);
  }
  globalThis.rail_event=entered;
  py.runPython("import sys\nsys.path.insert(0, '/rail')\n"+source['bridge.py']);
  const funcs={};
  for(const f of ['install','reset','resume','random_shift','lighting','expose','photo','configure','matrices'])
    funcs[f]=py.globals.get(f);
  return {source,funcs};
}
function buffer(v){
  const b=v.getBuffer('u8');
  try{return b.data.slice()}finally{b.release();v.destroy()}
}
export async function controller(trial,method,twin,signal){
  const sensors=async()=>{
    const {img}=trial;
    const r=await fetch(new URL('start/'+img.name,import.meta.url),{signal});
    if(!r.ok)throw Error('Camera input '+r.status);
    const bytes=await exact(r.body.pipeThrough(new DecompressionStream('gzip')),img.size,img.sha);
    if(bytes.length!==frameSize*(1+3*trial.starts.length))throw Error('Camera input size');
    return {clean:bytes.slice(0,frameSize),past:trial.starts.length?
      bytes.slice(frameSize*(1+3*twin),frameSize*(4+3*twin)):null};
  };
  const [{source,funcs:f},{clean,past}]=await Promise.all([instance??=setup(signal),sensors()]);
  const file=moduleFile(method);
  f.install(file);
  const monitor=confirm.includes(method);
  const hasModel=monitor||method==='forward'||method==='direct';
  const compare=file==='template.py'||method==='template';
  let code=source[file],params=null;
  if(hasModel){
    code='# controller.py\n'+code+'\n# model.py\n'+source['model.py'];
    if(monitor)code+='\n# adaptive.py\n'+source['adaptive.py'];
    params=JSON.parse(f.matrices());
  }else if(compare){
    const full=source['bridge.py'];
    const start=full.indexOf('def projections('),end=full.indexOf('\nadapters=');
    if(start<0||end<start)throw Error('Missing comparison code');
    code='# '+file+'\n'+code+'\n# bridge.py\n'+full.slice(start,end);
    const fit=JSON.parse(source['fits.json']);
    params={means:fit.means};
    if(!['rgb','template'].includes(method))params.guide=JSON.parse(source['weights.json']).guide;
    if(method==='linear')params.line=fit.line;
    if(method==='clipped')params.clipped=fit.clipped;
  }else if(method==='jepa')params=JSON.parse(source['weights.json']);
  const route=monitor?'goal_jepa/adaptive.py':file==='template.py'?'motion/bench.py#L155-L170':file==='fixed.py'?'compact.py':file==='compact.py'?'motion/compact.py':'controller.py';
  let slots=[],checks=[];
  return {
    code,file,source:link+route,rail:source['rail.xml'],
    params,
    random:f.random_shift,
    reset(meta){slots=[];checks=[];f.reset(meta.seed,meta.rng?JSON.stringify(meta.rng):'')},
    photo(){return buffer(f.photo(clean,trial.camera_seed,trial.photo))},
    capture(i){return past.slice(i*frameSize,(i+1)*frameSize)},
    configure(history){
      if(history.length!==0&&history.length!==3)throw Error('Expected three frames');
      if(history.length){
        const seen=new Uint8Array(3*frameSize);
        history.forEach((v,i)=>seen.set(v,i*frameSize));
        f.configure(method,seen);
      }else f.configure(method,undefined);
    },
    resume(){
      const report=JSON.parse(f.resume());
      if(report[0]==='slot')slots.push(report[1]);
      if(report[0]==='monitor')checks.push(report[1]);
      return report;
    },
    get checks(){return checks},
    get slots(){return slots},
    lighting:()=>JSON.parse(f.lighting()),
    expose:rgb=>buffer(f.expose(rgb)),
    // The interpreter belongs to the worker, which owns one trial at a time.
    dispose(){}
  };
}
