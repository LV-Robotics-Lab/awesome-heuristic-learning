// One G1 body library instance per worker. Wasm and NumPy own separate memories.
// Pass Pyodide contiguous byte views through a reusable, aligned scratch arena.
const outs={
  g1_jac:6,g1_geometric:7,g1_state:5,g1_integrate:3,g1_diff:2,g1_roll:13,
  g1_contacts:6,g1_momentum:3,g1_share:5,g1_limbs:3
};
export function bind(lib){
  const capacity=4*1024*1024;
  const block=lib.malloc(capacity+64);
  if(!block)throw Error('No G1 arena');
  return function invoke(name,...params){
    const write=outs[name]??Infinity;
    if(!/^g1_[a-z_]+$/.test(name)||typeof lib[name]!=='function')throw Error('Unknown G1 export');
    const buffers=[];
    let ptr=(block+63)&-64;
    try{
      const args=params.map((a,i)=>{
        if(a==null)return 0;
        if(typeof a==='number')return a;
        const buf=a.getBuffer('u8');
        const pos=ptr;
        buffers.push({pos,buf,i});
        if(!buf.c_contiguous)throw Error('Non-contiguous '+name+' input');
        ptr+=(buf.data.byteLength+63)&-64;
        if(ptr>block+capacity)throw Error('G1 arena overflow');
        if(i<write)new Uint8Array(lib.memory.buffer,pos,buf.data.byteLength).set(buf.data);
        return pos;
      });
      // The C API splits one contiguous vector at NV.
      if(name==='g1_momentum')args[4]=args[3]+8*35;
      const result=lib[name](...args);
      for(const {pos,buf,i} of buffers){
        if(i>=write)buf.data.set(new Uint8Array(lib.memory.buffer,pos,buf.data.byteLength));
      }
      return result;
    }finally{
      for(const {buf} of buffers)buf.release();
    }
  };
}
