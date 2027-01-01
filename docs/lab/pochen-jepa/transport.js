// Every pause is raised by the running Rust module. The benchmark, noise,
// spectator and scoring code have no access to the Rust memory via imports.
// Only a camera reply copies observation bytes into the program.
import {functions} from './probes.js';

export function controller(module,{probes=true,onEntry}={}){
  const stack=[],invocations=new Uint32Array(780);
  let pending,reply,scan,waiting=-1,phase=0;
  const api={
    enter(line){
      if(!functions[line])throw Error('Unknown Rust function');
      stack.push(line);
      invocations[line]++;
      if(onEntry)onEntry(stack);
    },
    leave(line){
      if(stack.pop()!==line)throw Error('Unbalanced Rust stack');
    },
    pause(line,code,addr,n){
      if(code<0&&!probes)return;
      if(w.asyncify_get_state()===2){
        w.asyncify_stop_rewind();
        return;
      }
      if(pending||reply||code>4||n>14)throw Error('Invalid suspension');
      const values=new Float64Array(w.memory.buffer,addr,n).slice();
      pending={line,code,values,scan};
      scan=null;
      w.asyncify_start_unwind(space);
    },
    rgb(ptr){
      if(!reply)return 0;
      if(!ptr)return reply.length;
      const out=new Uint8Array(w.memory.buffer,ptr,reply.length);
      out.set(reply);
      reply=null;
      return out.length;
    },
    scanned(y0,y1,x0,x1,addr){
      if(!probes)return;
      const mask=new Uint8Array(w.memory.buffer,addr,320*240).slice();
      let count=0;
      for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(mask[y*320+x])count++;
      scan={x0,x1,y0,y1,mask,count};
    }
  };
  const w=new WebAssembly.Instance(module,{env:api}).exports;
  const space=w.continuation(),counts=w.counts();
  new Uint32Array(w.memory.buffer,space,2).set([space+8,space+8+262144]);
  function resume(image=null){
    if(phase===2)throw Error('Program already returned');
    if(waiting>=0&&waiting<=2){
      if(!(image instanceof Uint8Array)||image.length!==230400)throw Error('Expected a camera frame');
      reply=image;
    }else if(image)throw Error('Unsolicited observation');
    if(phase)w.asyncify_start_rewind(space);
    pending=null;
    w.run();
    if(!pending){
      if(stack.length||w.asyncify_get_state()!==0)throw Error('Incomplete unwind');
      phase=2;
      return {line:null,code:4,values:[],stack:[]};
    }
    if(w.asyncify_get_state()!==1)throw Error('Invalid unwind state');
    w.asyncify_stop_unwind();
    phase=1;
    waiting=pending.code;
    pending.stack=stack.slice();
    return pending;
  }
  function calls(){
    const [wrap,project,classify]=new Uint32Array(w.memory.buffer,counts,3);
    const result=Object.fromEntries(Object.keys(functions).map(n=>[n,invocations[n]]));
    return Object.assign(result,{85:wrap,99:project,143:classify});
  }
  return {resume,calls};
}
