import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {original,verified} from '../upstream.js';
import {entered} from '../calls.js';

const repo='LinghaoChan/code2jepa',pin='fafabb14dea6f3e115ccf520ff78235f52577b4a';
export const source='https://github.com/'+repo+'/blob/'+pin+'/code2jepa.py';
export const digest='07a380b1d2962cd1d71981f16c9c22088e6b36819f3b35501c185fb4a6939d78';
const tracer='c2dd8a22a064960db0b736c6e7d97aac74ce1090997d4748e6b522ba6018f014';
const decode=data=>new TextDecoder('utf-8',{fatal:true}).decode(data);
const quiet=()=>{};
export async function python(){
  return loadPyodide({
    indexURL:new URL('../pybot/python/',import.meta.url).href,
    packageBaseUrl:new URL('../hlimage/wheels/',import.meta.url).href,
    stdout:quiet,stderr:quiet
  });
}
export async function adapter(file,hash,signal){
  const r=await fetch(new URL(file,import.meta.url),{signal});
  if(!r.ok)throw Error('Python adapter HTTP '+r.status);
  return decode(await verified(await r.arrayBuffer(),hash));
}

// Only import a byte-verified upstream release. The optional localhost copy
// is for offline use. No URL or filename can be supplied by query string.
export async function controller(signal=new AbortController().signal){
  const [py,bytes,bridge]=await Promise.all([
    python(),original({repo,sha:pin,path:'code2jepa.py',file:'code2jepa.py',digest,signal}),
    adapter('bridge.py',tracer,signal)
  ]);
  signal.throwIfAborted();
  if(bytes.byteLength!==3517)throw Error('Unexpected Code2JEPA length');
  py.FS.mkdirTree('/contact');
  py.FS.writeFile('/contact/code2jepa.py',new Uint8Array(bytes));
  globalThis.contact_enter=entered;
  py.runPython(bridge);
  const begin=py.globals.get('begin'),command=py.globals.get('command');
  return {raw:decode(bytes),source,
    begin:task=>JSON.parse(begin(task)),
    act:(obs,tick)=>JSON.parse(command(JSON.stringify(obs),tick)),
    destroy(){begin.destroy();command.destroy();delete globalThis.contact_enter}
  };
}
