import {original,verified} from '../upstream.js';
import {repo,sha,assets,historyFiles} from './manifest.js';

const files=Object.entries(assets).map(([path,digest])=>({key:path,sha,path,digest,file:'nlp-rules/'+path}));
for(const [key,item] of Object.entries(historyFiles)){
  files.push({key,...item,path:'rules/grammar.txt',file:key+'/rules/grammar.txt'});
}
const str=new TextDecoder('utf-8',{fatal:true});


export async function sources(signal,read){
  const buf=async item=>read?verified(await read(item),item.digest):original({repo,...item,signal});
  const list=await Promise.all(files.map(async item=>[item.key,str.decode(await buf(item))]));
  return Object.fromEntries(list);
}

// All insertions are line-anchored to the verified 167-line release. The full
// engine, lexicon and grammars are upstream resources, never inline copies.
// Yield inside the original control flow, including recursive grammar expansion.
// Each next() stops at one measured event. User text is a function argument.
function instrument(source){
  const a=source.split('\n');
  function change(n,find,replacement){
    if(!a[n-1]?.includes(find))throw Error('Unexpected upstream line '+n);
    a[n-1]=a[n-1].replace(find,replacement);
  }
  const end=(n,extra)=>a[n-1]+='\n'+extra;
  for(const n of [4,62,69,93,131,142,145])change(n,'function ','function* ');
  for(const n of [86,87,89,90,92,97])change(n,'put(','yield* put(');
  for(const n of [106,114])change(n,'extend(','yield* extend(');
  for(const n of [155,159,161])change(n,'flush(','yield* flush(');
  change(147,'parse(','yield* parse(');
  change(154,'tokenize(input)','(yield* tokenize(input))');
  change(139,'return ','const tokens=');
  change(164,'return ','const output=');
  end(11,'addWord=_tap.fn(addWord);');
  end(39,'yield _tap.stop(12,{dict:dict.size,entries:_tap.entries});');
  end(54,'yield _tap.stop(53,{heads:byHead.size,rules:new Set([...byHead.values()].flat()).size});');
  change(57,'const better','let better');
  end(59,'better=_tap.fn(better);');
  end(66,'yield _tap.stop(64,{words:words.map(x=>x.raw),question:isQuestion});');
  end(83,'if(_tap.admit(node))yield _tap.stop(83,{node});');
  end(84,'put=_tap.gen(put);extend=_tap.gen(extend);');
  end(92,'yield _tap.stop(92,{i,raw,entries});');
  end(124,'yield _tap.stop(122,{i,tail:tail[i]});');
  end(139,'yield _tap.stop(139,{tokens});return tokens;');
  end(141,'parse=_tap.gen(parse);tokenize=_tap.gen(tokenize);');
  end(151,'yield _tap.stop(151,{span:spans.at(-1)});');
  end(153,'flush=_tap.gen(flush);');
  end(164,'yield _tap.stop(164,{output,last:true});return output;');
  return Function('_tap','"use strict";\n'+a.join('\n')+'\nreturn _tap.gen(translator)'); // verified code only
}

function hooks(){
  const stack=[],counts=new Map();
  let accepted=0,compared=0,matched=0,entries=0,words=[],best=null,seen=new Set();
  const enter=name=>{
    stack.push(name);
    const path=stack.join(' › ');
    counts.set(path,(counts.get(path)||0)+1);
    if(name==='addWord')entries++;
    if(name==='better')compared++;
  };
  return {
    get entries(){return entries},
    gen(f){return function* (...args){
      enter(f.name);
      try{return yield* f(...args)}finally{stack.pop()}
    }},
    fn(f){return function(...args){
      enter(f.name);
      try{return f(...args)}finally{stack.pop()}
    }},
    admit(node){
      accepted++;
      if(!node.rule)return false;
      matched++;
      // One visible insertion per distinct nontrivial span. Retain a
      // subsequent crossing on the same span even if a shorter rule ran.
      if(node.j-node.i<2)return false;
      const key=[node.i,node.j,!!node.swaps].join('/');
      if(seen.has(key))return false;
      seen.add(key);
      return true;
    },
    stop(pos,payload){
      if(pos===64){words=payload.words;seen=new Set();best=null}
      if(pos===122)best=payload.tail;
      const event={pos,owner:stack.join(' › '),calls:[...counts].map(([path,n])=>({path,n})),
        accepted,compared,matched,words,best,...payload};
      counts.clear();
      return event;
    }
  };
}

