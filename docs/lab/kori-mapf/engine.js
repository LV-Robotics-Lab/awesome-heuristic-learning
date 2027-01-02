export const methods=['risk','s_repair','volume'];

export function scenarios(text){
  const lines=text.trimEnd().split('\n'),cases={};
  let k=0;
  while(k<lines.length){
    const [name,w,h,count]=lines[k++].split(' ');
    const rows=lines.slice(k,k+=+h);
    for(let j=0;j<+count;j++){
      const header=lines[k++], [,id,n]=header.split(' ');
      const tasks=lines.slice(k,k+=+n);
      cases[n]={name,w:+w,h:+h,id:+id,n:+n,rows,pairs:tasks.map(r=>r.split(' ').map(Number)),
        input:[name+' '+w+' '+h+' 1',...rows,header,...tasks,'\0'].join('\n')};
    }
  }
  return cases;
}

export async function solver(bytes){
  // All job input/output uses memory. The C++ runtime has no files or environment.
  const bad=()=>8;
  const {instance:{exports:x}}=await WebAssembly.instantiate(bytes,{wasi_snapshot_preview1:{
    environ_get:()=>0,environ_sizes_get:(n,p)=>{
      const view=new DataView(x.memory.buffer);
      view.setUint32(n,0,true);view.setUint32(p,0,true);return 0;
    },
    fd_close:bad,fd_fdstat_get:bad,fd_prestat_get:bad,fd_prestat_dir_name:bad,fd_read:bad,fd_seek:bad,
    fd_write:bad,poll_oneoff:bad,proc_exit:code=>{throw Error('WASI exit '+code)}
  }});
  x._initialize();
  return (scene,method)=>{
    const data=new TextEncoder().encode(scene.input);
    if(data.length>65536||!methods.includes(method))throw Error('Invalid job');
    new Uint8Array(x.memory.buffer,x.buffer(),65536).set(data);
    const offset=x.dispatch(methods.indexOf(method));
    // Each attempt begins with -1, each reservation ends with -2. -3 precedes the job totals.
    const log=new Int32Array(x.memory.buffer,offset,x.size()),passes=[];
    let k=0;
    while(log[k]===-1){
      k++;
      const attempt=log[k++],budget=log[k++],risk=log[k++],n=log[k++],order=[],jobs=[];
      for(let j=0;j<n;j++)order.push({id:log[k++],distance:log[k++],risk:log[k++]});
      for(const info of order){
        const id=log[k++],pops=log[k++],calls=log[k++],delays=log[k++],swaps=log[k++],length=log[k++];
        if(id!==info.id||length<0)throw Error('Order mismatch');
        const route=log.slice(k,k+=length);
        jobs.push({...info,pops,calls,delays,swaps,route});
        if(!length)break;
        if(log[k++]!==-2)throw Error('Missing reservation');
      }
      passes.push({attempt,budget,risk,order,jobs});
    }
    if(log[k++]!==-3||k+8!==log.length)throw Error('Missing totals');
    const [first,firstExp,win,attempts,expanded,plans,cost,makespan]=log.slice(k);
    if(!win||attempts>4||expanded>240000)throw Error('No solution in budget');
    const paths=Array(scene.n);
    passes.at(-1).jobs.forEach(job=>paths[job.id]=job.route);
    return {method,passes,paths,first,firstExp,win,attempts,expanded,plans,cost,makespan};
  };
}
