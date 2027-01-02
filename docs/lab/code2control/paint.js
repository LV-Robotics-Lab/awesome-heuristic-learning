// Adaptation of the markings in Code2Control by Ropeway. Geometry follows
// the measured links. No pose interpolation or scripted object motion.
export function dexObjects(T,objects,shapes,scene){
  if(scene!=='c2bulb'&&scene!=='c2cube')return null;
  const parts=Object.fromEntries(shapes.map(s=>[s.name,objects.find(([i])=>i===s.i)?.[1]]));
  const material=(color,metalness=.05,roughness=.58)=>new T.MeshStandardMaterial({color,metalness,roughness});
  function mark(parent,half,position,color){
    const o=new T.Mesh(new T.BoxGeometry(...half.map(a=>2*a)),material(color));
    o.position.fromArray(position);parent.add(o);return o;
  }
  if(scene==='c2bulb'){
    for(const name of ['post','arm','holder','neck','g0']){
      const part=parts[name];
      if(!part)continue;
      const visual=name==='g0'?[0xffe9b1,.05,.25]:name==='neck'?[0xc0b6a4,.61,.4]:
        name==='holder'?[0x384255,.2,.5]:[0x748498,.47,.45];
      part.material.dispose();part.material=material(...visual);
    }
    const radius=shapes.find(s=>s.name==='g0').size[0];
    mark(parts.g0,[.0008,.0015,.028],[radius,0,0],0xe33416);
    return null;
  }
  const colors=[0xffd900,0xf2f2f2,0xff7300,0xd91a1a,0x1a4de6,0x1aa633];
  const stickers=[];
  for(const obj of [parts.g0,parts.g1])obj.material.color.set(0x182126);
  for(const N of [[0,0,1],[0,0,-1],[1,0,0],[-1,0,0],[0,1,0],[0,-1,0]]){
    for(const a of [-1,0,1])for(const b of [-1,0,1]){
      const coords=[a,b],p=N.map(n=>n||coords.shift());
      const upper=p[2]===1;
      const obj=upper?parts.g1:parts.g0;
      const xyz=p.map((v,i)=>v*.019+N[i]*.0095);
      xyz[2]-=upper?.0192:-.0095;
      stickers.push(mark(obj,N.map(n=>n?.0006:.019*.43),xyz,0x182126));
    }
  }
  return frame=>{
    const state=frame.c2?.stickers;
    if(state)stickers.forEach((o,i)=>o.material.color.set(colors[state[i]]));
  };
}