const normalized=s=>s.normalize('NFKC').replace(/\s+/g,'').replace(/[。.!?]+$/u,'');
function matches([s,expr],text){
  return s.trimEnd().endsWith('?')===text.normalize('NFKC').trimEnd().endsWith('?')
    && new RegExp('^(?:'+expr+')$','u').test(normalized(text));
}

// Apply the public gate's substitution tests at seed zero. Only the verified
// dictionary of replacement names is read from gate.py. No Python evaluation.
function probes(pairs,gate){
  const rules=new Map([...gate.matchAll(/"([A-Za-z]+)": \("([^"]+)", "([^"]+)", "([^"]+)"\),/g)]
    .map(m=>[m[1],m.slice(2,5)]));
  if(rules.size!==7)throw Error('Unknown substitutions');
  const names=new RegExp('\\b(?:'+[...rules.keys()].join('|')+')\\b','g');
  const out=[];
  for(const [,items] of pairs)for(const [s] of items){
    const v=s.match(/^(?:Please )?([A-Za-z]+(?: on| off)? the [a-z]+)\.$/);
    if(v){
      const stem='I will '+v[1].toLowerCase()+' in five ';
      out.push([stem+'seconds.',stem+'minutes.','五秒后','五分钟后']);
    }
    const hits=s.match(names)||[];
    if(hits.length===1){
      const [a,w,b]=rules.get(hits[0]);
      if(!s.includes(w))out.push([s,s.replace(names,w),a,b]);
    }
    const nums=s.normalize('NFKC').match(/\d+(?:[.,:]\d+)*%?/g)||[];
    if(nums.length===1&&/^[1-9]\d$/.test(nums[0])&&new RegExp('\\b'+nums[0]+'\\b').test(s)){
      const n=String(10+(+nums[0]-9)%90);
      out.push([s,s.replaceAll(nums[0],n),nums[0],n]);
    }
  }
  return out;
}

export function parser(data){
  const script=data['src/engine.js'],lex=data['rules/words.txt'];
  const tables={release:data['rules/grammar.txt'],baseline:data.baseline,proposal:data.proposal};
  const pairs=JSON.parse(data['bench/public.json']),tests=probes(pairs,data['bench/gate.py']);
  const engine=instrument(script),examples=new Map(pairs.flatMap(([,items])=>items).map(p=>[p[0],p]));
  const names=Object.keys(tables);
  const originalCode=Function('"use strict";\n'+script+'\nreturn translator')(); // verified code only
  function native(version){
    if(!names.includes(version))throw Error('Unknown grammar');
    return originalCode(lex,tables[version]);
  }
  function* run({input,version}){
    if(typeof input!=='string'||input.length>240||!input.trim()||!names.includes(version))throw Error('Invalid input');
    const gather=hooks(),build=engine(gather);
    const translate=gather.gen(yield* build(lex,tables[version]));
    const gen=translate(input);
    while(true){
      const step=gen.next();
      if(step.done)break;
      const e=step.value;
      if(e.last){
        const row=examples.get(input);
        if(row)e.pass=matches(row,e.output.text);
      }
      yield e;
    }
  }
  function check(){
    const all={};
    for(const key of names){
      const exec=native(key),cache=new Map();
      const get=s=>{if(!cache.has(s))cache.set(s,exec(s).text);return cache.get(s)};
      const marks=pairs.map(([,items])=>items.map(row=>matches(row,get(row[0]))));
      const hold=tests.map(([s,q,a,b])=>{
        const x=get(s),y=get(q);
        return x.split(a).length===2&&!x.includes(b)&&x.replace(a,b)===y;
      });
      all[key]={hold,marks,total:marks.filter(m=>m.every(Boolean)).length,
        correct:marks.flat().filter(Boolean).length,translations:Object.fromEntries(cache)};
    }
    for(const r of Object.values(all)){
      r.lost=tests.map((_,i)=>i).filter(i=>all.baseline.hold[i]&&!r.hold[i]);
    }
    return {all,tests};
  }
  return {pairs,tests,run,check,native};
}

export async function init(signal){
  const data=await sources(signal),driver=parser(data);
  return {info:{data,pairs:driver.pairs,tests:driver.tests},run:driver.run,check:driver.check};
}
