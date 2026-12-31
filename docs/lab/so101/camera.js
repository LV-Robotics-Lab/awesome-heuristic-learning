// Renderer for the two named 1600 × 900 cameras used by SimWorld.frame.
// The arm's viewer consumes a separate snapshot of this exact geometry.
import {uploadMesh} from '../hl15mw/normals.js';
import {verified} from '../upstream.js';
const digest='33ebd26a9e61569d54434a6c82d668abef07640f5a41bf3d3cf112bb1bdc5abe';

export async function buildCamera(signal){
  const response=await fetch(new URL('raster.wasm?v='+digest.slice(0,10),import.meta.url),{signal});
  const bytes=await verified(new Uint8Array(await response.arrayBuffer()),digest);
  const {instance:{exports:r}}=await WebAssembly.instantiate(bytes,{});
  r._initialize();
  return (mj,m)=>new Sensor(mj,m,r);
}

class Sensor {
  constructor(mj,m,r){
    this.mj=mj;this.model=m;this.r=r;
    this.scene=new mj.MjvScene(m,1200);
    this.cam=new mj.MjvCamera();this.options=new mj.MjvOption();this.hand=new mj.MjvPerturb();
    mj.mjv_defaultCamera(this.cam);mj.mjv_defaultOption(this.options);mj.mjv_defaultPerturb(this.hand);
    this.cam.type=mj.mjtCamera.mjCAMERA_FIXED.value;
    const memory=r.memory.buffer;
    this.vertices=new Float32Array(memory,r.buffer(0),6*812000);
    this.faces=new Uint32Array(memory,r.buffer(1),3*415000);
    this.view=new Float32Array(memory,r.buffer(2),23);
    this.tmp=new Float32Array(memory,r.buffer(3),15);
    this.raw=new Uint8Array(memory,r.buffer(5),1600*900*3);
    const vis=m.vis,quality=vis.quality,map=vis.map,stat=m.stat;
    this.size=quality.shadowsize;
    this.scale=(this.size-2)/(2*stat.extent*map.shadowclip);
    this.n=quality.numslices;
    this.ranges=new Map();this.v=0;this.f=0;
  }
  point(x,y,z,a,b,c){
    this.vertices.set([x,y,z,a,b,c],6*this.v);
    return this.v++;
  }
  face(a,b,c){
    this.faces.set([a,b,c],3*this.f++);
  }
  quad(a,b,c,d){this.face(a,b,c);this.face(a,c,d)}
  box(size,plane){
    for(let d=0;d<3;d++)for(const sign of [1,-1]){
      if(plane&&(d!==2||sign<0))continue;
      const p=[0,0,0],u=(d+1)%3,v=(d+2)%3,N=[0,0,0];
      p[d]=plane?0:size[d]*sign;N[d]=sign;
      const j=this.v;
      for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        p[u]=x*size[u];p[v]=y*size[v]*sign;
        this.point(...p,...N);
      }
      this.quad(j,j+1,j+2,j+3);
    }
  }
  cylinder([r,,h]){
    const {n}=this;
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
      const x=Math.cos(a),y=Math.sin(a),u=Math.cos(b),v=Math.sin(b);
      this.quad(this.point(x*r,y*r,-h,x,y,0),this.point(u*r,v*r,-h,u,v,0),
        this.point(u*r,v*r,h,u,v,0),this.point(x*r,y*r,h,x,y,0));
      for(const sign of [-1,1]){
        const p=this.point(0,0,sign*h,0,0,sign);
        const s=this.point(x*r,y*r,sign*h,0,0,sign);
        const t=this.point(u*r,v*r,sign*h,0,0,sign);
        this.face(p,sign>0?s:t,sign>0?t:s);
      }
    }
  }
  mesh(id){
    const from=3*this.f;
    const {triangles}=uploadMesh(this.model,id,
      (x,y,z,nx,ny,nz)=>this.point(x,y,z,nx,ny,nz),
      (corner,index)=>{this.faces[from+corner]=index},'classic');
    this.f+=triangles;
  }
  range(g){
    const key=g.objtype+'_'+g.objid;
    if(this.ranges.has(key))return this.ranges.get(key);
    const v=this.v,f=this.f;
    switch(g.type){
      case 0:this.box(g.size,true);break;

      case 5:this.cylinder(g.size);break;
      case 6:this.box(g.size,false);break;
      case 7:this.mesh(this.model.geom_dataid[g.objid]);break;
      default:throw Error('Unsupported sensor geometry '+g.type);
    }
    if(this.f*3>this.faces.length)throw Error('Mesh index limit');
    const part=[v,this.v,f,this.f];
    this.ranges.set(key,part);return part;
  }
  update(d,id,cb){
    const {mj,model:m,scene:s}=this;
    this.cam.fixedcamid=id;
    mj.mjv_updateScene(m,d,this.options,this.hand,this.cam,mj.mjtCatBit.mjCAT_ALL.value,s);
    const geoms=s.geoms;
    try{
      for(let i=0;i<s.ngeom;i++){
        const g=geoms.get(i);
        try{
          if(g.objtype!==mj.mjtObj.mjOBJ_GEOM.value||g.rgba[3]!==1||g.emission!==0)
            throw Error('Unsupported SO-101 material or scene object');
          cb(g,this.range(g));
        }finally{g.delete()}
      }
    }finally{geoms.delete()}
  }
  capture(d,id){
    const {r,scene:s}=this;
    const ranges=[];
    this.update(d,id,(g,range)=>ranges.push([range,[...g.pos,...g.mat,...g.rgba.subarray(0,3)]]));
    const eyes=s.camera,lights=s.lights,a=eyes.get(0),b=eyes.get(1);
    const head=lights.get(0),sun=lights.get(1);
    try{
      if(s.nlight!==2||head.castshadow||!sun.castshadow||head.specular[0]||sun.specular[0])
        throw Error('Unexpected SO-101 sensor lighting');
      const centre=a.pos.map((x,i)=>(x+b.pos[i])/2);
      this.view.set([...centre,...a.up,...a.forward,900*a.frustum_near/(a.frustum_top-a.frustum_bottom),
        a.frustum_near,this.scale,...sun.pos,...sun.dir,head.ambient[0],head.diffuse[0],
        sun.diffuse[0],512*(a.frustum_far-a.frustum_near)/16777216,2/(this.size-2)]);
      r.begin();
      for(const [range,shape] of ranges){this.tmp.set(shape);r.project(...range)}
      r.render(this.f);
      r.resolve();
      return this.raw;
    }finally{
      head.delete();sun.delete();a.delete();b.delete();eyes.delete();lights.delete();
    }
  }
  sceneData(d){
    const parts=[],m=this.model;
    this.update(d,0,(g,range)=>{
      const id=g.objid,body=m.geom_bodyid[id];
      parts.push({id,body,range,rgba:Array.from(g.rgba),pos:Array.from(m.geom_pos.subarray(3*id,3*id+3)),
        quat:Array.from(m.geom_quat.subarray(4*id,4*id+4))});
    });
    const names=[];
    for(let i=0;i<m.nbody;i++)names.push(this.mj.mj_id2name(m,this.mj.mjtObj.mjOBJ_BODY.value,i));
    const pads=['pad_fixed','pad_moving'].map(name=>{
      const id=this.mj.mj_name2id(m,this.mj.mjtObj.mjOBJ_GEOM.value,name);
      if(id<0)throw Error('Missing finger pad '+name);
      return {body:m.geom_bodyid[id],center:Array.from(m.geom_pos.subarray(3*id,3*id+3))};
    });
    return {parts,names,pads,vertices:this.vertices.slice(0,6*this.v),indices:this.faces.slice(0,3*this.f)};
  }
  close(){
    this.scene.delete();this.cam.delete();this.options.delete();this.hand.delete();
  }
}
