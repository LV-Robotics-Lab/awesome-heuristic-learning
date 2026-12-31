// Unit checks for the reusable MuJoCo mesh normal adapter, without a renderer.
import assert from 'node:assert/strict';
import {faceNormal,uploadMesh,useFace} from '../../docs/lab/hl15mw/normals.js';
const A=(...x)=>new Float32Array(x);
const verts=A(0,0,0,1,0,0,0,1,0,0,0,1);
const top=faceNormal(verts,0,3,6);
assert.deepEqual([...top],[0,0,1]);
assert.deepEqual([...faceNormal(verts,0,0,0)],[0,0,1]);
assert.ok(useFace(A(.6,0,.79999),0,top,false));
assert.ok(!useFace(A(.6,0,.8),0,top,false));
assert.ok(!useFace(A(0,0,-1),0,top,true));
const model={
  mesh_faceadr:[0,1],mesh_facenum:[1,2],mesh_vertadr:[0,1],mesh_normaladr:[0,1],mesh_normalnum:[1,1],
  mesh_vert:A(1,1,1,...verts),mesh_normal:A(0,-1,0,0,0,1),
  mesh_face:[0,0,0,0,1,2,0,3,1],mesh_facenormal:[0,0,0,0,0,0,0,0,0],mesh_texcoordadr:[0,-1]
};
function check(kind,uv){
  const vertices=[],indices=[];
  const stats=uploadMesh({...model,mesh_texcoordadr:[0,uv]},1,(...v)=>vertices.push(v)-1,(k,i)=>indices[k]=i,kind);
  assert.equal(stats.triangles,2);
  assert.equal(indices.length,6);
  assert.deepEqual(indices.slice(0,3),[0,1,2]);
  const sharp=kind==='classic'&&uv<0;
  assert.equal(stats.changed,sharp?3:0);
  assert.equal(stats.vertices,sharp?6:4);
  assert.deepEqual(vertices[indices[0]], [0,0,0,0,0,1]);
  assert.deepEqual(vertices[indices[3]], sharp?[0,0,0,0,1,0]:[0,0,0,0,0,1]);
}
check('classic',-1);check('classic',0);check('vertex',-1);
console.log('Corner normals, crease, UV path, threshold, degeneracy and vertex-only control passed.');
