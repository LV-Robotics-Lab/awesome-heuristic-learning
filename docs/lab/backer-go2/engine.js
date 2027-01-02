import {runtime} from '../jepa2265/source.js';
import {sources,local,policy,arena,scene} from './source.js';
import {simulator} from './physics.js';

export async function init(load=runtime){
  const [py,raw,world,bridge,observe]=await Promise.all([load(),sources(),simulator(),local('bridge.py'),local('observe.py')]);
  py.FS.mkdirTree('/backer');
  for(const path of [policy,arena,scene,'go2.xml'])py.FS.writeFile('/backer/'+path.split('/').at(-1),raw[path].text);
  globalThis.backerCompile=world.compile;globalThis.backerStep=world.step;
  py.runPython(bridge);py.runPython(observe);
  const original=py.globals.get('original');
  const begin=py.globals.get('begin'),next=py.globals.get('advance_trace');
  return {py,raw,world,start:seed=>JSON.parse(begin(seed)),tick:()=>JSON.parse(next()),original:seed=>JSON.parse(original(seed))};
}
