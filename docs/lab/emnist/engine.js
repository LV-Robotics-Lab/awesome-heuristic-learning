import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';

const mirror='https://api.fxtwitter.com/Qsing0/status/2138372049890685343';
const postSHA='feb0b4281ce5c1924a951df2ebecc9df2c9cab894470a0e1a7dba2833e1a5898';
export async function source(signal){
  let body;
  try{
    const r=await fetch(mirror,{credentials:'omit',referrerPolicy:'no-referrer',
      signal:AbortSignal.any([signal,AbortSignal.timeout(6800)])});
    if(!r.ok||Number(r.headers.get('content-length'))>65536)return '';
    body=(await r.json()).tweet?.text;
  }catch{signal.throwIfAborted();return ''}
  if(typeof body!=='string'||!body.includes('#coding:850'))return '';
  // X transports Unicode. Authenticate the whole decoded program, even
  // whitespace, before parsing. We never execute post text outside this pin.
  const text=body.slice(body.indexOf('#coding:850'));
  await verified(new TextEncoder().encode(text),postSHA);
  return text;
}

async function local(name,signal){
  const r=await fetch(new URL(name,import.meta.url),{signal});
  if(!r.ok)throw Error(name+' · HTTP '+r.status);
  return r.text();
}
export async function install(signal){
  const [py,posted,expanded,codes,tracer]=await Promise.all([
    runtime(),source(signal),...['expanded.py','codes.json','trace.py'].map(name=>local(name,signal))
  ]);
  signal.throwIfAborted();
  py.globals.set('posted',posted);
  py.globals.set('expanded',expanded);
  py.globals.set('data_codes',codes);
  py.runPython(tracer,{filename:'trace.py'});
  py.runPython('current = install(posted, expanded, data_codes)');
  const raw=posted||null;
  return {py,info:{raw,expanded,key:String.fromCodePoint(...JSON.parse(codes))}};
}

export async function init(signal){
  const {py,info}=await install(signal);
  const start=py.globals.get('browser_input');
  function* run({pixels}){
    if(!(pixels instanceof Uint8Array)||pixels.length!==784||!pixels.some(Boolean))
      throw Error('Expected a 28 × 28 letter');
    const iterator=start(pixels);
    let state={};
    try{
      for(;;){
        const packet=iterator.next();
        if(packet.done)return;
        state={...state,...JSON.parse(packet.value)};
        yield state;
        if(state.last)return;
      }
    }finally{iterator.destroy()}
  }
  return {info,run};
}
