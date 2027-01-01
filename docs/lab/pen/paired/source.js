import {verified,original} from '../../upstream.js';
import {runtime} from '../../jepa2265/source.js';
import {drops,validationHash,targetCodes} from '../inputs.js?v=dex';
import {wideCodes} from '../thick.js';
import {inputs} from './inputs.js';
import {repo} from './options.js';

const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);

async function local(path,sha,signal,compressed=false){
  const response=await fetch(new URL(path+'?v='+sha.slice(0,12),import.meta.url),{signal});
  if(!response.ok)throw Error(path+' HTTP '+response.status);
  const r=compressed?new Response(response.body.pipeThrough(new DecompressionStream('gzip'))):response;
  return verified(await r.arrayBuffer(),sha);
}

function fromFile(cfg,signal,error){
  // The page can supply a local copy after both remote endpoints failed.
  // Only the public 365-byte file with the expected digest is accepted.
  if(typeof BroadcastChannel==='undefined')throw error;
  return new Promise((resolve,reject)=>{
    const digest=inputs.weng[cfg.file],channel=new BroadcastChannel('pen-paired-'+digest);
    const close=()=>{clearTimeout(timer);channel.close();signal.removeEventListener('abort',cancel)};
    const cancel=()=>{close();reject(error)};
    const timer=setTimeout(cancel,600000);
    signal.addEventListener('abort',cancel,{once:true});
    channel.onmessage=async ev=>{
      if(ev.data?.source?.byteLength!==365)return;
      try{const b=await verified(ev.data.source,digest);close();resolve(b)}catch{}
    };
    channel.postMessage({need:cfg.file});
  });
}

async function pythonSource(cfg,signal){
  const sha=cfg.sha,path='unitree/'+cfg.file,digest=inputs.weng[cfg.file];
  try{return await original({repo,sha,path,file:cfg.file+'.txt',digest,signal,timeout:5000})}
  catch(error){
    signal.throwIfAborted();
    const ctrl=new AbortController(),stop=()=>ctrl.abort(),timer=setTimeout(stop,6000);
    signal.addEventListener('abort',stop,{once:true});
    try{
      const url='https://api.github.com/repos/'+repo+'/contents/'+path+'?ref='+sha;
      const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal,
        headers:{Accept:'application/vnd.github.raw+json'}});
      if(!r.ok)throw error;
      return await verified(await r.arrayBuffer(),digest);
    }catch(e){signal.throwIfAborted();return fromFile(cfg,signal,e)}
    finally{clearTimeout(timer);signal.removeEventListener('abort',stop)}
  }
}

export async function starts(cfg,signal){
  const [draws,extra]=await Promise.all([
    local('draws.bin',inputs.draws,signal),
    cfg.seven?null:local('../releases.bin',validationHash,signal,true)
  ]);
  if(draws.byteLength!==129*19*8||extra&&extra.byteLength!==1024*19*8)throw Error('Wrong release count');
  const read=(b,i)=>{
    const view=new DataView(b,19*8*i,19*8);
    const at=(n,len)=>Array.from({length:len},(_,j)=>view.getFloat64(8*(n+j),true));
    return {q:at(0,7),offset:at(7,3),rotation:at(10,9)};
  };
  return n=>{
    if(!cfg.valid(n))throw RangeError('Unknown paired release');
    if(cfg.seven)return read(draws,n-inputs.first);
    if(n===inputs.boundary)return read(draws,inputs.count);
    return n<1845230?drops[n-845230]:read(extra,n-1845230);
  };
}

export async function controller(cfg,signal){
  const files=cfg.seven?Object.entries(inputs.conan):[];
  const other=cfg.wide?'dex_pen_spin.noe':'dex_pen_spin_thick.noe';
  const [py,source,adapter,scripts,noe,alternate,host]=await Promise.all([
    runtime(),pythonSource(cfg,signal),local('bridge.py.txt',inputs.adapter,signal),
    Promise.all(files.map(([file,sha])=>local('seven/'+file+'.txt',sha,signal))),
    cfg.seven?null:local(cfg.noe+'.txt',inputs.rust[cfg.noe],signal),
    cfg.seven?null:local(other+'.txt',inputs.rust[other],signal),
    cfg.seven?null:import('./rust.js')
  ]);
  signal.throwIfAborted();
  const python=decode(source),codes=cfg.wide?wideCodes:targetCodes;
  if(source.byteLength!==365||python.split("'")[1]!==String.fromCodePoint(...codes))
    throw Error('Unknown hand poses');
  const vm=cfg.seven?null:await host.rust(signal,noe,alternate,cfg.wide);
  const originals={[cfg.file]:python};
  py.FS.mkdirTree('/paired');
  py.FS.writeFile('/paired/'+cfg.file,new Uint8Array(source));
  files.forEach(([key],i)=>{
    originals[key]=decode(scripts[i]);
    py.FS.writeFile('/paired/'+key,new Uint8Array(scripts[i]));
  });
  if(vm){originals[cfg.noe]=decode(noe);originals[other]=decode(alternate)}
  py.globals.set('_seven',cfg.seven);py.globals.set('_wide',cfg.wide);
  py.globals.set('_hour',cfg.hour);py.globals.set('_variant',cfg.mode);
  py.runPython(decode(adapter));
  const [stream,plain,meter,signature]=['stream','plain','meter','signature'].map(k=>py.globals.get(k));
  function array(name){
    const a=py.globals.get(name);
    try{
      const view=a.getBuffer('f64');
      try{return view.data.slice()}finally{view.release()}
    }finally{a.destroy()}
  }
  function* run(eye){
    const gen=stream(JSON.stringify(eye));
    try{
      for(const raw of gen){
        const op=JSON.parse(raw);
        if(op.key==='play')op.commands=array('base');
        if(op.key==='join')op.commands=array('commands');
        yield op;
      }
    }finally{gen.destroy()}
    if(vm)yield* vm.run(eye);
  }
  return {run,originals,vm,codes,version:py.runPython("sys.version.split()[0]"),
    pyodide:py.version,numpy:py.runPython("np.__version__"),
    check:eye=>plain(JSON.stringify(eye)),
    signature,meter:(data,key)=>JSON.parse(meter(data,key)),
    close(){vm?.close();stream.destroy();plain.destroy();meter.destroy();signature.destroy()}
  };
}
