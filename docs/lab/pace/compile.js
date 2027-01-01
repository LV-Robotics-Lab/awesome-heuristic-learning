// Optional builder, isolated from the physics worker. The tools and source are fetched only for Pace17.
import {library,decode,moduleFrom,inflate} from './load.js';

function contents(bytes) {
  const files=new Map();
  for(let i=0; i+512<=bytes.length;){
    const read=(offset,len)=>decode(bytes.subarray(i+offset,i+offset+len)).split('\0')[0];
    const name=read(0,100);if(!name)break;
    const size=Number.parseInt(read(124,12),8)||0;
    i+=512;
    if(name.startsWith('package/dist/')&&!name.endsWith('.pch'))
      files.set(name.slice(13),bytes.subarray(i,i+size));
    i+=512*Math.ceil(size/512);
  }
  return files;
}

async function build(lib,constants) {
  const note=(stage,n=0)=>postMessage({stage,n});
  note('source');
  const paths=Object.keys(lib.pins.files).filter(s=>s.startsWith('pace17/')&&s.endsWith('.h'));
  const files=await lib.texts([...paths,'tiles.h','web/mujoco/mujoco.h','web/port.cpp']);
  files['web/mujoco/const.h']=constants;
  const file=files['web/port.cpp'].replace('../pace24/walk.h','../pace17/walk.h');
  delete files['web/port.cpp'];
  note('compiler');
  let prev=-1;
  const bundle=await lib.get('bcc.tgz',n=>{
    if(n>>19!==prev){prev=n>>19;note('compiler',n)}
  });
  note('compile');
  const dist=contents(await inflate(bundle));
  // BrowserCC's three modules normally fetch beside themselves. Bind the exact bytes of
  // each executable and the sysroot from one verified registry tarball instead.
  for(const k of ['clang','lld']){
    const module=await moduleFrom(dist.get(k+'.js'));
    globalThis[k+'Tool']=options=>module.default({...options,locateFile:name=>name,wasmBinary:dist.get(k+'.wasm')});
  }
  globalThis.sysrootData=dist.get('sysroot.tar');
  const original=decode(dist.get('index.js'));
  const driver=original.replace('import Clang from "./clang.js";','const Clang=globalThis.clangTool;')
    .replace('import LLD from "./lld.js";','const LLD=globalThis.lldTool;')
    .replace('await (await fetch(new URL("sysroot.tar", import.meta.url).href)).arrayBuffer()','globalThis.sysrootData')
    .replace('module: await WebAssembly.compile(output)','module: output');
  const {compile}=await moduleFrom(driver);
  // Same C++ options and exports as the upstream port. Only the walk.h include selects Pace17.
  const flags=['-Iweb','-std=c++17','-Wl,--allow-undefined',
    '-Wl,--export=init,--export=observation,--export=centres,--export=patches,--export=step,--export=trace,--export=execution',
    '-Wl,-z,stack-size=1048576','-Wl,--strip-all','-mexec-model=reactor','-O3','-ffp-contract=off',
    '-fno-exceptions','-fno-rtti','-fno-strict-aliasing'];
  // The driver asks for web/port.cpp before making its filesystem.
  // Use an equivalent path in / and -Iweb to resolve the quoted relative include.
  const result=await compile({fileName:'demo.cpp',source:file.replace('../pace17/walk.h','pace17/walk.h'),flags,extraFiles:files});
  if(!result.module)throw Error(result.compileOutput);
  if(!(result.module instanceof Uint8Array)||!WebAssembly.validate(result.module))throw Error('Invalid local build');
  return result.module;
}

onmessage=async ({data})=>{
  try{
    const binary=await build(await library(),data.constants);
    postMessage({binary},[binary.buffer]);
  }catch(error){postMessage({error:String(error.message),stack:String(error.stack)})}
};
