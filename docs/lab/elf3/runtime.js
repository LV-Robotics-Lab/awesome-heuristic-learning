import {runtime} from '../jepa2265/source.js';
import {fixed} from '../jepa2265/simulation.js';
import {checked,decode} from './sources.js';
import {engine,plant} from './physics.js';

export async function setup(files,signal,onstep){
  const [src,py,mj,shim]=await Promise.all([
    checked(files,signal),runtime(),engine(signal),
    fixed(new URL('bindings.py',import.meta.url),'c7ae2f72a1d8b5ea1fe7818e65166178f582f631dd9752345c979bd0ee97b796',signal)
  ]);
  signal.throwIfAborted();
  const world=plant(mj,py,decode(src['sim/assets/elf3_flat.xml']),onstep);
  py.registerJsModule('elf_mj',world.api);
  const fs=py.FS,root='/elf3/';
  for(const name of ['sim','policy','eval']){
    fs.mkdirTree(root+name);
    fs.writeFile(root+name+'/__init__.py','');
  }
  for(const [path,data] of Object.entries(src)){
    fs.mkdirTree(root+path.slice(0,path.lastIndexOf('/')+1));
    fs.writeFile(root+path,data);
  }
  fs.writeFile(root+'mujoco.py',shim);
  py.runPython("import sys\nsys.path.insert(0, '/elf3')");
  return {world,py,src};
}
