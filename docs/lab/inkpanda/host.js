import {runtime} from '../jepa2265/source.js';
import {physics} from './physics.js';
import {unpack,asset} from './archive.js';
const decode=v=>new TextDecoder('utf-8',{fatal:true}).decode(v);

export async function start(signal,bytes){
  if(typeof DedicatedWorkerGlobalScope==='undefined'||!(self instanceof DedicatedWorkerGlobalScope))
    throw Error('Panda runs only inside its dedicated worker');
  const [{files,targets},backend,py,shim,runner]=await Promise.all([
    unpack(bytes,signal),physics(signal),runtime(['numpy','pillow']),asset('mujoco.py',signal),asset('run.py',signal)
  ]);
  // Before the interpreter sees any author file, check the pinned ZIP and
  // each reviewed member. The compressed wrapper stays a display-only string.
  py.FS.mkdirTree('/ink/dexcraft');
  py.FS.mkdirTree('/ink/examples');
  py.FS.mkdirTree('/ink/heldout');
  py.FS.mkdirTree('/ink/round1/heldout');
  for(const revision of ['early','revised'])targets[revision]={...targets.phrase,seeds:[810701,810704]};
  for(const [path,b] of Object.entries(files)){
    if(path==='freeze/nominal/policy.py'||path==='round1/packed.py')continue;
    if(!['round1/plain.py','plain.py','arena.py','quality.py','metrics.py','dexcraft/scene.py','dexcraft/gen_pen.py'].includes(path)
      &&!/^((round1\/)?heldout\/|examples\/)?[a-z]+\.png$/.test(path))throw Error('Unreviewed ZIP member');
    py.FS.writeFile('/ink/'+path,b);
  }
  py.FS.writeFile('/ink/dexcraft/__init__.py','');
  py.FS.writeFile('/ink/mujoco.py',shim);
  py.registerJsModule('ink_host',backend.host);
  py.runPython(decode(runner));
  py.globals.get('load')(JSON.stringify({model:backend.meta,targets}));
  const version=JSON.parse(py.runPython("packet([sys.version.split()[0], np.__version__,Image.__version__])"));
  return {py,backend,targets,files,version};
}
