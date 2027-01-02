// Run the official Go compiler in an isolated worker. Only the toolchain
// and our instrumentation ship with the site. Inputs are hash-checked first.
import './go/wasm_exec.js';
import {scratch} from './fs.js';
const encoder=new TextEncoder(),decoder=new TextDecoder();
const project='muse-rover-heuristic';
export async function launch(module,args,io){
  const host=new Go();
  let code=-1;
  host.argv=args;
  host.env={GOOS:'js',GOARCH:'wasm',GOROOT:'/go',TMPDIR:'/tmp',HOME:'/w',GOMAXPROCS:'1',LANG:'C',GOTOOLCHAIN:'local'};
  host.exit=n=>code=n;
  const bytes=module instanceof WebAssembly.Module?module:await WebAssembly.compile(module);
  const machine=await WebAssembly.instantiate(bytes,host.importObject);
  try{await host.run(machine);}finally{
    // Each process has exited, but the compiler can leave a runtime wake-up pending.
    for(const t of host._scheduledTimeouts.values())clearTimeout(t);
    host._scheduledTimeouts.clear();
  }
  const messages=io.output();
  if(code!==0)throw new Error(args[0]+' exited '+code+' '+messages.slice(0,900));
  return messages;
}

export async function build({compile,link,stdlib},source,onStep=()=>{}){
  const io=scratch(),cfg=[];
  const put=(path,data)=>io.put(path,typeof data==='string'?encoder.encode(data):data);
  const view=new DataView(stdlib.buffer,stdlib.byteOffset,stdlib.length);
  const n=view.getUint32(0,true);
  const table=JSON.parse(decoder.decode(stdlib.subarray(4,4+n)));
  for(const [name,[start,length]] of Object.entries(table)){
    const path='/w/go'+cfg.length+'.a';
    put(path,stdlib.subarray(4+n+start,4+n+start+length));
    cfg.push('packagefile '+name+'='+path);
  }
  const writeCfg=()=>put('/w/importcfg',cfg.join('\n')+'\n');
  onStep('compiler');
  const compiler=await WebAssembly.compile(compile);
  for(const unit of ['policy','sim','main']){
    onStep(unit);
    const pkg=unit==='main'?'main':project+'/'+unit;
    const sources=Object.entries(source).filter(([key])=>key.startsWith(unit+'/'));
    const names=sources.map(([key,text])=>{
      const file=key.split('/').at(-1);put(file,text);return file;
    });
    writeCfg();
    const out='/w/'+unit+'.a';
    await launch(compiler,['compile','-p',pkg,'-c','1','-dwarf=false','-pack','-o',out,'-importcfg','/w/importcfg',...names],io);
    cfg.push('packagefile '+pkg+'='+out);
  }
  onStep('link');
  writeCfg();
  await launch(link,['link','-s','-w','-importcfg','/w/importcfg','-o','/w/flight.wasm','/w/main.a'],io);
  return io.get('/w/flight.wasm').slice();
}
