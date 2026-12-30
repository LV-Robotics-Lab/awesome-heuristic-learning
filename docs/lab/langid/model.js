import {invoke} from '../calls.js';
export const source={
  repo:'krisgale34/micro-langid',sha:'306b9e4463ada92012d0cd8b4dd2c09d96bce7ad',
  js:'1a3dcec0d05ad6e57a1c82a0a88cf6532eb0b0aa00788626a4c562df95c9aa41',
  py:'a7a2d0450f46021f3e9a5497186c1a9388f630dcea3b60021af0bd66810a6ebe'
};
// The caller verifies the full file before parsing. Never evaluate remote code.
export function model(js){
  const patterns=js.split('m=k=0,"')[1].split('".split')[0].split('/');
  const codes=js.split(',"').at(-1).split('".slice')[0].match(/../g);
  if(patterns.length!==20||codes.length!==20||codes[18]!=='zh')throw Error('Unexpected language rules');
  return codes.map((code,i)=>({code,pattern:patterns[i],re:new RegExp('(?=('+patterns[i]+'))','gs')}));
}
export function* classify(rules,input,s){
  s.counts=new Array(20).fill(null);
  s.best=0;s.max=0;s.current=-1;s.result='';s.hits=[];
  s.text=' '+invoke('input.toLowerCase',()=>input.toLowerCase())+' ';
  yield {line:0,value:s.text.length+' UTF-16'};
  yield {line:1,value:'20 · '+rules.map(r=>r.code).join(' ')};
  yield {line:2,value:'en · 0'};
  for(const [i,{code,pattern,re}] of rules.entries()){
    s.current=i;
    yield {line:3,value:i+' · '+code};
    yield {line:4,value:'/'+pattern+'/'};
    const hits=Array.from(invoke('s.text.matchAll',()=>s.text.matchAll(re)),m=>[m.index,m[1].length]);
    s.hits[i]=hits;s.counts[i]=hits.length;
    yield {line:5,value:code+' · '+hits.length};
    const better=hits.length>s.max;
    yield {line:6,value:hits.length+' > '+s.max+'   '+better};
    if(better){
      s.best=i;s.max=hits.length;
      yield {line:7,value:code+' · '+s.max};
    }
  }
  s.result=rules[s.best].code;
  yield {line:8,value:s.result};
  return true;
}
