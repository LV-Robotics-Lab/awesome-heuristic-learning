import {studio} from '../studio.js?v=panda1';

// Only the camera and materials are shared with the neighbouring EnvPool
// examples. Every shape, position, rotation and joint anchor comes from Gym v5.
const cameras={
  reach:{target:[0,0,0],eye:[0,-.25,1.08],fit:1.08},
  swim:{target:[0,0,0],eye:[0,-2.65,4.65],fit:1.21,follow:true},
  double:{target:[0,0,.54],eye:[.34,-2.98,.96]},
  cheetah:{target:[.06,0,.55],eye:[.54,-2.68,.93],fit:1.17,follow:true},
  hopper:{target:[0,0,.91],eye:[.69,-3.36,1.57],fit:1.08,follow:true},
  ant:{target:[0,0,.42],eye:[1.45,-3.28,2.04],follow:true}
};

export function stage(node,meta,signal){
  const {key,ngeom:n}=meta;
  const shapes=meta.geoms.map((g,i)=>({...g,i}));
  const camera={scene:key,...cameras[key]};
  const torso=shapes.findIndex(s=>s.body==='torso');
  const at=name=>shapes.findIndex(s=>s.name===name);
  const tip=3*at('fingertip'),target=3*at('target');
  let player,prev;
  function pose(world){
    if(!world||prev===world)return;
    prev=world;
    const {pose:packed,time}=world;
    const pos=packed.subarray(0,3*n),rot=packed.subarray(3*n,12*n);
    const pivots=packed.subarray(12*n+9); // planar root x, z, pitch precede hinges
    const xy=key==='swim'?[0,1].map(k=>(pos[k+3]+pos[k+6]+pos[k+9])/3):
      torso<0?[0,0]:[pos[3*torso],pos[3*torso+1]];
    const frame={pos,rot,pivots,xy,time};
    if(!player)player=studio(node,key==='ant'?'ant':'envpool',{...frame,camera,shapes,meshes:{}});
    else player.pose(frame);
  }
  function metric(world,t){
    const {pose:p,record:{qpos,site_xpos}}=world;
    if(key==='reach'){
      const d=Math.hypot(...[0,1,2].map(k=>p[tip+k]-p[target+k]));
      return [t('Tip gap','指尖间距'),(d*100).toFixed(2)+' cm'];
    }
    if(key==='double')return [t('Tip height','摆尖高度'),site_xpos[0][2].toFixed(3)+' m'];
    if(key==='hopper')return [t('Height','高度'),qpos[1].toFixed(3)+' m'];
    return [t('Position x','位置 x'),qpos[0].toFixed(3)+' m'];
  }
  signal.addEventListener('abort',()=>player?.destroy(),{once:true});
  return {pose,metric,home:()=>player?.home()};
}
