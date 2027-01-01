// Re-enter a suspended Dyno simulator at its original instruction. No JS
// controller is involved. The plain verification build only stops on sleep.
export function program(binary, arena, metadata, enter){
  const functions=metadata.functions, stack=[];
  let started=false,stop=null;
  const top={id:0,path:'',kids:{}};
  let current=top;
  function frame(id){
    if(id>0){
      if(!functions[id])throw Error('Unknown Dyno frame '+id);
      stack.push(current);
      current=current.kids[id]??={id,path:(current.path?current.path+' › ':'')+functions[id],kids:{}};
      if(enter)enter(current.path);
    }else{
      if(current.id!==-id)throw Error('Unbalanced Dyno frame');
      current=stack.pop();
    }
  }
  function pause(line,a,b,c){
    if(api.asyncify_get_state()===2){api.asyncify_stop_rewind();return}
    stop={line,a,b,c,path:current.path};
    api.asyncify_start_unwind(sp);
  }
  const wasi={};
  for(const slot of WebAssembly.Module.imports(binary)){
    if(slot.module==='wasi_snapshot_preview1')wasi[slot.name]=()=>{throw Error('Unexpected system call '+slot.name)};
  }
  wasi.fd_write=(fd,p,n)=>{
    const u=new Uint32Array(api.memory.buffer),bytes=new Uint8Array(u.buffer);
    let msg='';
    for(let i=p/4;i<p/4+n*2;i+=2)msg+=new TextDecoder().decode(bytes.subarray(u[i],u[i]+u[i+1]));
    throw Error(msg);
  };
  const api=new WebAssembly.Instance(binary,{
    dyno:{read:arena.read,motor:arena.motor,frame,pause},wasi_snapshot_preview1:wasi
  }).exports;
  api._initialize();
  const sp=api.stack();
  return ()=>{
    stop=null;
    if(started)api.asyncify_start_rewind(sp);
    started=true;
    api.play();
    if(!stop||api.asyncify_get_state()!==1)throw Error('Unexpected end of Dyno controller '+JSON.stringify(stop)+' state '+api.asyncify_get_state());
    api.asyncify_stop_unwind();
    return stop;
  };
}
