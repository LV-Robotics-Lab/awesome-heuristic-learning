import * as T from '../vendor/three.module.min.js';
import {exact} from '../jepa2265/simulation.js';
import {mesh} from './mesh.js';

// All ten visual parts retain their Crazyflow STL coordinates and triangles.
// The compact stream stores shared xyz triples and signed index differences.
async function geometry(signal){
  const response=await fetch(new URL('cf21B.bin',import.meta.url),{signal});
  if(!response.ok)throw Error('cf21B mesh HTTP '+response.status);
  const stream=response.body.pipeThrough(new DecompressionStream('deflate-raw'));
  const bytes=await exact(stream,mesh.size,mesh.sha256);
  signal.throwIfAborted();
  const view=new DataView(bytes.buffer),parts={};
  let offset=0;
  for(const [name,n,m] of mesh.parts){
    const xyz=new Float32Array(n*3),indices=new Uint16Array(m*3);
    for(let i=0;i<xyz.length;i++,offset+=4)xyz[i]=view.getFloat32(offset,true)*.001;
    let vertex=0;
    for(let i=0;i<indices.length;i++,offset+=2){
      vertex+=view.getInt16(offset,true);
      if(vertex<0||vertex>=n)throw Error('Invalid cf21B vertex');
      indices[i]=vertex;
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(xyz,3));
    g.setIndex(new T.BufferAttribute(indices,1));
    g.computeVertexNormals();
    parts[name]=g;
  }
  if(offset!==bytes.length)throw Error('Unexpected mesh size');
  return parts;
}

const material=(color,metalness,roughness,extra={})=>new T.MeshStandardMaterial({color,metalness,roughness,...extra});
export async function vehicle(scene,signal){
  const g=await geometry(signal),body=new T.Group();
  const dark=material(0x121e29,.25,.37),rubber=material(0x162530,.08,.48);
  const prop=material(0xb4f144,.12,.38,{emissive:0x32520a,side:T.DoubleSide});
  const attach=(name,mat)=>{
    const m=new T.Mesh(g[name],mat);
    m.name=name;body.add(m);return m;
  };
  body.name='cf21B_500';
  attach('pcb',material(0x27525b,.16,.36,{flatShading:true}));
  attach('motors',material(0x4b616a,.50,.28));
  attach('prop-guards',dark);
  attach('connectors',rubber);
  attach('connector-pins',material(0xffca79,.32,.3));
  attach('battery',material(0xe7f1e4,.26,.25,{flatShading:true}));
  attach('battery-holder',rubber);
  const light=material(0x40f3ec,.15,.27,{emissive:0x148c93});
  const led=attach('led-diffuser',light);led.rotation.x=Math.PI;led.position.z=.015;
  attach('led-diffuser',light).position.z=-.002;
  const rotors=[],disks=[];
  const disk=new T.CircleGeometry(.0275,48);
  for(let i=0;i<4;i++){
    const rotor=attach(i%2?'PropR':'PropL',prop);
    rotor.position.set(i===0||i===3?.03536:-.03536,i<2?-.03536:.03536,.012);
    const streak=new T.Mesh(disk,new T.MeshBasicMaterial({color:0xd2ff6d,transparent:true,
      opacity:0,side:T.DoubleSide,depthWrite:false}));
    streak.position.copy(rotor.position);body.add(streak);
    rotors.push(rotor);disks.push(streak);
  }
  // Show the simulator's collision body only at an impact.
  const box=new T.BoxGeometry(.14,.14,.04);
  const outline=new T.LineSegments(new T.EdgesGeometry(box),new T.LineBasicMaterial({color:0xff7047,
    transparent:true,opacity:.84,depthTest:false}));
  box.dispose();outline.renderOrder=9;body.add(outline);
  scene.add(body);
  return state=>{
    body.position.fromArray(state.pose);body.quaternion.fromArray(state.quat).normalize();
    outline.visible=/^(gate|pole) /.test(state.disabled);
    for(let i=0;i<4;i++){
      rotors[i].rotation.z=Math.PI*(.25+.5*i+2*state.phase[i]);
      disks[i].material.opacity=Math.min(.23,state.rpm[i]*.000014);
    }
  };
}
