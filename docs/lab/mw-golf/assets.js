// Original 3.1.2 MJCF, meshes and textures. Authenticate each range and each
// decompressed member. Paths come exclusively from our pinned local manifest.
import {exact} from '../jepa2265/simulation.js';

const request=(url,signal,headers={})=>fetch(url,{
  headers,signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),
  credentials:'omit',referrerPolicy:'no-referrer'
});

async function unpack(fs,group,data){
  for(const [name,[start,size,bytes,sha]] of Object.entries(group.files)){
    const off=start-group.start;
    if(off<0||off+size>data.length)throw Error('Invalid ZIP range');
    const stream=new Blob([data.subarray(off,off+size)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    fs.writeFile('/mw/'+name,await exact(stream,bytes,sha));
  }
}
async function wheel(fs,meta,url,signal){
  for(const group of meta.groups){
    const {start,size,sha}=group;
    const reply=await request(url,signal,{Range:'bytes='+start+'-'+(start+size-1)});
    if(reply.status===200){
      const whole=await exact(reply.body,meta.bytes,meta.sha);
      for(const g of meta.groups)await unpack(fs,g,whole.subarray(g.start,g.start+g.size));
      return;
    }
    if(reply.status!==206)throw Error('Meta-World archive HTTP '+reply.status);
    await unpack(fs,group,await exact(reply.body,size,sha));
  }
}

async function release(fs,meta,signal){
  const root='https://raw.githubusercontent.com/Farama-Foundation/Metaworld/'+meta.revision+'/metaworld/assets/';
  for(const group of meta.groups){
    for(const [name,[,,bytes,sha]] of Object.entries(group.files)){
      const path='/mw/'+name;
      if(fs.analyzePath(path).exists)continue;
      const reply=await request(root+name,signal);
      if(!reply.ok)throw Error('Meta-World release HTTP '+reply.status);
      fs.writeFile(path,await exact(reply.body,bytes,sha));
    }
  }
}

export async function compile(engine,cfg,meta,signal,local=false){
  const fs=engine.FS,dirs=new Set(['/mw']),files=[];
  for(const group of meta.groups)for(const name of Object.keys(group.files)){
    const path='/mw/'+name;
    files.push(path);
    let folder='/mw';
    for(const part of name.split('/').slice(0,-1)){
      folder+='/'+part;dirs.add(folder);
    }
  }
  for(const dir of dirs)fs.mkdir(dir);
  try{
    if(local){
      if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))throw Error('Loopback only');
      await wheel(fs,meta,new URL('./metaworld.whl',import.meta.url),signal);
    }else{
      try{await wheel(fs,meta,meta.url,signal)}
      catch(failure){
        signal.throwIfAborted();
        try{await release(fs,meta,signal)}
        catch(other){throw Error('Meta-World 3.1.2 · '+failure.message+' / '+other.message)}
      }
    }
    signal.throwIfAborted();
    return engine.load('/mw/'+cfg.xml);
  }finally{
    for(const path of files)if(fs.analyzePath(path).exists)fs.unlink(path);
    for(const dir of [...dirs].reverse())fs.rmdir(dir);
  }
}
