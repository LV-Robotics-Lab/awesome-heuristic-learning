// Display only. Positions are local to MuJoCo's free core (body 19).
// A hinge angle changes continuously. A sticker permutation changes only
// after the evaluator has certified the four contacts and signed travel.
import * as T from '../vendor/three.module.min.js';
import {mat,mesh} from './shapes.js';
import {RoundedBoxGeometry} from './RoundedBoxGeometry.js';
import {faces,palette,normals,stickers} from './face-grid.js';

export function puzzle(core){
  const cubelets=new Map(),tiles=[];
  const body=new RoundedBoxGeometry(.01964,.01964,.01964,2,.00143);
  const label=new RoundedBoxGeometry(.0177,.0177,.00048,2,.00024);
  const black=mat(0x171c23,{roughness:.38,metalness:.12});
  const finishes=Object.fromEntries([...faces].map(face=>[face,
    mat(palette[face],{roughness:.43,metalness:0})]));
  const axes=normals.map(n=>new T.Vector3(...n));
  for(const {site,normal,right,up} of stickers){
    const key=site.join();
    if(!cubelets.has(key)){
      const group=new T.Group();
      core.add(group);
      mesh(group,body,black,...site.map(x=>x*.020));
      cubelets.set(key,{group,site:new T.Vector3(...site)});
    }
    const {group}=cubelets.get(key);
    const tile=mesh(group,label,finishes.U,...site.map((a,i)=>a*.02+normal[i]*.009955));
    tile.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(
      new T.Vector3(...right),new T.Vector3(...up),new T.Vector3(...normal)));
    tile.castShadow=false;tiles.push(tile);
  }
  let prior='';
  return (_,frame)=>{
    if(!frame.stickers)return;
    if(prior!==frame.stickers){
      tiles.forEach((tile,i)=>tile.material=finishes[frame.stickers[i]]);
      prior=frame.stickers;
    }
    const f=frame.active;
    // After a release the controller can clear its current move. Retain
    // the measured angle of a slipped layer even on a rejected attempt.
    const face=f>=0?f:frame.offsets.reduce((i,a,j)=>Math.abs(a)>Math.abs(frame.offsets[i])?j:i,0);
    for(const {group,site} of cubelets.values()){
      if(site.dot(axes[face])===1)group.quaternion.setFromAxisAngle(axes[face],frame.offsets[face]);
      else group.quaternion.identity();
    }
  };
}
