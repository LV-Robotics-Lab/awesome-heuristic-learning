// Each stroke is an actual collision box from letters.solid(), including its
// small underside clearance. The translucent target shows where to place it.
export function strokes({model,scene}){
  return scene.letters.map(({color,segments},i)=>{
    const bars=[];
    for(let j=0;j<model.ngeom;j++){
      if(model.geom_bodyid[j]!==i+19)continue;
      const [w,,,z]=model.geom_quat.subarray(j*4,j*4+4);
      const pos=Array.from(model.geom_pos.subarray(j*3,j*3+3));
      const size=Array.from(model.geom_size.subarray(j*3,j*3+3),v=>2*v);
      bars.push({pos,size,yaw:2*Math.atan2(z,w)});
    }
    if(bars.length!==segments.length)throw Error('Incomplete letter '+i);
    return {color,bars};
  });
}
