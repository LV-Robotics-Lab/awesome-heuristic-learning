import create from './cell.mjs';

export function array(proxy,fn,type='f64'){
  const b=proxy.getBuffer(type);
  try{return fn(b.data)}finally{b.release()}
}

export async function physics(spec,mjb){
  const m=await create(),p=m._buffer(mjb.length);
  m.heap().set(mjb,p);
  if(m._open(p,mjb.length)!==237)throw Error('Expected the compiled MuJoCo 2.3.7 Panda study scene');
  const {nq,nv,nb,ns,site,caddy,book,floor}=spec;
  const size=nq+2*nv+nb*16+ns*12,aux=nv*(6+nv);
  const state=m._buffer(size*8),jac=m._buffer(8*aux),u=m._buffer(8*(nq+nv));
  const read=(pt,n)=>new Float64Array(m.heap().buffer,pt,n);
  const copy=dst=>{m._read(state);array(dst,a=>a.set(read(state,size)))};
  return {
    reset(data,x,y){
      array(data,a=>{if(a.length!==nq+nv)throw Error('Seed state shape');read(u,a.length).set(a)});
      m._reset(u,caddy,x,y);m._forward();
    },
    forward(dst){m._forward();copy(dst)},
    controller(dst,arrays){
      m._forward();m._jac(jac,site);
      copy(dst);array(arrays,b=>b.set(read(jac,aux)));
    },
    step(ctrl,dst){
      array(ctrl,a=>read(u,9).set(a));
      const t=m._step(u);copy(dst);return t;
    },
    contact(){return m._contact(book,caddy,floor)}
  };
}
