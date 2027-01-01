// Read the actual visited sites. Python yields into the linked C call, then
// resumes its own generator. Loops, test outcomes and helper calls keep their
// order. The stack is built from the emitted enter/leave pairs.
import {C,PY,fmt} from './trial.js';

const key=(site)=>site.file+':'+site.first;
const isJoint=s=>s.fields?.[1]?.startsWith('target[');
const makeValue=(t,v)=>{
  if(Array.isArray(v))return '['+v.map(n=>makeValue(t,n)).join(', ')+']';
  if(v&&typeof v==='object')return Object.entries(v).map(([k,n])=>k+'='+makeValue(t,n)).join(', ');
  if(typeof v==='boolean')return v?t('yes','是'):t('no','否');
  return typeof v==='number'?fmt(v,6):String(v??'—');
};

export function operations(f,meta,lines,t,joint=3){
  const result=[];
  const current=new Map();
  const sourceRange=site=>lines[site.file].slice(site.first-1,site.last).join(' ').trim().replace(/\s+/g,' ');
  const add=(site,path,values,primary,j=-1)=>{
    const file=site.file,sourceLine=site.first;
    const title=path.join(' › ');
    let entry=values.map(([k,v])=>k+'='+makeValue(t,v)).join(' · ');
    if(!entry)entry=({call:t('call','调用'),leave:t('return','返回'),test:t('test','判断'),
      enter:t('enter','进入'),break:t('break','跳出')})[site.action]||t('executed','已执行');
    if(j>=0)entry=meta.joints[j]+' · '+entry;
    const line=result.length;
    result.push({file,sourceLine,until:site.last,code:sourceRange(site),line,
      primary,name:site.fn,owner:title,value:entry,action:site.action,fields:values,joint:j});
    if(primary)current.set(key(site),line);
  };

  for(const [id,fields,stack] of f.events){
    const outer=stack.map(v=>v[1]);
    if(id==='c'){
      const path=[...outer];
      for(let at=0;at<f.tape.length;at+=7){
        const site=meta.sitesC[f.tape[at]];
        if(site.action==='enter')path.push(site.fn);
        if(path.at(-1)!==site.fn)throw Error('Unexpected C stack at '+site.first);
        const values=site.fields.map((name,i)=>[name,f.tape[at+1+i]]);
        const j=isJoint(site)?values[0][1]:-1;
        const primary=site.main&&site.action!=='loop'&&
          (site.first!==62||values[0][1]===joint)&&
          (site.first!==98||j===joint)&&(site.first!==125||j===joint);
        add({...site,file:C},path,values,primary,j);
        if(site.action==='leave')path.pop();
      }
    }else{
      const site=meta.sites[id];
      if(site.action==='native')outer.push('advance','mj_step');
      add(site,outer,fields,true);
    }
  }
  // A compact projection for continuous use. Keep every event available in
  // Calls and the precise active line, even if it is a repeated valid() check.
  const mainC=new Set([56,62,64,67,71,74,76,78,79,80,83,87,91,96,104,105,115,116,
    119,125,128,130,131,145,150,162,169,171,173,174,176,180,182,184,185,187,188]);
  const keep=result.map((v,i)=>{
    if(i===result.length-1)return true;
    if(!v.primary)return false;
    if(v.file===C){
      if(v.joint>=0&&v.joint===joint)return true;
      return mainC.has(v.sourceLine)&&v.action!=='call' &&
        (current.get(v.file+':'+v.sourceLine)===i||[104,105,115,116,119].includes(v.sourceLine));
    }
    if(v.action==='native')return true;
    if(v.action==='leave'||v.action==='enter'||v.action==='call')return true;
    if(v.file===PY)return [55,69,76,80,81,83,84,86,87,90,94].includes(v.sourceLine)||
      v.code.startsWith('log.append(')||v.code.startsWith('mj.mj_forward(');
    return v.fields.length>0&&v.action!=='test'||v.file.endsWith('experiments.py');
  });
  // A 20 ms controller tick can contain over 250 visits. Preserve both
  // measured data and the selected joint in view. The four physics stops
  // remain distinct, even when they come from the same line of the adapter.
  if(f.stage==='beat'){
    const sampled=result.map((op,i)=>{
      if(i===result.length-1)return true;
      if(op.file===C){
        if(op.action==='call'||op.action==='loop')return false;
        if(op.joint>=0)return op.joint===joint&&op.sourceLine!==98;
        if([104,105,115,116].includes(op.sourceLine))return op.fields[0][1]===(joint<9?1:-1);
        if(op.sourceLine===76)return f.trial==='zero-squat';
        if(op.sourceLine===74)return f.trial!=='zero-squat'&&f.trial!=='zero-stand';
        return [78,128,136,174,180].includes(op.sourceLine);
      }
      if(op.file===PY)return op.sourceLine===80||op.sourceLine===81&&f.force.some(Boolean);
      return op.action==='native';
    });
    return {result,keep:sampled};
  }
  return {result,keep};
}

export function draft(f,meta) {
  const target=new Float64Array(14).fill(NaN),values={};
  for(let at=0;at<f.tape.length;at+=7){
    const site=meta.sitesC[f.tape[at]];
    if(isJoint(site))target[f.tape[at+1]]=f.tape[at+2];
    if(site.fn==='control'||site.fn==='zero_step_gait'){
      site.fields.forEach((name,i)=>{values[name]=f.tape[at+1+i]});
    }
  }
  return {target,values};
}

export function stops(meta){
  const sites=[...meta.sites,...meta.sitesC.map(s=>({...s,file:C}))];
  const available=new Map();
  for(const site of sites){
    if(site.fn.startsWith('Zero.__init__')||site.fn==='Zero.reset'||site.fn==='zero_reset'||
       site.fn==='reset'||(site.file===PY&&site.first<73))continue;
    const ref=available.get(site.file)||new Map();
    for(let i=site.first;i<=site.last;i++)ref.set(i,site.first);
    available.set(site.file,ref);
  }
  return available;
}
