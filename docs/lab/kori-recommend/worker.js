import {ids} from './guide.js';
import {engine,file} from './engine.js';

const root='simulate<Budget>', choose=root+' › Budget::choose', explore=choose+' › Explore::choose';
const check=explore+' › Check::choose', update=root+' › Budget::update', learn=update+' › Check::update';
const predict=learn+' › Check::predict';
const owners=['',choose,choose,choose,check,check,check,check,explore,explore,choose,root,root,learn,learn,predict,predict,predict,update,root];
function edges(pos,first){
  const list=[];
  const call=(path,n=1)=>list.push({path,n});
  if(first){
    call(choose);
    if(pos>=4&&pos<=7){call(explore);call(check)}
  }
  if(pos===2||pos===9||pos===10||pos===16)call(owners[pos]+' › best');
  if(pos===3)call(choose+' › best',1);
  if(pos===12)call(root+' › World::result');
  if(pos===13||pos===14){call(update);call(learn)}
  if(pos===15)call(predict);
  return list;
}
let model,seq,iter;

function* stream(c){
  const {world,flip,policy}=c,listing=ids(policy);
  const peer=flip?policy:(policy==='Work'?'Follow':'Work');
  model.begin({...c,policy:peer});
  const other=model.full();
  const {old,up,change}=model.begin(c);
  let clicks=0,side=0,probed=0,switched=0,differences=0;
  for(let cycle=1;cycle<=3072;cycle++){
    const v=model.tick(flip===cycle);
    const [g,a,r,spent]=v;
    const atRisk=cycle>=change&&world!=='stable';
    const target=world==='hidden'?up:old;
    const ok=i=>world==='hidden'?i===up:i!==old;
    if(atRisk&&!probed&&a===target)probed=cycle;
    if(atRisk&&!switched&&ok(v[20]))switched=cycle;
    const otherCode=parseInt(String.fromCharCode(other[cycle]),18);
    const peerAction=Math.floor(otherCode/3)%3;
    differences+=Number(peerAction!==a);
    const frame={g,a,r,spent,old,up,change,clicks,side,peer,peerAction,peerClick:+(otherCode>=9),differences,
      candidate:v[31],before:Array.from(v.slice(4,7)),after:Array.from(v.slice(21,24)),next:v[20],
      posterior:policy==='Freeze'?null:Array.from(v.slice(50,54)),
      nextValue:Array.from(v.slice(28,31)),
      roll:v[19],probed,switched};
    const focus=cycle===1||cycle===change||cycle===probed||cycle===switched||cycle===flip;
    for(let i=0;i<v[33];i++){
      const pos=v[34+i],end=pos===19;
      const wait=focus&&[11,12,19].includes(pos)?550:end&&cycle<6?250:0;
      const calls=edges(pos,i===0);
      if(pos===18&&v[32])calls.push({path:update+' › best',n:1});
      if(pos===3&&(policy==='Quota'||v[18]))calls[0].n++;
      yield {pos:listing.indexOf(pos)+1,id:pos,cycle,cycleEnd:end,last:end&&cycle===3072,frame,owner:owners[pos],calls,yieldFrame:wait>0,delay:wait};
    }
    side+=frame.peerClick;clicks+=r;
  }
}
self.onmessage=async ({data:d})=>{
  try{
    if(d.type==='boot'){
      model=await engine();
      const files={};
      for(const key of ['run.cpp','quota.hpp','check.hpp','learner.hpp','policies.hpp']){
        files[key]=await (await file('source/'+key+'.txt')).text();
      }
      postMessage({type:'ready',info:{files}});return;
    }
    if(d.type==='start'){seq=d.seq;iter=stream(d.payload)}
    if(d.seq!==seq||!iter)return;
    const batch=[];
    let cycles=0;
    for(let i=0;i<(d.untilCycle?d.cyclesPerFrame*20:d.count);i++){
      const e=iter.next().value;
      if(!e)throw Error('Unexpected end');
      batch.push(e);
      if(e.last){iter=null;break}
      if(d.untilCycle&&(e.yieldFrame||(e.cycleEnd&&++cycles===d.cyclesPerFrame)))break;
    }
    postMessage({type:'batch',batch,seq});
  }catch(err){postMessage({type:'error',why:err.message,seq:d.seq})}
};
