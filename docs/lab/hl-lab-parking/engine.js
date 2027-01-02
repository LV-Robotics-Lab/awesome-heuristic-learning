import create from './chrono.mjs';
import {runtime} from '../jepa2265/source.js';
import {fixed,exact} from '../jepa2265/simulation.js';
import {data} from './hashes.js';
import {validate} from './archive.js';

export async function build(bytes){
  const [py,code,engine]=await Promise.all([
    runtime([]),fixed(new URL('./bridge.py',import.meta.url),data.shim),
    fetch(new URL('./solver.bin',import.meta.url)).then(r=>exact(r.body.pipeThrough(new DecompressionStream('gzip')),...data.wasm))
  ]);
  const a=await create({wasmBinary:engine});
  const read=(fn,n)=>()=>{
    const ptr=fn()/8;
    return a.HEAPF64.slice(ptr,ptr+n);
  };
  self.park={init:a._init,mirror:a._mirror,blocker:a._blocker,command:a._command,advance:a._advance,
    change:a._change,speed:a._speed,pose:read(a._pose,3),state:read(a._state,5),velocity:read(a._velocity,2),bodies:read(a._bodies,51)};
  py.FS.writeFile('/session.zip',await validate(bytes));
  py.runPython(code);
  py.FS.unlink('/session.zip');
  const initialize=py.globals.get('initialize'),advance=py.globals.get('advance');
  const files=JSON.parse(py.runPython('json.dumps(source)'));
  return {files,reset:c=>JSON.parse(initialize(JSON.stringify(c))),next:()=>JSON.parse(advance())};
}
