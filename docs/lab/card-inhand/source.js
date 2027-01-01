import {original,verified} from '../upstream.js';

export const repo='oceanhao/card';
export const sha='074867f9eaadf31614170256779e09fbca568723';
export const root='https://github.com/'+repo+'/blob/'+sha+'/inhand/';
export const digests={
  'inhand/policy.js':'003e7c68f2646d9eac493542bae75961f5e696e8a5371e893af31f1e24f761db',
  'inhand/motion.js':'2ee0420a29dc830eee30f01a7d5be070def5f3081c5dfab570113e321c41de7e',
  'inhand/mujoco.js':'1106d016c5e93b60281736872a2f19269434ce6c86dfffa0c155be5f0fdac08b',
  'inhand/studio.bin':'c9199db250403ddd1b266e6b2e3acba86eca670d7e6ec672c31fac9aa14c8065',
  'inhand/mj332.bin':'1d2e4b2b91cd02cebefc204f21bfe11fd06a876120051503745fb8503a4f8efe'
};
async function bytes(path,signal){
  if(!Object.hasOwn(digests,path))throw Error('Unknown studio asset');
  const digest=digests[path];
  const key=new URL('./asset/'+digest,import.meta.url).href;
  let cache,data;
  try{
    cache=await globalThis.caches?.open('card-hand-v1');
    const hit=await cache?.match(key);
    if(hit)return await verified(await hit.arrayBuffer(),digest);
  }catch{}
  try{
    data=await original({repo,sha,path,file:'card/'+path,digest,signal,timeout:2700});
  }catch(error){
    if(signal.aborted)throw error;
    const r=await fetch('https://api.github.com/repos/'+repo+'/contents/'+path+'?ref='+sha,
      {headers:{Accept:'application/vnd.github.raw+json'},credentials:'omit',referrerPolicy:'no-referrer',signal});
    if(!r.ok)throw Error('Cannot fetch '+path+' ('+r.status+')');
    data=await verified(await r.arrayBuffer(),digest);
  }
  try{await cache?.put(key,new Response(data))}catch{}
  return data;
}

// Capture local variables inside the reviewed 853-byte function. Keep the
// expressions and all loop bounds in the upstream module. No user input enters
// these modules. Only the five exact byte sequences above reach this point.
function probes(text){
  const lines=text.trimEnd().split('\n');
  if(lines.length!==20)throw Error('Unexpected CARD policy');
  const after={
    1:"record('sense',t,s,v.at(-2),q[2],q[6])",
    4:"record('span',_,L,r)",
    6:"record('nearest',u,d)",

    10:"record('goal',k,u,r,a,y,z);record('wrist',...f)",
    12:"record('solve',i,d,e)",
    13:"record('grip',i,...f.slice(-4))",
    17:"record('curl',i,...f.slice(-3))",
    18:"record('return',f.length)"
  };
  // The branch decides whether this part contributes a width observation.
  lines[6]=lines[6].replace(')w=','){w=')+";record('width',w)}";
  return 'let record=()=>{};export const observe=fn=>{record=fn};\n'+
    lines.map((s,k)=>s+(after[k+1]?'\n'+after[k+1]:'')).join('\n');
}
export async function resources(signal){
  const urls=[];
  function local(data,type='text/javascript'){
    const url=URL.createObjectURL(new Blob([data],{type}));
    urls.push(url);
    return url;
  }
  const names=Object.keys(digests);
  const payload=await Promise.all(names.map(name=>bytes(name,signal)));
  signal.throwIfAborted();
  const input=Object.fromEntries(names.map((name,i)=>[name.split('/')[1],payload[i]]));
  const read=k=>new TextDecoder().decode(input[k]);
  const policy=read('policy.js'),motion=read('motion.js');
  try{
    const ctl=local(probes(policy));
    const glue=local(read('mujoco.js').replaceAll('import.meta.url',JSON.stringify(import.meta.url)));
    const files={};
    for(const key of ['studio.bin','mj332.bin'])files[key]=local(input[key],'application/octet-stream');
    // Redirect imports and two fetch paths to the already verified bytes.
    const instrumented=motion.trimEnd().split('\n').map((line,i)=>{
      const probes={74:"log('init',...this.q.slice(0,19))",75:"log('forward',this.clock[0])",
        93:"log('pulse',tap.step,gain,tap.offset/6)",107:"log('issue',...ctrl)",108:"log('advance',clock[0],v.at(-2))"};
      return line+(probes[i+1]?'\n'+probes[i+1]:'');
    }).join('\n')+"\nlet log=()=>{};export const watch=fn=>{log=fn}";
    const run=local(instrumented.replace('./policy.js',ctl).replace('./mujoco.js',glue)
      .replace('new URL(name, import.meta.url)',JSON.stringify(files)+'[name]'));
    const [{load,Hand,watch},{observe}]=await Promise.all([import(run),import(ctl)]);
    const {mj,assets}=await load();
    if(assets.items.length!==12||mj._version()!==332)throw Error('InHand version mismatch');
    return {mj,assets,Hand,policy,motion,observe(fn){observe(fn);watch(fn)}};
  }finally{
    urls.forEach(url=>URL.revokeObjectURL(url));
  }
}
