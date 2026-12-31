// The author passes three contiguous float32 arrays across a ctypes boundary.
// Preserve that interface. The two WASM memories have distinct address spaces.
const routines={270:'batch',273:'worker',210:'compare_glyphs',21:'measure',
  47:'smooth',62:'warp',122:'Basis.fit',162:'align2'};
const kinds={213:'gaps',255:'fixed',92:'nearest',96:'smooth',192:'residual',207:'fit',
  258:'warpGeo',260:'warpFlow',263:'alignGeo',265:'alignTan',278:'channels68'};

export async function backend(py,bytes){
  let stack=[],log=[],marks=[],seen=false;
  const cm={
    stack(id){
      if(id>0){
        const name=routines[id];
        if(!name)throw Error('Unexpected C++ frame '+id);
        stack.push(name);
        const path=stack.join(' › ');
        if(log.at(-1)?.path===path)log.at(-1).n++;
        else log.push({path,n:1});
      }else if(stack.pop()!==routines[-id])throw Error('Mismatched C++ return');
    },
    mark(pos,lane,pass,u,v,c,n){
      const kind=kinds[pos];
      if(!kind||!stack.length)throw Error('Unexpected C++ probe '+pos);
      const floats=(ptr,size)=>new Float32Array(exports.memory.buffer,ptr,size).slice();
      const point={pos,kind,lane,pass,calls:log,owner:stack.join(' › '),
        number:c?Array.from(floats(c,n)):[]};
      if(u){
        point.u=floats(u,176);
        point.v=floats(v,176);
      }
      log=[];
      marks.push(point);
    }
  };
  const {instance:{exports}}=await WebAssembly.instantiate(bytes,{env:cm});
  exports._initialize();
  const heap=()=>py._module.HEAPU8;
  function run(q,g,out,n,m,k,threads){
    if(threads!==1||n!==1||m<1||m>20||k<1||k>20)throw Error('Invalid gallery dimensions');
    const buffer=new Uint8Array(exports.memory.buffer);
    const Q=exports.q(),G=exports.g(),R=exports.out();
    const unit=88*78*4;
    buffer.set(heap().subarray(q,q+m*unit),Q);
    buffer.set(heap().subarray(g,g+k*unit),G);
    const record=seen&&m===1&&k===1;
    stack=[];marks=[];log=[];
    exports.watch?.(Number(record));
    const code=exports.batch(Q,G,R,1,m,k,1);
    if(code!==0||stack.length)throw Error('C++ comparison failed');
    if(record&&exports.watch&&marks.at(-1)?.pos!==278)throw Error('Incomplete comparison');
    heap().set(buffer.subarray(R,R+m*k*68*4),out);
    return code;
  }
  return {
    run,
    enable(value){seen=value},
    read(pointer,size){return heap().slice(pointer,pointer+size)},
    drain(owner){
      const prefix=owner+' › ';
      const batch=marks;
      marks=[];
      for(const m of batch){
        m.owner=prefix+m.owner;
        for(const call of m.calls)call.path=prefix+call.path;
      }
      return batch;
    }
  };
}
