import {runtime} from '../jepa2265/source.js';
import {text} from './world.js';

export async function controller(signal){
  const files=['policy.py','trial.py','camera.py','world.py'];
  const [py,bridge,...src]=await Promise.all([
    runtime(['numpy','opencv-python']),text('bridge.py',signal),
    ...files.map(name=>text(name+'.txt',signal))
  ]);
  signal?.throwIfAborted();
  files.forEach((name,i)=>py.FS.writeFile('/'+name,src[i]));
  py.runPython(bridge);
  const reset=py.globals.get('reset'),resume=py.globals.get('resume');
  return {
    raw:'# policy.py\n'+src[0]+'\n# trial.py\n'+src[1],
    reset(world){
      const {task,shift,seed}=world.start;
      world.begin();
      return JSON.parse(reset(world.api,JSON.stringify(world.spec),task,shift,seed));
    },
    resume(){return JSON.parse(resume())},
    destroy(){reset.destroy();resume.destroy()}
  };
}
