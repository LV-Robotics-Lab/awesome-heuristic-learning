// An independent real-valued expansion of the same 57 terms as inversePatch.
// See mattn's Go implementation for the precomputation idea and summation order.
import {invoke, nested} from '../calls.js';

export const goSource='https://github.com/mattn/go-neo-mnist/blob/154eb1c916245a8e0a318bb55915dea3e3f0e8dd/classify.go';
export const tableBytes=28*28*6*10*Float64Array.BYTES_PER_ELEMENT;

export function foldedLines({key}){
  return [
    'key = b"'+String.fromCharCode(...key)+'"',
    'if K is None:',
    '    W = [*key] ** c_[11:21]',
    '    K = zeros((28, 28, 3, 2, 10))',
    '    for i in range(57):',
    '        K += real_basis(i)[..., None] * W[:, i]',
    'X = image.reshape(28, 28)',
    'd1 = gradient(X)',
    'd2 = gradient(d1)',
    's = zeros(10)',
    'for y in range(28):',
    '    add_ink(s, X[y], d2[:, :, y], K[y])',
    'p = argmin(s)'
  ];
}

// Build in a local array. A reset during a build must never publish a partial
// table. The key is immutable for one program and each worker owns its cache.
const tables=new WeakMap();
export const clearTable=program=>tables.delete(program);

function addTerm(K,W,i){
  // A is transposed. Its last two axes have lengths 2 and 3.
  const a=Math.floor(i/18), b=Math.floor(i/6)%3, c=Math.floor(i/3)%2, e=i%3;
  const weights=W.map(row=>row[i]);
  let dest=0;
  for(let y=0;y<28;y++)for(let x=0;x<28;x++){
    const copies=x===0||x===27?1:2;
    for(let ch=0;ch<6;ch++){
      const phase=e*(ch>>1)/3+c*(ch&1)/2+b*y/28+a*x/54;
      const basis=copies*Math.cos(2*Math.PI*phase);
      for(let digit=0;digit<10;digit++)K[dest++]+=basis*weights[digit];
    }
  }
}

function* buildTable(state,program,powers){
  state.w=invoke('powers',()=>powers(program.key));
  yield {line:2,value:'10 × 57 · int64',hold:.16};
  const K=state.table=invoke('Float64Array',()=>new Float64Array(tableBytes/8));
  yield {line:3,value:'47,040 × 8 B',hold:.1};
  for(let i=0;i<57;i++){
    yield {line:4,value:'i = '+i};
    invoke('addTerm',()=>addTerm(K,state.w,i));
    state.terms=i+1;
    yield {line:5,value:(i+1)+' / 57 · K[14,14,0,0,0] '+K[14*29*60].toExponential(3)};
  }
  invoke('WeakMap.set',()=>tables.set(program,K));
  return K;
}

// Match the Go summation order. Six derivatives are stored in [p,q] order,
// but for each nonzero pixel the q loop is outside the p loop.
function addInk(s,X,d2,K,y){
  let count=0;
  for(let at=28*y;at<28*(y+1);at++){
    const ink=X[at];
    if(!ink)continue;
    count++;
    for(let q=0;q<2;q++)for(let h=q;h<6;h+=2){
      const z=ink*d2[h][at], base=(at*6+h)*10;
      for(let d=0;d<10;d++)s[d]+=z*K[base+d];
    }
  }
  return count;
}

export function* foldedInference(state,program,pixels,{powers,derivative,secondOrder}){
  state.folded=true;
  state.key=program.key;
  yield {line:0,value:state.key.length+' B',hold:.10};
  const cached=invoke('WeakMap.get',()=>tables.get(program));
  state.table=cached;
  state.terms=cached?57:0;
  yield {line:1,value:cached?'False · 367.5 KiB':'True',hold:.12};
  const K=cached??(yield* nested('buildTable',buildTable(state,program,powers)));
  const X=state.input=invoke('Uint8Array.from',()=>Uint8Array.from(pixels));
  yield {line:6,value:'28 × 28 · uint8',hold:.09};
  state.d1=[invoke('derivative',()=>derivative(X,28)),invoke('derivative',()=>derivative(X,1))];
  yield {line:7,value:'2 × 28 × 28',hold:.13};
  state.d2=invoke('secondOrder',()=>secondOrder(state.d1));
  yield {line:8,value:'3 × 2 × 28 × 28',hold:.13};
  const s=state.scores=invoke('Array.fill',()=>Array(10).fill(0));
  state.ink=0;
  yield {line:9,value:'10 × 0'};
  for(let y=0;y<28;y++){
    state.scan=y;
    yield {line:10,value:'y = '+y};
    state.ink+=invoke('addInk',()=>addInk(s,X,state.d2,K,y));
    state.rows=y+1;
    yield {line:11,value:'y = '+y+' · min(s) '+Math.min(...s).toExponential(3)};
  }
  const low=invoke('Math.min',()=>Math.min(...s));
  state.prediction=invoke('scores.indexOf',()=>s.indexOf(low));
  yield {line:12,value:'p = '+state.prediction};
}
