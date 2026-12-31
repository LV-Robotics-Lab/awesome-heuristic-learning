import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {digests} from './hashes.js';
import {local,archive,archiveKey,fromFile,index,decode,repo,original} from './assets.js';
import {backend} from './backend.js';

// Use the same pinned runtime and wheels as the image classifier. The
// optional NetworkX plotting backend is not used in stroke skeletonization.
async function runtime(packages,signal){
  const indexURL=new URL('../pybot/python/',import.meta.url);
  const manifest=await fetch(new URL('pyodide-lock.json',indexURL),{signal});
  if(!manifest.ok)throw Error('Python packages '+manifest.status);
  const lock=await manifest.json();
  const nx=lock.packages.networkx;
  nx.depends=nx.depends.filter(name=>name!=='matplotlib');
  const silent=()=>{};
  const py=await loadPyodide({indexURL:indexURL.href,lockFileContents:lock,
    packageBaseUrl:new URL('../hlimage/wheels/',import.meta.url).href,stdout:silent,stderr:silent});
  await py.loadPackage(packages,{checkIntegrity:true,messageCallback:silent,errorCallback:m=>{throw Error(m)}});
  return py;
}

function timed(e){
  if(e.kind==='review')e.last=true;
  if(e.kind==='pixels'||e.kind==='scale'||e.kind==='normalize'||e.kind==='samples'||e.kind==='gallery'||
    e.kind==='context'||e.kind==='signed'||e.kind==='pocket'||
    e.kind==='full'||e.kind==='lite'||e.kind==='winners')e.yieldFrame=true;
  if(e.pair<0)return;
  // Let the first comparison reveal the two deformations. Later candidates
  // take one playback beat each. Single-step retains every recorded visit.
  if(e.pair===0){
    if((e.kind==='nearest'&&e.lane===1)||(e.kind==='residual'&&e.lane===3))e.yieldFrame=true;
  }
}

export async function open(signal){
  const texts=Object.keys(digests).filter(k=>k.startsWith('original/')&&k.endsWith('.txt'));
  const files={},paths=[...texts,'original/pocket.i4','original/metric.f32','bridge.py'];
  const [py,compiled,data,keys]=await Promise.all([
    runtime(['numpy','opencv-python','scikit-image'],signal),
    local('match.wasm',signal),
    Promise.all(paths.map(k=>local(k,signal))),
    index('paths',signal)
  ]);
  signal.throwIfAborted();
  py.FS.mkdir('/ink');
  for(let i=0;i<paths.length;i++){
    const k=paths[i],name=k.replace(/^original\//,'').replace(/\.txt$/,'');
    py.FS.writeFile('/ink/'+name,data[i]);
    if(name==='bridge.py'||texts.includes(k))
      files[name]={text:decode(data[i]),link:(name==='bridge.py'?repo:original)+name};
  }
  let pixels;
  const solver=await backend(py,compiled);
  globalThis.ink_batch=solver.run;
  globalThis.ink_pixels=(addr,size)=>{pixels=solver.read(addr,size)};
  py.runPython(files['bridge.py'].text,{filename:'bridge.py'});
  const setPower=py.globals.get('set_power');
  let havePowers=false;
  async function powers(arm){
    if(arm&&!havePowers){
      const table=await local('powers.f32',signal);
      if(table.byteLength!==832)throw Error('Invalid power table');
      py.FS.writeFile('/ink/powers.f32',table);
      havePowers=true;
    }
    setPower(Boolean(arm));
  }
  const begin=py.globals.get('begin'),advance=py.globals.get('advance');
  const info={files,versions:JSON.parse(py.runPython('versions()'))};
  const loaded=new Map();
  function install(name,data,source){
    signal.throwIfAborted();
    py.FS.writeFile('/ink/'+name,data);
    loaded.set(name,source);
  }
  async function check({suite,ticket,choice}){
    if(!Object.hasOwn(keys,suite))return {ticket,ok:false};
    const name=archiveKey(suite);
    let bytes;
    try{bytes=await fromFile(name,choice)}
    catch{return {ticket,ok:false}}
    if(!loaded.has(name))install(name,bytes,'file');
    return {ticket,ok:true};
  }
  async function ensure(suite){
    if(!Object.hasOwn(keys,suite))throw Error('Unknown split');
    const name=archiveKey(suite);
    if(!loaded.has(name))install(name,await archive(name,signal),'network');
    return name;
  }
  async function run({suite,episode,item,drawing,arm=false}){
    await powers(arm);
    const name=await ensure(suite);
    if(!Number.isInteger(episode)||!Number.isInteger(item)||!keys[suite][episode]||
       item<0||item>=20)throw Error('Out of range');
    if(drawing&&(!(drawing instanceof Uint8Array)||drawing.length!==105*105))
      throw Error('Expected 105 × 105 grey levels');
    const all=keys[suite][episode],selected=all.slice(0,20);
    if(!drawing)selected.push(all[20+item]);
    solver.enable(true);
    begin(name,JSON.stringify(selected),drawing||undefined);
    return (function *(){
      let cycle=0;
      for(;;){
        let rows,pair;
        try{[pair,rows]=JSON.parse(advance())}
        catch(error){
          if(drawing&&String(error).includes('insufficient ink'))throw Error('insufficient ink');
          throw error;
        }
        const packet=[];
        ++cycle;
        for(const [pos,kind,number,owner,observed] of rows){
          const calls=observed.map(([path,n])=>({path,n}));
          const event={pos,kind,number,owner,calls};
          if(kind==='pixels'){
            event.images=pixels;
            event.paths=selected;
            event.archive=loaded.get(name);
            pixels=undefined;
          }
          packet.push(event);
          if(kind==='invoke'&&pair>=0)packet.push(...solver.drain(owner));
        }
        packet.at(-1).cycleEnd=true;
        for(const e of packet){
          e.cycle=cycle;e.pair=pair;
          timed(e);
          yield e;
          if(e.last)return;
        }
      }
    })();
  }
  return {py,solver,ensure,keys,info,run,powers,check};
}

export async function init(signal){
  const {info,run,check}=await open(signal);
  return {info,run,check};
}
