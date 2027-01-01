import {engine} from './engine.js';

// Send the compiled visual geoms once. Their body transforms come from mj_kinematics.
function appearance(m){
  const shapes=[];
  for(let i=0;i<m.ngeom;i++){
    const bone=m.geom_bodyid[i],mesh=m.geom_dataid[i];
    if(!bone||m.geom_group[i]!==1||m.geom_type[i]!==7||mesh<0)continue;
    const va=3*m.mesh_vertadr[mesh],fa=3*m.mesh_faceadr[mesh];
    shapes.push({bone,p:m.geom_pos.slice(i*3,i*3+3),r:m.geom_quat.slice(i*4,i*4+4),
      color:m.geom_rgba.slice(i*4,i*4+3),
      vertices:m.mesh_vert.slice(va,va+m.mesh_vertnum[mesh]*3),
      faces:m.mesh_face.slice(fa,fa+m.mesh_facenum[mesh]*3)});
  }
  if(shapes.length!==36)throw Error('Incomplete G1 visual model');
  return {n:m.nbody,shapes};
}

let machine,session,at=0;
onmessage=async e=>{
  const msg=e.data;
  try{
    if(msg.type==='load'&&!machine){
      machine=await engine(msg.files,step=>postMessage({type:'status',step}));
      const model=appearance(machine.world.m);
      postMessage({type:'ready',model,intro:machine.intro},
        model.shapes.flatMap(s=>[s.vertices.buffer,s.faces.buffer]));
    }else if(msg.type==='reset'&&machine){
      session=msg.session;at=0;
      postMessage({type:'start',session,pair:machine.start(msg.index)});
    }else if(msg.type==='more'&&machine&&session===msg.session){
      const frames=[];
      const limit=Math.min(5000,at+Math.min(64,Math.max(1,msg.n|0)));
      while(at<limit){frames.push(machine.next());at++}
      postMessage({type:'batch',session,at,frames});
    }
  }catch(err){
    postMessage({type:'error',message:err.message||String(err)});
  }
};
