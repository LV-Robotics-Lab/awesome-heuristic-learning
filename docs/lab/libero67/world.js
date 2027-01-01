// A single worker owns both the Python OSC controller and live MuJoCo data.
// Python sees copies of measured arrays. All contact resolution stays in mj_step.
function memory(proxy,callback,type='f64'){
  const handle=proxy.getBuffer(type);
  try {return callback(handle.data)} finally {handle.release()}
}

export function world(module,spec,parts){
  const {FS,world:e,heap}=module;
  const {nq,nv,nb,ns,site}=spec;
  const filename='/room.xml';
  for(const [name,bytes] of Object.entries(parts))FS.writeFile('/'+name,bytes);
  FS.writeFile(filename,spec.xml);
  const name=new TextEncoder().encode(filename+'\0'),pointer=e.buffer(name.length);
  heap().set(name,pointer);
  if(e.xml(pointer)!==331)throw Error('MuJoCo 3.3.1 · '+module.UTF8ToString(e.diagnosis()));
  if(e.nq()!==nq||e.nv()!==nv||e.nbody()!==nb||e.nsite()!==ns||e.nu()!==9||
     e.ngeom()!==spec.ng||e.dt()!==.002)throw Error('LIBERO model dimensions');
  const scratch=e.buffer((6*nv+nv*nv)*8);
  if(!scratch)throw Error('MuJoCo Jacobian workspace');
  const view=(ptr,n)=>new Float64Array(heap().buffer,ptr,n);
  const field=(k,n)=>view(e[k](),n);
  const nkin=nq+nv*2+nb*16+ns*12;
  const fields=Object.entries({qpos:nq,qvel:nv,qfrc_bias:nv,xpos:nb*3,xquat:nb*4,
    xmat:nb*9,site_xpos:ns*3,site_xmat:ns*9}).map(([key,n])=>[e[key](),n]);
  function copy(a){
    if(a.length!==nkin)throw Error('Unexpected observation array');
    let offset=0;
    for(const [ptr,n] of fields){a.set(view(ptr,n),offset);offset+=n}
  }
  function position(){
    return {p:field('xpos',3*nb).slice(),r:field('xmat',9*nb).slice()};
  }
  const api={
    reset(src){
      e.reset();
      memory(src,data=>{
        if(data.length!==nq+nv)throw Error('Initial state length');
        field('qpos',nq).set(data.subarray(0,nq));
        field('qvel',nv).set(data.subarray(nq));
      });
      e.forward();
    },
    forward(state){
      e.forward();
      memory(state,copy);
    },
    controller(state,arrays){
      e.forward();
      e.jac_site(scratch,scratch+24*nv,site);
      e.full_mass(scratch+48*nv);
      memory(state,copy);
      memory(arrays,data=>data.set(view(scratch,6*nv+nv*nv)));
    },
    step(inputs,state){
      memory(inputs,data=>{
        field('ctrl',9).set(data.subarray(0,9));
        field('xfrc_applied',6*nb).set(data.subarray(9));
      });
      e.step();
      memory(state,copy);
      return e.time();
    },
    contacts(){
      const pairs=[];
      for(let i=0,n=e.ncon();i<n;i++)pairs.push([e.contact_geom(i,0),e.contact_geom(i,1)]);
      return JSON.stringify(pairs);
    }
  };
  return {api,position,raw:()=>({q:field('qpos',nq).slice(),v:field('qvel',nv).slice(),
    ctrl:field('ctrl',9).slice(),t:e.time(),warm:field('qacc_warmstart',nv).slice()})};
}
