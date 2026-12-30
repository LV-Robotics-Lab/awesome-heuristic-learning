// All geometry here is a spectator overlay in the palm coordinate frame.
export function handTargets(T,scene,view,draw){
  const group=new T.Group();scene.add(group);
  const root=view.parentElement;
  const select=root.querySelector('.dk-joint'),toggle=root.querySelector('.dk-visibility');
  const base=new T.SphereGeometry(1,16,10);
  const mint=0x6ff7d6,orange=0xff763c;
  function dots(n,color,parent,order){
    const material=new T.MeshBasicMaterial({color,depthTest:false,depthWrite:false});
    const obj=new T.InstancedMesh(base,material,n);
    obj.frustumCulled=false;obj.renderOrder=order;
    parent.add(obj);return obj;
  }
  function segments(n,color,opacity,order){
    const geo=new T.BufferGeometry();
    const arr=new T.BufferAttribute(new Float32Array(n*6),3);
    geo.setAttribute('position',arr);
    const mat=new T.LineBasicMaterial({color,transparent:true,opacity,depthTest:false,depthWrite:false});
    const obj=new T.LineSegments(geo,mat);
    obj.frustumCulled=false;obj.renderOrder=order;group.add(obj);
    return {arr,obj};
  }
  const target=dots(21,mint,group,2),robot=dots(5,orange,group,3);
  const {arr:bones}=segments(20,mint,.74,1);
  const {arr:errors,obj:residual}=segments(5,orange,.99,3);
  const marker=dots(1,0xffdb69,scene,5);
  const matrix=new T.Matrix4();
  const put=(dots,i,xyz,j,r,unit=.001)=>{
    matrix.makeScale(r,r,r).setPosition(xyz[3*j]*unit,xyz[3*j+1]*unit,xyz[3*j+2]*unit);
    dots.setMatrixAt(i,matrix);
  };
  const xyz=(arr,k,data,j)=>arr.setXYZ(k,data[3*j]*.001,data[3*j+1]*.001,data[3*j+2]*.001);
  function plot(key,sites){
    group.visible=!!key&&toggle.getAttribute('aria-pressed')==='true';
    if(!group.visible)return;
    put(target,0,key,0,.0023);
    robot.visible=residual.visible=!!sites;
    for(let j=0;j<20;j++){
      const i=j+1;
      put(target,i,key,i,i%4?.00175:.00255);
      xyz(bones,j*2,key,j%4?j:0);
      xyz(bones,j*2+1,key,i);
      if(sites&&i%4===0){
        const k=i/4-1;
        put(robot,k,sites,j,.0022);
        xyz(errors,2*k,key,i);
        xyz(errors,2*k+1,sites,j);
      }
    }
    bones.needsUpdate=true;errors.needsUpdate=true;
    target.instanceMatrix.needsUpdate=robot.instanceMatrix.needsUpdate=true;
  }
  let last;
  function update({dex}){
    last=dex;
    plot(dex.keypoints,dex.sites);
    put(marker,0,dex.anchors,Number(select.value),.0025,1);
    marker.instanceMatrix.needsUpdate=true;
  }
  function show(){
    if(!last)return;
    update({dex:last});draw();
  }
  toggle.onclick=()=>{
    toggle.setAttribute('aria-pressed',String(toggle.getAttribute('aria-pressed')!=='true'));
    show();
  };
  select.addEventListener('change',show);
  return update;
}
