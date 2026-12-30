// Readable adaptation of superabe/micro-emg2pose at 8e36b2884203e15520ab8549aadb91e2d4afad08.
// Copyright (c) 2026 Alex.Zhang. SPDX-License-Identifier: LicenseRef-MITNC-1.0
// The full MIT + NO CLAUDE notice in original.js and LICENSE.txt travels with this file.
import {invoke,nested} from '../calls.js';
import {packed} from './original.js';
import {valid} from './samples.js';

const fixed=n=>n.toFixed(5);
export const g=k=>packed.charCodeAt(k)-80;
export const lines=[
  'for (t = 0; t < 293; t++)',
  '  for (c = 16; c--; )',
  '    for (u=0,n=40; n--; ) u += abs(X[m=30+t*40+n][c] - X[m-8][c])',
  '    u = asinh(u / 100)',
  '    h[c] = t ? h[c]*.85 + u*.15 : u',
  '  if (t == 43)',
  '    f = [...h]',
  '  if (t > 42)',
  '    for (d=z=w=0,c=16; c--; ) d+=abs(v=h[c]-f[c]), z+=v, w+=c<8?v:-v',
  '    A += d / 800',
  '    for (j=0; j<20; j++) v = p[j]',
  '      a = 1-exp(-A*(g(j)+45)/80)',
  '      b = g(20+j)/40-v + (z*g(40+j)+w*g(60+j))/640',
  '      s[j] = v + a*b',
  '    for (n=40; n--; ) O.push(s)',
  'return O',
];
export function fresh({X,p}){
  return {X,p,t:-1,c:-1,j:-1,d:0,z:0,w:0,A:0,h:[],f:[],O:[],pose:p,
    history:new Float64Array(293*16).fill(NaN),inputRange:null,seen:0,
    pending:[],weights:[],line:-1};
}
const measure=(r,line,value)=>{r.line=line;return {line,value}};
function read(r,i){
  const k=i*20+r.j;
  return r.weights[i]=invoke('g',()=>g(k));
}
// The map callback is expanded into its 20 ordered calls so a suspended
// generator can show intermediate joint terms. Only O.push publishes a pose.
function* one(r){
  const j=r.j,v=r.p[j];
  r.weights=[];
  yield measure(r,10,'p['+j+'] = '+fixed(v));
  const exponent=-r.A*(read(r,0)+45)/80;
  const a=1-invoke('Math.exp',()=>Math.exp(exponent));
  yield measure(r,11,'j='+j+'  a='+fixed(a)+'  g='+r.weights[0]);
  const b=read(r,1)/40-v+(r.z*read(r,2)+r.w*read(r,3))/640;
  yield measure(r,12,'b='+fixed(b)+'  g='+r.weights.slice(1).join(', '));
  r.pending[j]=v+a*b;
  yield measure(r,13,'s['+j+'] = '+fixed(r.pending[j])+' rad');
}

function* block(r){
  const t=++r.t;
  r.pending=[];r.j=r.c=-1;r.weights=[];
  r.inputRange=null;
  yield measure(r,0,'t = '+t);
  for(let c=16;c--;){
    r.c=c;
    yield measure(r,1,'c = '+c);
    let u=0;
    for(let n=40;n--;){
      const m=30+t*40+n;
      const diff=r.X[m][c]-r.X[m-8][c];
      u+=invoke('Math.abs',()=>Math.abs(diff));
    }
    r.inputRange=[30+t*40,69+t*40];
    yield measure(r,2,'Σ = '+fixed(u)+'  m '+r.inputRange.join('…'));
    u=invoke('Math.asinh',()=>Math.asinh(u/100));
    yield measure(r,3,'u = '+fixed(u));
    r.h[c]=t?r.h[c]*.85+u*.15:u;
    r.history[16*t+c]=r.h[c];
    yield measure(r,4,'h['+c+'] = '+fixed(r.h[c]));
  }
  r.c=-1;
  yield measure(r,5,t===43);
  if(t===43){
    r.f=[...r.h];
    yield measure(r,6,'f[0] = '+fixed(r.f[0]));
  }
  yield measure(r,7,t>42);
  if(t>42){
    r.d=r.z=r.w=0;
    for(let c=16;c--;){
      const v=r.h[c]-r.f[c];
      r.d+=invoke('Math.abs',()=>Math.abs(v));
      r.z+=v;
      r.w+=c<8?v:-v;
    }
    yield measure(r,8,'d='+fixed(r.d)+'  z='+fixed(r.z)+'  w='+fixed(r.w));
    r.A+=r.d/800;
    yield measure(r,9,'A = '+fixed(r.A));
    for(let j=0;j<20;j++){
      r.j=j;
      yield* nested('joint',one(r));
    }
    r.j=-1;
    for(let n=40;n--;)invoke('O.push',()=>r.O.push(r.pending));
    r.pose=r.pending;
    r.seen=r.O.length;
    yield measure(r,14,'O['+(r.seen-40)+'…'+(r.seen-1)+']');
  }
  if(t===292){
    yield measure(r,15,'10,000 × 20');
    return true;
  }
  return false;
}
export function* tick(r){
  return yield* nested('P',block(r));
}

// The evaluator is separate from P and sees labels only for committed rows.
// Its angle reduction uses binary64. The published evaluator casts to float32.
export function scorer(targets,p){
  let next=0,sum=0,base=0,count=0;
  return output=>{
    if(!targets)return null;
    for(;next<output.length;next++){
      const truth=targets[next];
      if(!valid(truth))continue;
      count++;
      for(let j=0;j<20;j++){
        sum+=Math.abs(output[next][j]-truth[j]);
        base+=Math.abs(p[j]-truth[j]);
      }
    }
    if(!count)return null;
    const scale=180/(Math.PI*count*20),last=targets[next-40];
    return {mae:sum*scale,static:base*scale,count,truth:valid(last)?last:null};
  };
}
