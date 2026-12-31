// The only executable inputs are the audited modules at one commit. Reject
// even a newline change before stripping types or creating any module URLs.
import pins from './pins.js';
import {original} from '../upstream.js';

export const source=name=>'https://github.com/'+pins.repo+'/blob/'+pins.sha+'/'+pins.files[name].path;
const decoder=new TextDecoder('utf-8',{fatal:true});
const helpers=new URL('../calls.js',import.meta.url).href;
const stateTools=new URL('./observe.js',import.meta.url).href;

function observe(name,body){
  const lines=body.split('\n');
  const start=(n,s)=>{lines[n-1]=s+'\n'+lines[n-1]};
  const after=(n,s)=>{lines[n-1]+='\n'+s};
  function sub(n,needle,substitute){
    if(!lines[n-1].includes(needle))throw Error('Unexpected G1 source at '+name+':'+n);
    lines[n-1]=lines[n-1].replace(needle,substitute);
  }
  // Suspend the pinned solver after measurements or commands. Keep the order
  // of all floating point operations and calls, including the 160 ms warmup.
  if(name==='physics'){
    sub(100,'function solve(','export function* solve(');
    start(135,`const live={controller,model,data,s,plane,feet,frames,phases,trial}
      watch(live)
      let mask=0`);
    start(136,`if(t===0) yield {kind:'start',live}`);
    after(140,`if(t>=0) yield {kind:'sense',t,torsoPitch}
      mask=0`);
    after(147,'if(clearance<=0) mask|=1<<feet.indexOf(i)');
    after(149,"if(t>=0) yield {kind:'sole',mask}");
    after(156,"if(t>=0) yield {kind:'limits',jointExcess,maxMotorSpeed}");
    for(const n of [162,163]){
      sub(n,'controller.update(',`(yield* nested('${n===162?'FlipController':'MultiController'}.update',controller.update(`);
      lines[n-1]+= '))';
    }
    sub(162,', predict',", a=>forecast(live,predict,a)");
    after(164,"yield {kind:'phase',phase}");
    sub(171,'record(', "invoke('record',()=>record(");
    lines[170]+=')';
    after(171,"yield {kind:'frame',height,apex,lastGround}");
    after(173,"if(t>=0 && t!==duration) yield {kind:'step',t:t+1}");
    after(lines.length,'export {record}');
    start(1,`import {nested,invoke} from '${helpers}'\nimport {watch,forecast} from '${stateTools}'`);
  }
  if(name==='controller'){
    sub(109,'update(','*update(');
    for(const [n,key] of [[111,'rest'],[116,'crouch'],[123,'drive'],[142,'land']]){
      after(n,`yield {kind:'${key}'}`);
    }
    after(128,"yield {kind:'air',air}");
    sub(149,'this.plan =','{this.plan =');
    lines[148]+="; yield {kind:'plan',plan:this.plan} }";
    sub(151,'return this.airborne','const move=this.airborne');
    after(151,"yield {kind:'fly',move}; return move");
  }
  if(name==='multiple/controller'){
    sub(116,'update(','*update(');
    after(118,"yield {kind:'rest'}");
    after(125,"yield {kind:'drive'}");
    after(129,"yield {kind:'air',air}");
    sub(131,'return this.touch','const move=this.touch');
    after(131,"yield {kind:this.touch<0?'fly':'land',move}; return move");
  }
  return lines.join('\n');
}
function link(sources){
  const urls=new Map();
  function build(name){
    if(urls.has(name))return urls.get(name);
    const spec=pins.files[name];
    if(!spec?.blank)throw Error('Unknown module '+name);
    const chars=sources[name].split('');
    for(const [start,len] of spec.blank)chars.fill(' ',start,start+len);
    const js=chars.join('').replace(/(^import\s+[^\n]+?\sfrom\s+)'([^']+)\.ts'/gm,(_,head,rel)=>{
      const key=new URL(rel,'https://pinned.invalid/'+name).pathname.substring(1);
      return head+"'"+build(key)+"'";
    });
    if(/^import\s+.*\sfrom\s+['"](?!blob:)/m.test(js))throw Error('Unresolved G1 import');
    const blob=new Blob([observe(name,js)],{type:'text/javascript'});
    const url=URL.createObjectURL(blob);
    urls.set(name,url);
    return url;
  }
  return {build,dispose(){for(const url of urls.values())URL.revokeObjectURL(url)}};
}
async function download(signal){
  const sources={};
  const queue=Object.entries(pins.files);
  // Bound concurrent fetches and start the large geometry early.
  queue.reverse();
  await Promise.all(Array.from({length:5},async()=>{
    while(queue.length){
      const [name,spec]=queue.shift();
      const buf=await original({repo:pins.repo,sha:pins.sha,...spec,signal,timeout:name==='glb'?60000:15000});
      sources[name]=name==='glb'?buf:decoder.decode(buf);
    }
  }));
  const lib=link(sources);
  const modules={};
  try{
    for(const name of ['physics','model','audit','ground'])modules[name]=await import(lib.build(name));
  }finally{lib.dispose()}
  return {...modules,sources};
}
let cache;
export function engine(signal){
  return cache??=(download(signal).catch(e=>{cache=null;throw e}));
}
