// A course contains an initial pose and one static centreline. Recreate the
// binary inputs to the upstream engine, including every bit of the road grid.
export const width=263, chunk=256;
export async function unzip(raw){
  const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
export const hex=data=>Array.from(new Uint8Array(data),x=>x.toString(16).padStart(2,'0')).join('');
export async function fingerprint(data){
  return hex(await crypto.subtle.digest('SHA-256',data));
}
export function unpack(base,raw){
  const n=base.length, head=195*8, tail=18*8, rows=10401, cols=5;
  const world=base.map((value,i)=>value^raw[i]);
  const setup=new Uint8Array(head+rows*cols*8+tail);
  if(raw.length!==n+setup.length)throw Error('Course size');
  setup.set(raw.subarray(n,n+head));
  setup.set(raw.subarray(n+head,n+head+tail),setup.length-tail);
  const grid=new BigUint64Array(setup.buffer,head,rows*cols);
  const bits=new Uint8Array(8), asU64=new BigUint64Array(bits.buffer);
  for(let col=0;col<cols;col++){
    const start=n+head+tail+col*8*rows;
    let d2=0n,d=0n,x=0n;
    for(let j=0;j<rows;j++){
      for(let k=0;k<8;k++)bits[k]=raw[start+rows*k+j];
      d2+=asU64[0]; d+=d2; x+=d;
      grid[cols*j+col]=x; // Store the low 64 bits after the three prefix sums.
    }
  }
  return {world,setup};
}
export function instance(module,world){
  const imports={};
  for(const {module:name,name:fn} of WebAssembly.Module.imports(module)){
    const api=imports[name]??={};
    api[fn]=fn==='mjp_pluginCount'?()=>0:()=>{throw Error(fn)};
  }
  const e=new WebAssembly.Instance(module,imports).exports;
  e._initialize();
  if(e.stride()!==width)throw Error('Control trace format');
  new Uint8Array(e.memory.buffer,e.scene(),world.length).set(world);
  return e;
}
export function start(engine,world,setup,pair){
  new Uint8Array(engine.memory.buffer,engine.seed(),setup.length).set(setup);
  engine.pairTrial(pair?1:0);
  if(!engine.begin(world.length))throw Error('MuJoCo 4.2.0 · G1');
}
export function advance(e){
  const from=e.count(), n=e.advance(chunk), end=e.count();
  const rows=new Float32Array(e.memory.buffer,e.records(),width*n);
  const proof=new Uint8Array(e.memory.buffer,e.proof(),(end-from)*50*8);
  return {rows,proof,end,state:e.state()};
}
