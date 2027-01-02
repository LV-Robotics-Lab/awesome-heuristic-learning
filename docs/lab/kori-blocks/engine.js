import {verified} from '../upstream.js';
export const revision='1eee18e784b768a96a762386da5f245502f4fa72';
export const upstream='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/'+revision+'/extensions/blocks/';
export const ipc='https://github.com/potassco/pddl-instances/blob/cf19edf7c53d1540ddbb396c642595e0926ee552/ipc-2000/domains/blocks-strips-typed/';
export const methods=['order','anchored','directed','lock','gn1','gn4'];
export const pins={
  'tower.py.txt':'9ea93f8f96c4aa20bc6af1883801fd5a1f4a1be62257073e5c5c8c0c90106857',
  'observe.py':'e3ae1feac1a766427bfa60f0fc86099167250d749c5c11fc1d5a06487c3f3336',
  'instances.json':'0694895a1d677760dfebc8f7ae22f9b8caf3e391513ac4980f86695535286bc7',
  'scores.csv':'610934e481fa471536ced94e7c47d918da85cb3b86706a789b22f81d8c9e7b3e'
};
export function prefix(s){
  let i=0;
  while(i<s.length&&s[i]===i-1)i++;
  return i;
}
export function project(e){
  const s=e.state.slice();
  if(e.line===91)s[e.b]=-2;
  if(e.line===92)s[e.b]=e.t;
  return s;
}
function check(trial,instance,rows){
  const {labels,init,metrics,runs}=trial;
  if(labels.length!==instance.names.length||new Set(labels).size!==labels.length)throw Error('Missing labels');
  labels.forEach((name,i)=>{
    if(!instance.names.includes(name)||instance.goal[name]!==labels[i-1]||instance.init[name]!==labels[init[i]])
      throw Error('Input differs from IPC facts');
  });
  const start=prefix(init);
  let extra=0;
  for(let b=start;b<init.length;b++){
    let v=init[b];while(v>b)v=init[v];
    if(v>=0)extra++;
  }
  const opt=labels.length-start+extra;
  for(const k of methods){
    const result=metrics[k],events=runs[k];
    if(!Object.entries(result).every(([key,v])=>v===rows[k][key])||result.opt!==opt)throw Error('Benchmark differs '+k);
    if(!result.win){
      if(k==='lock'&&events.at(-1).line===79||k==='anchored'&&events.at(-1).line===64&&result.work===2500)continue;
      throw Error('Unexpected stop '+k);
    }
    let hand=-1,count=0;
    const s=init.slice();
    for(const e of events){
      const {line,b,t}=e;
      if(line===91){
        if(hand!==-1||!labels[b]||s.includes(b)||s[b]<-1||e.value!==(s[b]<0?'pick-up '+labels[b]:'unstack '+labels[b]+' '+labels[s[b]]))
          throw Error('Invalid pickup');
        hand=b;s[b]=-2;count++;
      }else if(line===92){
        if(hand!==b||t===b||t< -1||t>=s.length||t>=0&&s.includes(t)||
          e.value!==(t<0?'put-down '+labels[b]:'stack '+labels[b]+' '+labels[t]))throw Error('Invalid placement');
        hand=-1;s[b]=t;
      }else if(line!==93)continue;
      const drawn=project(e);
      if(!s.every((v,i)=>v===drawn[i]))throw Error('Trace differs from primitive actions');
    }
    if(hand!==-1||prefix(s)!==s.length||count!==result.macros||count<opt)throw Error('Incomplete witness '+k);
  }
  return trial;
}
export async function boot(){
  const asset=n=>new URL(n,import.meta.url);
  const read=async n=>{
    const r=await fetch(asset(n));
    if(!r.ok)throw Error(n+' '+r.status);
    return new TextDecoder().decode(await verified(await r.arrayBuffer(),pins[n]));
  };
  const [py,text,observer,inputs,archive]=await Promise.all([
    import('../pybot/python/pyodide.mjs').then(({loadPyodide})=>loadPyodide({indexURL:asset('../pybot/python/').href})),
    ...Object.keys(pins).map(read)
  ]);
  const cases=JSON.parse(inputs),choices=Object.entries(cases).map(([id,p])=>[+id,p.names.length]);
  const rows=archive.trimEnd().split(/\r?\n/),cols=rows.shift().split(','),scores={};
  for(const line of rows){
    const entry=Object.fromEntries(line.split(',').map((v,i)=>[cols[i],i===4?v:+v]));
    (scores[entry.id]??={})[entry.name]=entry;
  }
  py.FS.writeFile('tower.py',text);py.FS.writeFile('instances.json',inputs);py.FS.writeFile('observe.py',observer);
  py.runPython('import observe');
  const run=py.runPython('observe.run');
  return {choices,text,run(i){
    if(!Object.hasOwn(cases,i))throw Error('Unknown tower');
    const trial=JSON.parse(run(Number(i)));
    return check(trial,cases[i],scores[i]);
  }};
}
