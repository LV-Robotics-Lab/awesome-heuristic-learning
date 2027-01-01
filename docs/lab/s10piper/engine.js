import {runtime} from '../jepa2265/source.js';
import {archive,world} from './world.js';

export async function init(signal,lesson='ascent',inspect=null){
  const [files,py]=await Promise.all([archive(signal),runtime()]);
  const {meta,source,shim,probes}=files;
  const sim=world(files),root='https://github.com/Ytydt-Reuz/heuristic-learning-s10piper/blob/'+meta.commit+'/';
  const originals={};
  for(const [path,text] of [...Object.entries(source),['mujoco.py',shim]]){
    const file='/s10/'+path;
    py.FS.mkdirTree(file.slice(0,file.lastIndexOf('/')));
    py.FS.writeFile(file,text);
  }
  const pattern=/^(s10\/(env|arm|motion)\.py|train\/(rollout|search)\.py|configs\/(world|policy|curriculum|search|fit|ascent_seed|initial)\.json|start\.json)$/;
  for(const key of Object.keys(source).sort().filter(k=>pattern.test(k))){
    const initial=key==='start.json';
    originals[key]={text:source[key],link:root+(initial?'train/search.py#L18-L25':key),archive:initial};
  }
  py.registerJsModule('s10_wasm',sim.api);
  py.runPython(probes);
  const begin=py.globals.get('begin'),next=py.globals.get('step');
  const terrain=JSON.parse(py.globals.get('prepare')(lesson));
  const info={files:originals,shapes:sim.shapes(),terrain,
    versions:py.runPython('sys.version.split()[0]+" · NumPy "+np.__version__')};
  let stage;
  function start(c){
    const floor=JSON.parse(begin(c.lesson,c.version,!!c.short));
    stage=null;
    return floor;
  }
  function advance(){
    const [pos,raw,cycle,owner,edges,frame]=JSON.parse(next());
    const first=pos===18,cycleEnd=pos===1162,last=pos===88;
    if(frame){
      const [time,pitch,yaw,protection,clock,error,lean]=frame;
      stage={time,pitch,yaw,protection,clock,error,lean,pose:sim.pose()};
    }
    return {pos,raw,cycle,owner,calls:edges.map(([path,n])=>({path,n})),first,cycleEnd,last,stage};
  }
  inspect?.(py,sim);
  return {info,start,advance,state:sim.state};
}
