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
  return codes.map((code,i)=>({code,pattern:patterns[i]}));
}
export function* classify(rules,input,s){
  Object.assign(s,{counts:new Array(rules.length).fill(null),hits:[],best:-1,current:-1,
    tested:0,max:null,result:'',comparison:null});
  s.text=' '+invoke('input.toLowerCase',()=>input.toLowerCase())+' ';
  yield {line:0,value:s.text.length+' UTF-16'};
  const entries=invoke('rules.entries',()=>rules.entries());
  yield {line:1,value:rules.length+' · '+rules.map(r=>r.code).join(' ')};
  s.best=0;s.max=0;
  yield {line:2,value:rules[0].code+' · 0'};
  for(const [i,{code,pattern}] of entries){
    s.current=i;s.comparison=null;
    yield {line:3,value:i+' · '+code};
    const re=invoke('RegExp',()=>new RegExp('(?=('+pattern+'))','gs'));
    yield {line:4,value:re.toString()};
    const matches=invoke('s.text.matchAll',()=>s.text.matchAll(re));
    const hits=invoke('Array.from',()=>Array.from(matches,m=>[m.index,m[1].length]));
    s.hits[i]=hits;s.counts[i]=hits.length;s.tested++;
    yield {line:5,value:code+' · '+hits.length,hold:hits.length?.065:0};
    const better=hits.length>s.max;
    s.comparison={code,n:hits.length,high:s.max,leader:rules[s.best].code,better};
    yield {line:6,value:hits.length+' > '+s.max+'   '+better,hold:hits.length?.085:0};
    if(better){
      s.best=i;s.max=hits.length;
      yield {line:7,value:code+' · '+s.max,hold:.17};
    }
  }
  s.result=rules[s.best].code;
  yield {line:8,value:s.result};
  return true;
}
