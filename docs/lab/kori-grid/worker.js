import {runtime} from '../jepa2265/source.js';
const files=['minigrid/explore.py','minigrid/run.py','babyai/baby.py','babyai/language.py'];
let begin,pull,test,queue,tasks;
async function load(path,bin=false){
  const r=await fetch(new URL('./'+path,import.meta.url));
  if(!r.ok)throw Error(path+' HTTP '+r.status);
  return bin?r.arrayBuffer():r.text();
}
async function boot(){
  const [py,zip,trace,raw,...entries]=await Promise.all([runtime(),load('env.zip',true),load('trace.py'),
    load('tasks.json'),...files.map(name=>load('source/'+name))]);
  tasks=JSON.parse(raw);
  py.unpackArchive(zip,'zip');
  for(const sub of ['minigrid','babyai'])py.FS.mkdirTree('source/'+sub);
  const src={};
  files.forEach((name,i)=>{py.FS.writeFile('source/'+name,entries[i]);src[name.split('/')[1]]=entries[i]});
  py.runPython(trace+'\nsetup()');
  begin=py.globals.get('begin');pull=py.globals.get('pull');test=py.globals.get('test');
  postMessage({type:'ready',info:{src,tasks,python:py.runPython('sys.version.split()[0]'),
    numpy:py.runPython('np.__version__'),gym:py.runPython('gym.__version__'),mini:py.runPython('minigrid.__version__')}});
}
function args({task,seed,version}){
  const t=tasks[task];
  if(!t.seeds.includes(seed)||!t.versions.includes(version))throw Error('Unknown seed or version');
  return [t.id,seed,version];
}
onmessage=async({data:d})=>{
  try{
    if(d.type==='boot')return await boot();
    if(d.type==='check'){
      const value=d.payload.map(row=>JSON.parse(test(...args(row))));
      return postMessage({type:'check',seq:d.seq,value});
    }
    if(d.type==='start'){begin(...args(d.payload));queue=[]}
    const batch=[];
    do{
      if(!queue.length)queue=JSON.parse(pull());
      const e=queue.shift();
      batch.push(e);
      e.yieldFrame=[126,418,52].includes(e.pos);
      if(e.last||(d.untilCycle&&(e.cycleEnd||e.yieldFrame)))break;
    }while(batch.length<d.count);
    postMessage({type:'batch',seq:d.seq,batch});
  }catch(err){postMessage({type:'error',why:String(err),seq:d.seq})}
};
