export async function calipers(bytes){
  const obj=await WebAssembly.instantiate(bytes,{});
  const w=obj.instance.exports;
  w._initialize();
  return (src,dst)=>{
    const xx=src.getBuffer('f32'),yy=dst.getBuffer('f32');
    try{
      const n=xx.data.length/2;
      if(!Number.isInteger(n)||n>8192||yy.data.length!==5)throw Error('Unexpected convex hull dimensions');
      new Float32Array(w.memory.buffer,w.load(),2*n).set(xx.data);
      const result=new Float32Array(w.memory.buffer,w.run(n),5);
      yy.data.set(result);
    }finally{xx.release();yy.release()}
  };
}
