// Numeric operations used in the pinned source. Tensor operands are always 1-D.
const op=f=>(a,b)=>Array.isArray(a)?a.map((v,i)=>f(v,Array.isArray(b)?b[i]:b)):Array.isArray(b)?b.map(v=>f(a,v)):f(a,b);
export const mul=op((a,b)=>a*b),add=op((a,b)=>a+b),sub=op((a,b)=>a-b);
export const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export const clip=(x,a,b)=>Array.isArray(x)?x.map(y=>clip(y,a,b)):Math.min(b,Math.max(a,x));
export const norm=a=>Math.sqrt(dot(a,a)),f32=a=>Float32Array.from(a);
const quiet=(_,x)=>x;
quiet.end=x=>x;
export function enter(trace,file,name){
  if(!trace)return quiet;
  const owner=(trace.stack.at(-1)||'tick')+' › '+(file.startsWith('sawyer_')?'expert':file.slice(0,-3))+'.'+name;
  trace.stack.push(owner);
  let first=true;
  const line=(n,value)=>{
    trace.events.push({file,n,owner,first,value:typeof value==='object'?structuredClone(value):value});
    first=false;return value;
  };
  line.end=x=>{trace.stack.pop();return x};
  return line;
}
