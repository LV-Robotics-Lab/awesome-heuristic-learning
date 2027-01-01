// Optional compatibility decoder for verified Trial 14 JPEGs only.
export async function decoder(bytes){
  const mod=await WebAssembly.compile(bytes);
  const wasi={};
  for(const i of WebAssembly.Module.imports(mod)){
    if(i.module!=='wasi_snapshot_preview1'||i.kind!=='function')throw Error('Unexpected decoder import');
    wasi[i.name]=()=>{throw Error('JPEG requested '+i.name)};
  }
  wasi.environ_sizes_get=(count,size)=>{
    const view=new DataView(w.memory.buffer);
    view.setUint32(count,0,true);view.setUint32(size,0,true);return 0;
  };
  wasi.environ_get=()=>0;
  const w=(await WebAssembly.instantiate(mod,{wasi_snapshot_preview1:wasi})).exports;
  w._initialize();
  return (src,wid,hei,dst)=>{
    const raw=src.getBuffer('u8'),out=dst.getBuffer('u8');
    try{
      const n=raw.data.length,ptr=w.source(n);
      if(!ptr||out.data.length!==wid*hei*3)throw Error('Unexpected JPEG dimensions');
      new Uint8Array(w.memory.buffer,ptr,n).set(raw.data);
      const rgb=w.decode(n,wid,hei);
      if(!rgb)throw Error('JPEG rejected');
      out.data.set(new Uint8Array(w.memory.buffer,rgb,out.data.length));
    }finally{raw.release();out.release()}
  };
}
