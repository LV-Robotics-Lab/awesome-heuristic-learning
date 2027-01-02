import {runtime} from '../jepa2265/source.js';
import {sources} from './source.js';
import {compiler,compile} from '../vendor/wasm-clang/compile.js';
import {bind} from './ffi.js';

export async function init(signal,report=()=>{}){
  const src=sources(signal);
  const compileBody=async()=>{
    const [files,bins]=await Promise.all([src,compiler(signal)]);
    report('compile');
    const body=await compile(bins,files['g1body.c'].bytes,report);
    const {instance}=await WebAssembly.instantiate(body);
    return instance.exports;
  };
  const [py,lib,files]=await Promise.all([runtime(['numpy','scipy']),compileBody(),src]);
  report('python');
  py.FS.mkdir('/work');
  py.FS.mkdir('/work/g1_tracker');
  py.FS.mkdir('/work/scripts');
  const data={};
  for(const [name,f] of Object.entries(files)){
    py.FS.writeFile('/work/'+f.path,f.bytes);
    if(name.endsWith('npz'))continue;
    data[name]={text:new TextDecoder('utf-8',{fatal:true}).decode(f.bytes),link:f.url};
  }
  py.registerJsModule('g1_c',{invoke:bind(lib)});
  py.runPython(`import sys, ctypes as ct
sys.path.insert(0,'/work')
from g1_c import invoke
import g1_tracker.g1body as model

# Replace the OS dynamic loader and pointer transport only.
class Native:
    def __getattr__(self,name):
        def f(*args):
            return invoke(name, *(x.value if isinstance(x,(ct.c_void_p,ct.c_double)) else x for x in args))
        return f
model._lib = Native
model._d = lambda x: x
__file__ = '/work/scripts/example.py'
example_text = open(__file__).read()
`);
  return {py,files:data};
}
