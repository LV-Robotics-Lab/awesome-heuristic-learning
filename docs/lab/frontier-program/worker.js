// One isolated Python interpreter. Its only external inputs are an attested
// source ID and a map index. Published rewards stay in the viewing page.
import {loadPy312} from '../py312.js';
import {read} from './read.js';

async function boot(){
  const [py,inputs]=await Promise.all([
    loadPy312({progress:(loaded,total)=>postMessage({loaded,total})}),
    Promise.all(['arena.py','program.py','programs.json','observe.py'].map(async name=>[name,await read(name)]))
  ]);
  py.FS.mkdirTree('/frontier');
  for(const [name,contents] of inputs)py.FS.writeFile('/frontier/'+name,contents);
  py.runPython("import sys\nsys.path.insert(0,'/frontier')\nfrom observe import episode, audit");
  const {programs,cases}=JSON.parse(inputs[2][1]);
  return {episode:py.globals.get('episode'),audit:py.globals.get('audit'),
    size:cases.flat().length,keys:new Set(Object.keys(programs)),python:py.runPython('sys.version.split()[0]')};
}

let pending;
self.onmessage=async({data:{token,key,index,compare,count}})=>{
  try{
    const r=await(pending??=boot());
    if(!r.keys.has(key)||!Number.isInteger(index)||index<0||index>=r.size)throw Error('Invalid frontier selection');
    const message={token,key,index,python:r.python};
    if(count!==undefined){
      if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname)||
        !Number.isInteger(count)||count<1||count>60||index+count>r.size)throw Error('Invalid audit request');
      message.audit=JSON.parse(r.audit(key,index,count));
    }else{
      message.run=JSON.parse(r.episode(key,index));
      if(compare&&compare!==key&&r.keys.has(compare)&&message.run.result)
        message.against=JSON.parse(r.episode(compare,index));
    }
    postMessage(message);
  }catch(e){postMessage({token,error:String(e?.message||e)})}
};
