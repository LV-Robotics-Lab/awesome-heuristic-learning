// Validate all sticker positions on the actual scene objects, independently
// of the controller. No browser or prerecorded trajectory is needed.
import * as T from '../../docs/lab/vendor/three.module.min.js';
import {puzzle} from '../../docs/lab/copula/six-face.js';
import {palette,stickers} from '../../docs/lab/copula/face-grid.js';
import {faces,solved,normals,rotate,turns} from '../../docs/lab/solve/original/facelets.js';
import {strict as assert} from 'node:assert';

const core=new T.Group();
const update=puzzle(core);
const sites=[];
core.traverse(node=>{
  if(node.isMesh&&node.geometry.parameters.depth<.001)sites.push(node);
});
assert.equal(core.children.length,26);
assert.equal(sites.length,54);
const xyz=([x,y,z])=>[x,y,z].map(a=>Math.round(a*1e6)).join(',');
const colorAt=state=>{
  update(null,state);
  core.updateMatrixWorld(true);
  const map=new Map();
  for(const tile of sites){
    const p=new T.Vector3(),n=new T.Vector3(0,0,1);
    tile.getWorldPosition(p);
    n.transformDirection(tile.matrixWorld);
    const key=xyz(p.toArray())+'@'+xyz(n.toArray());
    assert(!map.has(key),'Two stickers occupy the same site');
    map.set(key,'#'+tile.material.color.getHexString());
  }
  return map;
};
const grid=(s,f=-1,angle=0)=>colorAt({
  stickers:s,active:f,offsets:normals.map((_,i)=>i===f?angle:0)
});
function inspect(s){
  const actual=grid(s);
  stickers.forEach(({site,normal},i)=>{
    const key=xyz(site.map((x,j)=>.02*x+.009955*normal[j]))+'@'+xyz(normal);
    assert.equal(actual.get(key),palette[s[i]],'Unexpected color at '+key);
  });
}
let state=solved;
for(const m of ['U','D2',"F'",'R','L','B2','D','F'])state=rotate(state,m);
inspect(solved);inspect(state);
for(const [i,name] of [...faces].entries()){
  for(const suffix of ['',"'","2"]){
    const m=name+suffix;
    const end=-turns(m)*Math.PI/2;
    // Applying the measured twist must place all 54 stickers where the
    // original search puts them after it accepts the move.
    const target=rotate(state,m);
    assert.deepEqual(grid(state,i,end),grid(target),m);
    // At half a quarter-turn a real layer is moving, with all other
    // stickers still on their original sites. The center is on its axis.
    const start=grid(state),moving=grid(state,i,Math.sign(end)*Math.PI/4);
    assert.equal([...moving.keys()].filter(k=>!start.has(k)).length,20,m);
    state=target;
  }
}
console.log('18 physical twists × 54 sticker sites match the source permutations');
