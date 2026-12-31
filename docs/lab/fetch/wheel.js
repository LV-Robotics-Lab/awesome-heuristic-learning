// The official Gymnasium Robotics wheel stays upstream. Read only three
// SHA-pinned ZIP ranges. No archive paths or remote code are interpreted.
import {exact} from '../jepa2265/simulation.js';

const root=rev=>'https://raw.githubusercontent.com/Farama-Foundation/Gymnasium-Robotics/'+rev+'/gymnasium_robotics/envs/assets/';
const request=(url,signal,headers={})=>fetch(url,{headers,signal:AbortSignal.any([signal,AbortSignal.timeout(16000)]),
  credentials:'omit',referrerPolicy:'no-referrer'});

async function install(mj,group,bytes){
  for(const [path,[offset,packed,size,sha]] of Object.entries(group.files)){
    const start=offset-group.start;
    if(start<0||start+packed>bytes.length)throw Error('Invalid model member extent');
    const stream=new Blob([bytes.subarray(start,start+packed)]).stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    const raw=await exact(stream,size,sha);
    mj.FS.writeFile('/'+path,raw);
  }
}

async function fromWheel(mj,meta,url,signal){
  for(const group of meta.groups){
    const {start,size,sha}=group;
    const reply=await request(url,signal,{Range:'bytes='+start+'-'+(start+size-1)});
    if(reply.status===200){
      // Some caching proxies ignore Range. Authenticate the entire archive.
      const bytes=await exact(reply.body,meta.bytes,meta.sha);
      for(const g of meta.groups)await install(mj,g,bytes.subarray(g.start,g.start+g.size));
      return;
    }
    if(reply.status!==206)throw Error('Wheel HTTP '+reply.status);
    await install(mj,group,await exact(reply.body,size,sha));
  }
}

async function fromRelease(mj,meta,signal){
  for(const group of meta.groups){
    for(const [path,[,,size,sha]] of Object.entries(group.files)){
      const reply=await request(root(meta.revision)+path,signal);
      if(!reply.ok)throw Error('Model HTTP '+reply.status);
      mj.FS.writeFile('/'+path,await exact(reply.body,size,sha));
    }
  }
}

export async function loadAssets(mj,meta,family,signal,local,compile){
  if(!['hand','fetch'].includes(family))throw Error('Unknown gym scene');
  const fs=mj.FS;
  const directories=['/'+family,'/stls','/stls/'+family,'/textures'];
  for(const name of directories)fs.mkdir(name);
  try{
    if(local){
      if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))
        throw Error('Local wheel mode requires a loopback server');
      await fromWheel(mj,meta,new URL('./gym.whl',import.meta.url),signal);
    }else{
      try{await fromWheel(mj,meta,meta.url,signal)}
      catch(error){
        signal.throwIfAborted();
        try{await fromRelease(mj,meta,signal)}
        catch(next){
          throw Error('Could not load the pinned robot models. '+error.message+' / '+next.message);
        }
      }
    }
    return compile();
  }finally{
    for(const group of meta.groups)for(const filename of Object.keys(group.files)){
      const path='/'+filename;
      if(fs.analyzePath(path).exists)fs.unlink(path);
    }
    for(const name of directories.reverse())fs.rmdir(name);
  }
}
