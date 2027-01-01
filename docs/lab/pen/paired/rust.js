// The VM is constructed from the upstream Rust modules. Only the host is new.
// Read memory after each exported call in case the WebAssembly heap grew.
import {verified} from '../../upstream.js';
import {vm} from './vm.js';

const digest=(a,i)=>a.slice(i,i+2).map(v=>v.toString(16).padStart(8,'0')).join('');
function events(bytes){
  const frames=[],calls=[],order=[];
  for(const token of bytes){
    if(token===0){
      if(!frames.length)throw Error('Unbalanced VM probe');
      frames.pop();
    }else if(token>=128){
      order.push(token-128);
    }else{
      if(!vm.names[token])throw Error('Unknown VM probe');
      frames.push(vm.names[token]);
      calls.push(frames.join(' › '));
    }
  }
  if(frames.length)throw Error('A Noesis call did not return');
  return {calls,order};
}

export async function rust(signal,bytes,alternate,wide){
  const res=await fetch(new URL('./vm.bin?v='+vm.sha256.slice(0,12),import.meta.url),{signal});
  if(!res.ok)throw Error('Noesis HTTP '+res.status);
  const stream=res.body.pipeThrough(new DecompressionStream('gzip'));
  const buffer=await verified(await new Response(stream).arrayBuffer(),vm.sha256);
  const module=await WebAssembly.compile(buffer);
  if(WebAssembly.Module.imports(module).length)throw Error('Unexpected Noesis host functions');
  const e=new WebAssembly.Instance(module).exports, job=e.create();
  const field=(k,n,type=Uint8Array)=>new type(e.memory.buffer,e[k](job),n);
  const read=()=>Array.from(field('fields',24,Float64Array));
  const rows=()=>field('output',48*22,Float64Array).slice();
  const invoke=(name,...args)=>{
    const r=events(field('events',e[name](job,...args)));
    r.calls=[name,...r.calls.map(k=>name+' › '+k)];
    return r;
  };
  field('other',324).set(new Uint8Array(alternate));
  field('source',324).set(new Uint8Array(bytes));
  function* run(eye){
    const parsed=invoke('prepare');
    let a=read();
    if(a[0]!==22||a[1]!==8||a[5]!==176)throw Error('Not a drawing for this hand');
    yield {key:'parse',owner:'prepare',calls:parsed.calls,weights:Array.from(field('weights',176)),
      cols:a[0],count:a[1],bias:a[2],gain:a[3],tokens:a[4],params:a[5],canonical:a[6]};
    const packed=invoke('pack');
    a=read();
    yield {key:'pack',owner:'pack',calls:packed.calls,bytes:a[7]};
    const checked=invoke('compare',wide?1:0);
    yield {key:'patch',owner:'compare',calls:checked.calls,alternate:Array.from(field('alternate',176))};
    field('eye',6,Float64Array).set(eye);
    const bound=invoke('binding');
    yield {key:'bind',owner:'binding › vm::begin_pen',calls:bound.calls,phase:read()[8]};
    const result=invoke('generate');
    a=read();
    if(result.order.length!==48||a.slice(16).some(n=>n!==6)||a[9]>a[10])throw Error('VM accounting');
    yield {key:'emit',owner:'generate › vm::end_pen',calls:result.calls,commands:rows(),phase:a[8],order:result.order,
      fuel:a[9],bound:a[10],limit:a[11],topology:digest(a,12),behavior:digest(a,14),hits:a.slice(16)};
  }
  return {run,close:()=>e.release(job),direct(){e.direct(job);return rows()},binary:()=>field('binary',read()[7]).slice()};
}
