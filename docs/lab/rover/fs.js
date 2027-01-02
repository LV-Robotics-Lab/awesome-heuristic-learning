// A private in-memory filesystem for the Go compile and link commands.
// A compiler worker has no access to the user's filesystem.
export function scratch(){
  const files=new Map(),opened=new Map(),dirs=new Set(['/','/tmp','/w','/go']);
  const text=new TextDecoder();
  let fd=3,log='';
  const constants={O_WRONLY:1,O_RDWR:2,O_CREAT:64,O_EXCL:128,O_TRUNC:512,O_APPEND:1024,O_DIRECTORY:65536};
  function resolve(...args){
    const parts=[];
    for(const path of ['/w',...args]){
      if(path.startsWith('/'))parts.length=0;
      for(const part of path.split('/')){
        if(part==='..')parts.pop();
        else if(part&&part!=='.')parts.push(part);
      }
    }
    return '/'+parts.join('/');
  }
  const fail=(cb,code='ENOENT')=>cb(Object.assign(Error(code),{code}));
  function put(path,bytes){
    files.set(resolve(path),{bytes,n:bytes.length});
  }
  function get(path){
    const f=files.get(resolve(path));
    if(!f)throw Error('Missing build product '+path);
    return f.bytes.subarray(0,f.n);
  }
  function stat(path,cb){
    const k=resolve(path),dir=dirs.has(k),f=files.get(k);
    if(!dir&&!f)return fail(cb);
    const size=f?.n||0;
    cb(null,{dev:1,ino:1,mode:dir?0o40755:0o100644,nlink:1,uid:1,gid:1,rdev:0,size,blksize:4096,
      blocks:Math.ceil(size/512),atimeMs:1000,mtimeMs:1000,ctimeMs:1000,isDirectory:()=>dir});
  }
  function writeSync(id,bytes){
    if(id<3){log+=text.decode(bytes);return bytes.length;}
    const d=opened.get(id);
    const f=d.f,start=d.cursor,end=start+bytes.length;
    if(end>f.bytes.length){
      const buf=new Uint8Array(Math.max(end,f.bytes.length*2,8192));
      buf.set(f.bytes);
      f.bytes=buf;
    }
    f.bytes.set(bytes,start);d.cursor=end;f.n=Math.max(f.n,end);
    return bytes.length;
  }
  const extensions={
    constants,stat,lstat:stat,writeSync,
    open(path,flags,mode,cb){
      const k=resolve(path);
      const created=flags&constants.O_CREAT,exists=files.has(k);
      if(!exists&&!created&&!dirs.has(k))return fail(cb);
      if(created&&exists&&(flags&constants.O_EXCL))return fail(cb,'EEXIST');
      if((!exists&&created)||(flags&constants.O_TRUNC))put(k,new Uint8Array());
      const f=files.get(k);opened.set(fd,{k,f,cursor:flags&constants.O_APPEND?f.n:0});
      cb(null,fd++);
    },
    readdir(path,cb){
      const prefix=resolve(path).replace(/\/$/,'')+'/';
      cb(null,[...files.keys()].filter(k=>k.startsWith(prefix)&&!k.slice(prefix.length).includes('/')).map(k=>k.slice(prefix.length)));
    },
    fstat(id,cb){const f=opened.get(id);if(!f)return fail(cb,'EBADF');stat(f.k,cb);},
    close(id,cb){opened.delete(id);cb(null);},
    mkdir(path,mode,cb){const k=resolve(path);if(dirs.has(k))return fail(cb,'EEXIST');dirs.add(k);cb(null);},
    rmdir(path,cb){dirs.delete(resolve(path));cb(null);},
    unlink(path,cb){if(!files.delete(resolve(path)))return fail(cb);cb(null);},
    rename(old,to,cb){const k=resolve(old);if(!files.has(k))return fail(cb);files.set(resolve(to),files.get(k));files.delete(k);cb(null);},
    read(id,buf,offset,n,pos,cb){
      const d=opened.get(id);if(!d?.f)return fail(cb,'EBADF');
      const start=pos??d.cursor,len=Math.min(n,Math.max(0,d.f.n-start));
      buf.set(d.f.bytes.subarray(start,start+len),offset);
      if(pos==null)d.cursor+=len;
      cb(null,len);
    },
    write(id,buf,offset,n,pos,cb){
      const d=opened.get(id);
      if(!d&&id>=3)return fail(cb,'EBADF');
      const old=d?.cursor;
      if(pos!=null&&d)d.cursor=pos;
      const wrote=writeSync(id,buf.subarray(offset,offset+n));
      if(pos!=null&&d)d.cursor=old;
      cb(null,wrote);
    },
    fsync(id,cb){cb(null);},
    ftruncate(id,size,cb){
      const d=opened.get(id);if(!d?.f)return fail(cb,'EBADF');
      const f=d.f;
      if(f.bytes.length<size){const tmp=new Uint8Array(size);tmp.set(f.bytes);f.bytes=tmp;}
      else if(f.n<size)f.bytes.fill(0,f.n,size);
      f.n=size;cb(null);
    }
  };
  globalThis.fs={...globalThis.fs,...extensions};
  globalThis.path={resolve};
  // wasm_exec brings its own process stub to the worker.
  globalThis.process.cwd=()=>'/w';
  return {put,get,output(){const out=log;log='';return out;}};
}
