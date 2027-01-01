// MuJoCo 3.3.2 ABI for the 169 compiled arena layouts in the pinned release.
// Each model consists of deduplicated 128-byte blocks.
function model(arena,n,m){
  const view=new DataView(arena);
  if(view.getUint32(0,true)!==1380141874)throw Error('Unexpected CARD arena');
  const slot=8+8*(13*(n-4)+m-4);
  const size=view.getUint32(slot,true),first=view.getUint32(slot+4,true);
  const directory=8+169*8;
  const payload=directory+2*view.getUint32(4,true);
  const result=new Uint8Array(size);
  for(let start=0;start<size;start+=128){
    const block=view.getUint16(directory+2*(first+start/128),true);
    result.set(new Uint8Array(arena,payload+128*block,Math.min(128,size-start)),start);
  }
  return result;
}
export function world({engine,arena}){
  const stop=()=>{throw Error('Rocket physics halted')},zero=()=>0;
  const imports={a:stop,b:()=>performance.now(),c:zero,d:()=>52,e:()=>70,
    f:()=>52,g:()=>52,h:zero,i:zero,j:Date.now,k:stop,l:zero,m:zero,n:stop,o:stop,p:zero,q:zero};
  const api=new WebAssembly.Instance(engine,{a:imports}).exports;
  api.s();
  if(api.F()!==332)throw Error('MuJoCo version mismatch');
  let id=0,fields;
  function close(){
    if(id)api.w(id);
    id=0;
  }
  function create(n,m){
    close();
    const pack=model(arena,n,m),ptr=api.u(pack.length);
    if(!ptr)throw Error('Cannot allocate arena');
    new Uint8Array(api.r.buffer,ptr,pack.length).set(pack);
    id=api.v(ptr,pack.length);
    api.t(ptr);
    if(!id)throw Error('Cannot open rocket simulation');
    const b=api.r.buffer,pointers=new Uint32Array(b,id,25);
    if(pointers[0]!==7*n||pointers[2]!==n+m+1||pointers[6]!==4*n)throw Error('Inconsistent arena dimensions');
    const data=(i,length)=>new Float64Array(b,pointers[i],length);
    fields={n,m,q:data(11,7*n),v:data(12,6*n),ctrl:data(16,4*n),
      bodies:data(7,3*(m+n+1)),clock:data(23,1)};
  }
  function reset({rockets,pads}){
    const n=rockets.length,m=pads.length;
    if(!id||fields.n!==n||fields.m!==m)create(n,m);
    api.z(id);
    pads.forEach(([x,y,z],i)=>fields.bodies.set([x,y,z-.09],3*(i+1)));
    rockets.forEach(({pose,velocity},i)=>{
      fields.q.set(pose,7*i);
      fields.v.set(velocity,6*i);
    });
    api.x(id);
    return fields;
  }
  function advance(){
    api.y(id);
  }
  function readContacts(contact){
    const m=fields.m;
    contact.fill(-1);
    const count=api.B(id);
    for(let i=count-1;i>=0;i--){
      const item=api.C(id,i),a=item>>>16,b=item&65535;
      const surface=Math.min(a,b),body=Math.max(a,b);
      if(surface>m||body<=m)continue;
      const rocket=Math.floor((body-m-1)/5);
      if(contact[rocket]!==-2)contact[rocket]=surface===0?-2:surface-1;
    }
    return count;
  }
  return {reset,advance,readContacts,close};
}
